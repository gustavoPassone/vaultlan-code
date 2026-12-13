use hyper::{body::Incoming, server::conn::http1, service::service_fn};
use hyper_util::rt::{TokioIo, TokioTimer};
use std::{convert::Infallible, sync::Arc, time::Duration};

use futures_util::{SinkExt, StreamExt};
use rustls::ServerConfig;
use tokio::{
    net::TcpStream,
    sync::{mpsc, oneshot, watch},
    time::{Instant, MissedTickBehavior, interval_at, sleep_until, timeout, timeout_at},
};
use tokio_rustls::TlsAcceptor;
use tokio_tungstenite::{
    WebSocketStream,
    tungstenite::{
        Message as Frame,
        http::{StatusCode, header::ORIGIN},
        protocol::WebSocketConfig,
    },
};
use uuid::Uuid;

use super::{
    Authorization, Lan, crypto,
    protocol::{self, Envelope, MAX_MESSAGE, Message, Reject},
};

type Socket = WebSocketStream<TokioIo<hyper::upgrade::Upgraded>>;
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(8);
const SEND_TIMEOUT: Duration = Duration::from_secs(3);
const HEARTBEAT: Duration = Duration::from_secs(15);
const PONG_LIMIT: Duration = Duration::from_secs(5);

pub async fn serve(lan: Arc<Lan>, tls: Arc<ServerConfig>, socket: TcpStream) {
    let peer_ip = socket.peer_addr().ok().map(|addr| addr.ip().to_string());
    let Ok(Ok(tls_stream)) =
        timeout(HANDSHAKE_TIMEOUT, TlsAcceptor::from(tls).accept(socket)).await
    else {
        return;
    };
    let Some(certificate) = tls_stream
        .get_ref()
        .1
        .peer_certificates()
        .and_then(|chain| chain.first())
    else {
        return;
    };
    let fingerprint = crypto::fingerprint(certificate.as_ref());
    let upgrade = Arc::new(tokio::sync::Mutex::new(None));
    let pending = upgrade.clone();
    let service_lan = lan.clone();
    let service = service_fn(move |request: hyper::Request<Incoming>| {
        let pending = pending.clone();
        let lan = service_lan.clone();
        async move {
            let result = if request.uri() == "/ws/v1"
                && request.method() == hyper::Method::GET
                && !request.headers().contains_key(ORIGIN)
                && hyper_tungstenite::is_upgrade_request(&request)
            {
                let config = WebSocketConfig::default()
                    .max_message_size(Some(MAX_MESSAGE))
                    .max_frame_size(Some(MAX_MESSAGE))
                    .max_write_buffer_size(MAX_MESSAGE * 16);
                match hyper_tungstenite::upgrade(request, Some(config)) {
                    Ok((response, socket)) => {
                        *pending.lock().await = Some(socket);
                        response
                    }
                    Err(_) => super::super::transfer::status(StatusCode::BAD_REQUEST),
                }
            } else if request.uri().path().starts_with("/transfer/")
                && !request.headers().contains_key(ORIGIN)
            {
                lan.transfers.http(lan.clone(), &fingerprint, request).await
            } else {
                super::super::transfer::status(StatusCode::NOT_FOUND)
            };
            Ok::<_, Infallible>(result)
        }
    });
    let _ = http1::Builder::new()
        .timer(TokioTimer::new())
        .header_read_timeout(HANDSHAKE_TIMEOUT)
        .max_buf_size(16 * 1024)
        .serve_connection(TokioIo::new(tls_stream), service)
        .with_upgrades()
        .await;
    let Some(upgraded) = upgrade.lock().await.take() else {
        return;
    };
    let Ok(Ok(socket)) = timeout(HANDSHAKE_TIMEOUT, upgraded).await else {
        return;
    };
    websocket(lan, fingerprint, peer_ip, socket).await;
}

async fn websocket(lan: Arc<Lan>, fingerprint: [u8; 32], peer_ip: Option<String>, mut socket: Socket) {
    let Ok(Ok(Envelope {
        message: Message::PairRequest(request),
        ..
    })) = timeout(HANDSHAKE_TIMEOUT, receive(&mut socket)).await
    else {
        reject(&mut socket, None, Reject::Invalid).await;
        return;
    };
    let authorized = match lan.authorize(request, fingerprint).await {
        Ok(value) => value,
        Err(reason) => {
            reject(&mut socket, None, reason).await;
            return;
        }
    };
    let session = match authorized {
        Authorization::Resume(peer) => Err(peer),
        Authorization::Confirm {
            challenge,
            answer,
            deadline,
        } => {
            let id = challenge.session_id;
            let outcome = if write(&mut socket, Message::PairChallenge(challenge))
                .await
                .is_ok()
            {
                timeout_at(deadline, wait_for_confirmations(&mut socket, id, answer))
                    .await
                    .unwrap_or(Err(Reject::Expired))
            } else {
                Err(Reject::Disconnected)
            };
            if let Err(reason) = outcome {
                lan.end_pairing(id, reason).await;
                reject(&mut socket, Some(id), reason).await;
                return;
            }
            Ok(id)
        }
    };
    let id = session.as_ref().ok().copied();
    let connection = Uuid::new_v4();
    let (ping_tx, ping_rx) = mpsc::channel(1);
    let (send_tx, send_rx) = mpsc::channel(32);
    let (close_tx, close_rx) = watch::channel(None);
    if let Err(reason) = lan
        .activate(connection, peer_ip, session, ping_tx, send_tx, close_tx)
        .await
    {
        if let Some(id) = id {
            lan.end_pairing(id, reason).await;
        }
        reject(&mut socket, id, reason).await;
        return;
    }
    let mut unexpected = false;
    if write(
        &mut socket,
        Message::PairConfirm {
            session_id: id,
            features: protocol::FEATURES.to_vec(),
        },
    )
    .await
    .is_ok()
    {
        let input_enabled = lan.controls.input_enabled().await;
        let _ = write(&mut socket, Message::InputState { enabled: input_enabled }).await;
        unexpected = connected(&mut socket, &lan, connection, ping_rx, send_rx, close_rx).await;
    }
    lan.ended(connection, unexpected).await;
    let _ = timeout(SEND_TIMEOUT, socket.close(None)).await;
}

async fn receive(socket: &mut Socket) -> Result<Envelope, Reject> {
    loop {
        match socket.next().await {
            Some(Ok(Frame::Text(text))) => {
                return Envelope::parse(text.as_str()).ok_or(Reject::Invalid);
            }
            Some(Ok(Frame::Ping(_) | Frame::Pong(_))) => {
                if !matches!(timeout(SEND_TIMEOUT, socket.flush()).await, Ok(Ok(()))) {
                    return Err(Reject::Disconnected);
                }
            }
            Some(Ok(Frame::Binary(_) | Frame::Frame(_))) => return Err(Reject::Invalid),
            Some(Ok(Frame::Close(_))) => return Err(Reject::Declined),
            _ => return Err(Reject::Disconnected),
        }
    }
}

async fn write(socket: &mut Socket, message: Message) -> Result<Uuid, Reject> {
    let envelope = Envelope::new(message);
    let data = serde_json::to_string(&envelope).map_err(|_| Reject::Invalid)?;
    if data.len() > MAX_MESSAGE {
        return Err(Reject::Invalid);
    }
    timeout(SEND_TIMEOUT, socket.send(Frame::Text(data.into())))
        .await
        .map_err(|_| Reject::Disconnected)?
        .map_err(|_| Reject::Disconnected)?;
    Ok(envelope.id)
}

async fn reject(socket: &mut Socket, session_id: Option<Uuid>, reason: Reject) {
    let _ = write(socket, Message::PairReject { session_id, reason }).await;
    let _ = timeout(SEND_TIMEOUT, socket.close(None)).await;
}

async fn wait_for_confirmations(
    socket: &mut Socket,
    session: Uuid,
    mut answer: oneshot::Receiver<bool>,
) -> Result<(), Reject> {
    let (mut desktop, mut android) = (false, false);
    while !desktop || !android {
        tokio::select! {
            choice = &mut answer, if !desktop => match choice {
                Ok(true) => desktop = true,
                Ok(false) => return Err(Reject::Declined),
                Err(_) => return Err(Reject::Revoked),
            },
            frame = receive(socket) => match frame?.message {
                Message::PairConfirm { session_id: Some(id), .. } if id == session => android = true,
                Message::PairReject { session_id: Some(id), .. } if id == session => return Err(Reject::Declined),
                _ => return Err(Reject::Invalid),
            }
        }
    }
    Ok(())
}

async fn connected(
    socket: &mut Socket,
    lan: &Arc<Lan>,
    connection: Uuid,
    mut ping: mpsc::Receiver<()>,
    mut outbound: mpsc::Receiver<Message>,
    mut close: watch::Receiver<Option<Reject>>,
) -> bool {
    let mut interval = interval_at(Instant::now(), HEARTBEAT);
    interval.set_missed_tick_behavior(MissedTickBehavior::Skip);
    let mut awaiting: Option<(Uuid, u64, Instant)> = None;
    loop {
        let deadline = awaiting.map_or_else(
            || Instant::now() + PONG_LIMIT,
            |pending| pending.2 + PONG_LIMIT,
        );
        tokio::select! {
            biased;
            _ = close.changed() => {
                let reason = *close.borrow_and_update();
                if let Some(reason) = reason {
                    reject(socket, None, reason).await;
                }
                return false;
            }
            _ = sleep_until(deadline), if awaiting.is_some() => break,
            frame = receive(socket) => {
                let frame = match frame {
                    Ok(frame) => frame,
                    Err(Reject::Disconnected) => break,
                    Err(_) => return false,
                };
                match frame.message {
                    Message::Ping { sent_at } => {
                        if write(socket, Message::Pong { ping_id: frame.id, sent_at }).await.is_err() {
                            break;
                        }
                    }
                    Message::Pong { ping_id, sent_at } => {
                        if let Some((expected, timestamp, start)) = awaiting
                            && ping_id == expected && sent_at == timestamp
                        {
                            awaiting = None;
                            let millis = u64::try_from(start.elapsed().as_millis()).unwrap_or(u64::MAX);
                            lan.latency(connection, millis).await;
                        }
                    }
                    Message::DeviceStatus(status) => lan.device_status(connection, status).await,
                    Message::NotificationPost(notice) => {
                        if lan.feature_session(protocol::Feature::Notifications).await == Ok(connection) {
                            lan.exchange.notification(connection, notice).await;
                        }
                    }
                    Message::TwoFaDetected(two_fa) => {
                        if lan.feature_session(protocol::Feature::Notifications).await == Ok(connection) {
                            lan.exchange.two_fa(connection, two_fa).await;
                        }
                    }
                    Message::ClipboardSync(clip) => {
                        if lan.feature_session(protocol::Feature::Clipboard).await == Ok(connection) {
                            lan.exchange.receive_clipboard(connection, clip).await;
                        }
                    }
                    Message::OpenUrl { url } => {
                        if lan.feature_session(protocol::Feature::Links).await == Ok(connection) {
                            lan.exchange.receive_link(url);
                        }
                    }
                    Message::PairReject { .. } => return false,
                    Message::MediaState(media) => {
                        if lan.feature_session(protocol::Feature::Media).await == Ok(connection)
                            && media.is_from_android()
                        {
                            lan.controls.set_android_media(connection, media).await;
                        }
                    }
                    Message::MediaCommand(command) => {
                        if lan.feature_session(protocol::Feature::Media).await == Ok(connection)
                            && command.targets_desktop()
                        {
                            crate::media::command(command).await;
                        }
                    }
                    Message::InputEvent(event) => {
                        if lan.feature_session(protocol::Feature::Input).await == Ok(connection) {
                            lan.controls.input_event(connection, event).await;
                        }
                    }
                    Message::SleepTimerCommand(cmd) => {
                        if lan.feature_session(protocol::Feature::Input).await == Ok(connection) {
                            lan.controls.handle_sleep_timer_command(connection, cmd).await;
                        }
                    }
                    Message::PhoneState(phone) => {
                        if lan.feature_session(protocol::Feature::Input).await == Ok(connection) {
                            lan.controls.set_phone_state(connection, phone).await;
                        }
                    }
                    Message::BarcodeScanResult(result) => {
                        if lan.feature_session(protocol::Feature::Input).await == Ok(connection) {
                            lan.tools.handle_barcode_result(lan, result).await;
                        }
                    }
                    Message::SystemStatsSubscribe(sub) => {
                        if lan.feature_session(protocol::Feature::Input).await == Ok(connection) {
                            lan.tools
                                .set_stats_subscribed(lan.clone(), connection, sub)
                                .await;
                        }
                    }
                    Message::CustomMacroExec(exec) => {
                        if lan.feature_session(protocol::Feature::Input).await == Ok(connection) {
                            lan.tools.exec_custom_macro(lan, exec).await;
                        }
                    }
                    Message::RingDevice { active } => {
                        if lan.feature_session(protocol::Feature::Ring).await == Ok(connection) {
                            lan.controls.ring_ack(connection, active).await;
                        }
                    }
                    message @ (Message::FileOffer(_) | Message::FileAccept(_) | Message::FileProgress(_) |
                        Message::FileComplete(_) | Message::FileCancel(_) | Message::FileReject(_)) => {
                        if let Ok((session, peer)) = lan.transfer_peer(None).await && session == connection {
                            lan.transfers.incoming(lan, session, peer, message).await;
                        }
                    }
                    _ => break,
                }
            }
            message = outbound.recv() => {
                let Some(message) = message else { break; };
                if write(socket, message).await.is_err() { break; }
            }
            _ = interval.tick() => {
                if awaiting.is_none() {
                    awaiting = start_ping(socket).await;
                    if awaiting.is_none() { break; }
                }
            }
            action = ping.recv() => {
                if action.is_none() { break; }
                if awaiting.is_none() {
                    awaiting = start_ping(socket).await;
                    if awaiting.is_none() { break; }
                }
            }
        }
    }
    true
}

async fn start_ping(socket: &mut Socket) -> Option<(Uuid, u64, Instant)> {
    let sent_at = protocol::now_ms();
    let start = Instant::now();
    let id = write(socket, Message::Ping { sent_at }).await.ok()?;
    Some((id, sent_at, start))
}
