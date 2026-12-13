use std::{
    collections::HashSet,
    net::{Ipv4Addr, SocketAddr},
    path::PathBuf,
    sync::Arc,
    time::Duration,
};

use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use subtle::ConstantTimeEq;
use tauri::{AppHandle, Emitter, Manager};
use tokio::{
    net::TcpListener,
    sync::{Mutex, Notify, Semaphore, mpsc, oneshot, watch},
    time::Instant,
};
use uuid::Uuid;

use super::{
    CommandError, CommandResult, crypto,
    discovery::{self, Interface},
    exchange::Exchange,
    protocol::{self, DeviceStatus, Feature, Message, PairRequest, Reject},
    storage::{self, Peer, Policy, Trust},
};

mod socket;

const GRANT_LIFETIME: Duration = Duration::from_secs(60);
const CONFIRM_LIFETIME: Duration = Duration::from_secs(45);

#[derive(Clone)]
pub struct Endpoint {
    pub id: Uuid,
    pub name: String,
    pub port: u16,
    pub fingerprint: [u8; 32],
}

struct Grant {
    token: [u8; 32],
    pin: String,
    expires: Instant,
    failures: u8,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pairing {
    session_id: Uuid,
    device_name: String,
    sas: String,
    expires_at: u64,
}

struct Pending {
    display: Pairing,
    peer: Peer,
    deadline: Instant,
    answer: Option<oneshot::Sender<bool>>,
}

struct Active {
    connection: Uuid,
    peer: Peer,
    peer_ip: Option<String>,
    ping: mpsc::Sender<()>,
    outbound: mpsc::Sender<Message>,
    close: watch::Sender<Option<Reject>>,
    device_status: Option<DeviceStatus>,
    latency_ms: Option<u64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    phase: &'static str,
    has_lan: bool,
    peer: Option<Peer>,
    peer_ip: Option<String>,
    device_status: Option<DeviceStatus>,
    latency_ms: Option<u64>,
    pairing: Option<Pairing>,
    pairing_result: Option<Reject>,
}

#[derive(Default)]
struct Inner {
    endpoint: Option<Endpoint>,
    interfaces: Vec<Interface>,
    failed: bool,
    path: Option<PathBuf>,
    trust: Trust,
    approved: HashSet<String>,
    grant: Option<Grant>,
    pending: Option<Pending>,
    active: Option<Active>,
    pairing_result: Option<Reject>,
}

impl Inner {
    fn snapshot(&self) -> Snapshot {
        let active = self.active.as_ref();
        Snapshot {
            phase: if active.is_some() {
                "connected"
            } else if self.failed {
                "unavailable"
            } else if self.endpoint.is_some() {
                "ready"
            } else {
                "starting"
            },
            has_lan: !self.interfaces.is_empty(),
            peer: active.map(|active| active.peer.clone()),
            peer_ip: active.and_then(|active| active.peer_ip.clone()),
            device_status: active.and_then(|active| active.device_status.clone()),
            latency_ms: active.and_then(|active| active.latency_ms),
            pairing: self.pending.as_ref().map(|pending| pending.display.clone()),
            pairing_result: self.pairing_result,
        }
    }

    fn endpoint(&self) -> CommandResult<&Endpoint> {
        self.endpoint.as_ref().ok_or(if self.failed {
            CommandError::Unavailable
        } else {
            CommandError::Starting
        })
    }

    async fn save(&mut self, next: Trust) -> CommandResult<()> {
        let path = self.path.as_deref().ok_or(CommandError::Starting)?;
        if storage::write_trust(path, &next).await.is_err() {
            eprintln!(r#"{{"level":"error","event":"lan_trust_write_failed"}}"#);
            return Err(CommandError::StorageFailed);
        }
        self.trust = next;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pairing_grants_are_single_use_and_limit_attempts() {
        fn grant() -> Grant {
            Grant {
                token: [1; 32],
                pin: "012345".into(),
                expires: Instant::now() + GRANT_LIFETIME,
                failures: 0,
            }
        }

        fn request(pin: &str) -> PairRequest {
            PairRequest {
                device_id: Uuid::new_v4(),
                device_name: "Phone".into(),
                token: None,
                pin: Some(pin.into()),
            }
        }

        let mut state = Inner {
            grant: Some(grant()),
            ..Inner::default()
        };
        assert_eq!(
            Lan::consume_grant(&mut state, &request("012345")),
            Ok(b"012345".to_vec())
        );
        assert_eq!(
            Lan::consume_grant(&mut state, &request("012345")),
            Err(Reject::PairRequired)
        );

        state.grant = Some(grant());
        for _ in 0..5 {
            assert_eq!(
                Lan::consume_grant(&mut state, &request("000000")),
                Err(Reject::Invalid)
            );
        }
        assert_eq!(
            Lan::consume_grant(&mut state, &request("012345")),
            Err(Reject::PairRequired)
        );
    }
}

pub struct Lan {
    pub(crate) app: AppHandle,
    pub exchange: Exchange,
    pub transfers: super::transfer::Transfers,
    pub controls: super::controls::Controls,
    pub tools: super::tools::Tools,
    resume: Arc<Notify>,
    inner: Mutex<Inner>,
}

#[derive(Serialize)]
struct Qr {
    v: u8,
    id: Uuid,
    name: String,
    ips: Vec<Ipv4Addr>,
    port: u16,
    fp: String,
    token: String,
    exp: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingPayload {
    qr: Qr,
    ips: Vec<Ipv4Addr>,
    port: u16,
    expires_at: u64,
    manual_pin: String,
}

enum Authorization {
    Resume(Peer),
    Confirm {
        challenge: protocol::PairChallenge,
        answer: oneshot::Receiver<bool>,
        deadline: Instant,
    },
}

impl Lan {
    pub fn new(app: AppHandle, resume: Arc<Notify>) -> Self {
        Self {
            exchange: Exchange::new(app.clone()),
            transfers: super::transfer::Transfers::new(app.clone()),
            controls: super::controls::Controls::new(app.clone()),
            tools: super::tools::Tools::new(app.clone()),
            app,
            resume,
            inner: Mutex::default(),
        }
    }

    pub async fn run(self: Arc<Self>) {
        if self.clone().start().await.is_err() {
            eprintln!(r#"{{"level":"error","event":"lan_server_start_failed"}}"#);
            let mut state = self.inner.lock().await;
            state.failed = true;
            state.endpoint = None;
            self.publish(&state);
        }
    }

    async fn start(self: Arc<Self>) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let directory = self.app.path().app_data_dir()?;
        tokio::fs::create_dir_all(&directory).await?;
        self.exchange
            .load(directory.join("exchange_preferences.json"))
            .await;
        self.transfers.load().await;
        self.controls.load().await;
        self.tools.load().await;
        let path = directory.join("trusted_peers.json");
        let trust = storage::read_trust(&path).await?;
        let identity = storage::load_identity(directory).await?;
        let tls = Arc::new(identity.tls()?);
        let listener = match TcpListener::bind((Ipv4Addr::UNSPECIFIED, 53317)).await {
            Ok(listener) => listener,
            Err(error) if error.kind() == std::io::ErrorKind::AddrInUse => {
                TcpListener::bind((Ipv4Addr::UNSPECIFIED, 0)).await?
            }
            Err(error) => return Err(error.into()),
        };
        let name = hostname::get()
            .ok()
            .and_then(|name| protocol::clean_name(&name.to_string_lossy()))
            .unwrap_or_else(|| self.app.package_info().name.clone());
        let endpoint = Endpoint {
            id: identity.id,
            port: listener.local_addr()?.port(),
            name,
            fingerprint: identity.fingerprint(),
        };
        {
            let mut state = self.inner.lock().await;
            state.path = Some(path);
            state.trust = trust;
            state.endpoint = Some(endpoint.clone());
            self.publish(&state);
        }
        tokio::spawn(discovery::advertise(
            self.clone(),
            endpoint,
            self.resume.clone(),
        ));
        let limit = Arc::new(Semaphore::new(12));
        loop {
            let (socket, remote) = listener.accept().await?;
            let Ok(permit) = limit.clone().try_acquire_owned() else {
                continue;
            };
            let SocketAddr::V4(remote) = remote else {
                continue;
            };
            if !self
                .inner
                .lock()
                .await
                .interfaces
                .iter()
                .any(|interface| interface.contains(*remote.ip()))
            {
                continue;
            }
            let lan = self.clone();
            let tls = tls.clone();
            tokio::spawn(async move {
                let _permit = permit;
                socket::serve(lan, tls, socket).await;
            });
        }
    }

    pub async fn set_interfaces(&self, interfaces: Vec<Interface>) {
        let mut state = self.inner.lock().await;
        if state.interfaces != interfaces {
            state.grant = None;
        }
        state.interfaces = interfaces;
        self.publish(&state);
    }

    fn publish(&self, state: &Inner) {
        let _ = self.app.emit("lan:connection-changed", state.snapshot());
        if let Some(menu) = self.app.try_state::<crate::tray::TrayMenu>() {
            menu.set_peer(
                state
                    .active
                    .as_ref()
                    .map(|active| active.peer.device_name.as_str()),
            );
        }
    }

    pub async fn snapshot(&self) -> Snapshot {
        self.inner.lock().await.snapshot()
    }

    pub async fn generate(&self) -> CommandResult<PairingPayload> {
        let mut state = self.inner.lock().await;
        let endpoint = state.endpoint()?.clone();
        if state.pending.is_some() || state.active.is_some() {
            return Err(CommandError::Busy);
        }
        let ips: Vec<_> = state
            .interfaces
            .iter()
            .map(|interface| interface.address)
            .collect();
        if ips.is_empty() {
            return Err(CommandError::NoLan);
        }
        let token = crypto::random().map_err(|_| CommandError::Unavailable)?;
        let pin = crypto::pin().map_err(|_| CommandError::Unavailable)?;
        let expires_at = (protocol::now_ms() + 60_000) / 1000 * 1000;
        let qr = Qr {
            v: 1,
            id: endpoint.id,
            name: endpoint.name,
            ips: ips.clone(),
            port: endpoint.port,
            fp: hex::encode(endpoint.fingerprint),
            token: STANDARD.encode(token),
            exp: expires_at / 1000,
        };
        state.grant = Some(Grant {
            token,
            pin: pin.clone(),
            expires: Instant::now() + GRANT_LIFETIME,
            failures: 0,
        });
        state.pairing_result = None;
        self.publish(&state);
        Ok(PairingPayload {
            qr,
            ips,
            port: endpoint.port,
            expires_at,
            manual_pin: pin,
        })
    }

    pub async fn confirm(&self, session: Uuid, accept: bool) -> CommandResult<()> {
        let mut state = self.inner.lock().await;
        let pending = state.pending.as_mut().ok_or(CommandError::SessionEnded)?;
        if pending.display.session_id != session || Instant::now() >= pending.deadline {
            return Err(CommandError::SessionEnded);
        }
        pending
            .answer
            .take()
            .ok_or(CommandError::SessionEnded)?
            .send(accept)
            .map_err(|_| CommandError::SessionEnded)
    }

    pub async fn ping(&self) -> CommandResult<()> {
        let state = self.inner.lock().await;
        state
            .active
            .as_ref()
            .ok_or(CommandError::NotConnected)?
            .ping
            .try_send(())
            .map_err(|_| CommandError::Busy)
    }

    pub async fn disconnect(&self) -> CommandResult<()> {
        let state = self.inner.lock().await;
        let active = state.active.as_ref().ok_or(CommandError::NotConnected)?;
        let _ = active.close.send(Some(Reject::Disconnected));
        Ok(())
    }

    pub async fn peers(&self) -> CommandResult<Vec<Peer>> {
        let state = self.inner.lock().await;
        state.endpoint()?;
        Ok(state.trust.devices.clone())
    }

    pub async fn revoke(&self, id: Uuid) -> CommandResult<()> {
        let mut state = self.inner.lock().await;
        let mut next = state.trust.clone();
        next.devices.retain(|peer| peer.device_id != id);
        state.save(next).await?;
        let allowed: HashSet<_> = state
            .trust
            .devices
            .iter()
            .map(|peer| peer.cert_fingerprint_sha256.clone())
            .collect();
        state
            .approved
            .retain(|fingerprint| allowed.contains(fingerprint));
        if state
            .pending
            .as_ref()
            .is_some_and(|pending| pending.peer.device_id == id)
        {
            state.pending = None;
            state.pairing_result = Some(Reject::Revoked);
        }
        if let Some(active) = &state.active
            && active.peer.device_id == id
        {
            let _ = active.close.send(Some(Reject::Revoked));
        }
        self.publish(&state);
        Ok(())
    }

    pub async fn policy(&self) -> CommandResult<Policy> {
        let state = self.inner.lock().await;
        state.endpoint()?;
        Ok(state.trust.policy)
    }

    pub async fn set_policy(&self, policy: Policy) -> CommandResult<()> {
        let mut state = self.inner.lock().await;
        state.endpoint()?;
        let mut next = state.trust.clone();
        if next.policy != policy {
            next.policy = policy;
            state.save(next).await?;
        }
        Ok(())
    }

    async fn authorize(
        &self,
        request: PairRequest,
        fingerprint: [u8; 32],
    ) -> Result<Authorization, Reject> {
        let mut state = self.inner.lock().await;
        if state.active.is_some() || state.pending.is_some() {
            return Err(Reject::Busy);
        }
        let endpoint = state.endpoint.clone().ok_or(Reject::Busy)?;
        let fingerprint_hex = hex::encode(fingerprint);
        let peer_name = protocol::clean_name(&request.device_name).ok_or(Reject::Invalid)?;
        if !protocol::is_v4(request.device_id) {
            return Err(Reject::Invalid);
        }
        let existing = state
            .trust
            .devices
            .iter()
            .find(|peer| peer.cert_fingerprint_sha256 == fingerprint_hex)
            .cloned();
        if existing
            .as_ref()
            .is_some_and(|peer| peer.device_id != request.device_id)
        {
            return Err(Reject::Invalid);
        }
        let now = protocol::now_ms();
        let (secret, nonce) = if request.token.is_none() && request.pin.is_none() {
            let peer = existing.clone().ok_or(Reject::PairRequired)?;
            if state.trust.policy.expired(now, peer.last_seen_at) {
                return Err(Reject::PairRequired);
            }
            if state.trust.policy != Policy::AlwaysAskOnReboot
                || state.approved.contains(&fingerprint_hex)
            {
                return Ok(Authorization::Resume(peer));
            }
            let nonce = crypto::random::<32>().map_err(|_| Reject::Busy)?;
            (nonce.to_vec(), Some(STANDARD.encode(nonce)))
        } else {
            (Self::consume_grant(&mut state, &request)?, None)
        };
        let sas =
            crypto::sas(&secret, &endpoint.fingerprint, &fingerprint).ok_or(Reject::Invalid)?;
        let session_id = Uuid::new_v4();
        let deadline = Instant::now() + CONFIRM_LIFETIME;
        let expires_at = now + 45_000;
        let display = Pairing {
            session_id,
            device_name: peer_name.clone(),
            sas,
            expires_at,
        };
        let peer = Peer {
            device_id: request.device_id,
            device_name: peer_name,
            cert_fingerprint_sha256: fingerprint_hex,
            paired_at: existing
                .filter(|_| nonce.is_some())
                .map_or(now, |peer| peer.paired_at),
            last_seen_at: now,
        };
        let (sender, answer) = oneshot::channel();
        state.pairing_result = None;
        state.pending = Some(Pending {
            display: display.clone(),
            peer,
            deadline,
            answer: Some(sender),
        });
        let _ = self.app.emit("lan:pairing-sas", &display);
        self.publish(&state);
        let challenge = protocol::PairChallenge {
            session_id,
            desktop_id: endpoint.id,
            desktop_name: endpoint.name,
            expires_at,
            nonce,
        };
        Ok(Authorization::Confirm {
            challenge,
            answer,
            deadline,
        })
    }

    fn consume_grant(state: &mut Inner, request: &PairRequest) -> Result<Vec<u8>, Reject> {
        let grant = state.grant.as_mut().ok_or(Reject::PairRequired)?;
        if Instant::now() >= grant.expires {
            state.grant = None;
            return Err(Reject::Expired);
        }
        let secret = match (&request.token, &request.pin) {
            (Some(token), None) if token.len() == 44 => STANDARD
                .decode(token)
                .ok()
                .filter(|decoded| bool::from(grant.token.as_slice().ct_eq(decoded.as_slice()))),
            (None, Some(pin))
                if pin.len() == 6 && bool::from(grant.pin.as_bytes().ct_eq(pin.as_bytes())) =>
            {
                Some(pin.as_bytes().to_vec())
            }
            _ => None,
        };
        if secret.is_some() {
            state.grant = None;
        } else {
            grant.failures += 1;
            if grant.failures >= 5 {
                state.grant = None;
            }
        }
        secret.ok_or(Reject::Invalid)
    }

    async fn activate(
        &self,
        connection: Uuid,
        peer_ip: Option<String>,
        session: Result<Uuid, Peer>,
        ping: mpsc::Sender<()>,
        outbound: mpsc::Sender<Message>,
        close: watch::Sender<Option<Reject>>,
    ) -> Result<(), Reject> {
        let mut state = self.inner.lock().await;
        if state.active.is_some() {
            return Err(Reject::Busy);
        }
        let mut next = state.trust.clone();
        let (mut peer, confirmed) = match session {
            Ok(id) => {
                let pending = state
                    .pending
                    .as_ref()
                    .filter(|pending| {
                        pending.display.session_id == id && Instant::now() < pending.deadline
                    })
                    .ok_or(Reject::Expired)?;
                (pending.peer.clone(), true)
            }
            Err(peer) => {
                if state.pending.is_some() {
                    return Err(Reject::Busy);
                }
                if !next.devices.iter().any(|item| {
                    item.device_id == peer.device_id
                        && item.cert_fingerprint_sha256 == peer.cert_fingerprint_sha256
                }) || next.policy.expired(protocol::now_ms(), peer.last_seen_at)
                    || (next.policy == Policy::AlwaysAskOnReboot
                        && !state.approved.contains(&peer.cert_fingerprint_sha256))
                {
                    return Err(Reject::PairRequired);
                }
                (peer, false)
            }
        };
        peer.last_seen_at = protocol::now_ms();
        next.devices
            .retain(|existing| existing.device_id != peer.device_id);
        next.devices.push(peer.clone());
        state.save(next).await.map_err(|_| Reject::Busy)?;
        if confirmed {
            state.pending = None;
            state.approved.insert(peer.cert_fingerprint_sha256.clone());
        }
        state.grant = None;
        state.pairing_result = None;
        state.active = Some(Active {
            connection,
            peer,
            peer_ip,
            ping,
            outbound,
            close,
            device_status: None,
            latency_ms: None,
        });
        self.exchange.set_connection(Some(connection)).await;
        self.publish(&state);
        drop(state);
        self.controls.connected(connection).await;
        Ok(())
    }

    pub async fn feature_session(&self, feature: Feature) -> CommandResult<Uuid> {
        let state = self.inner.lock().await;
        let active = state
            .active
            .as_ref()
            .filter(|active| active.close.borrow().is_none())
            .ok_or(CommandError::NotConnected)?;
        if !active
            .device_status
            .as_ref()
            .is_some_and(|status| status.features.contains(&feature))
        {
            return Err(CommandError::FeatureUnavailable);
        }
        Ok(active.connection)
    }

    pub async fn send_feature(&self, session: Uuid, message: Message) -> CommandResult<()> {
        let state = self.inner.lock().await;
        state
            .active
            .as_ref()
            .filter(|active| active.connection == session && active.close.borrow().is_none())
            .ok_or(CommandError::NotConnected)?
            .outbound
            .try_send(message)
            .map_err(|_| CommandError::Busy)
    }

    async fn end_pairing(&self, id: Uuid, reason: Reject) {
        let mut state = self.inner.lock().await;
        if state
            .pending
            .as_ref()
            .is_some_and(|pending| pending.display.session_id == id)
        {
            state.pending = None;
            state.pairing_result = Some(reason);
            self.publish(&state);
        }
    }

    pub async fn transfer_peer(&self, fingerprint: Option<&str>) -> CommandResult<(Uuid, String)> {
        let state = self.inner.lock().await;
        let active = state
            .active
            .as_ref()
            .filter(|active| active.close.borrow().is_none())
            .ok_or(CommandError::NotConnected)?;
        let peer = &active.peer.cert_fingerprint_sha256;
        if fingerprint.is_some_and(|value| value != peer)
            || !state.trust.devices.iter().any(|record| {
                record.cert_fingerprint_sha256 == *peer && record.device_id == active.peer.device_id
            })
        {
            return Err(CommandError::NotConnected);
        }
        if !active
            .device_status
            .as_ref()
            .is_some_and(|status| status.features.contains(&Feature::Transfer))
        {
            return Err(CommandError::FeatureUnavailable);
        }
        Ok((active.connection, peer.clone()))
    }

    async fn device_status(&self, connection: Uuid, status: DeviceStatus) {
        if status.battery_level > 100 || protocol::clean_name(&status.device_name).is_none() {
            return;
        }
        let mut state = self.inner.lock().await;
        if let Some(active) = state
            .active
            .as_mut()
            .filter(|active| active.connection == connection)
        {
            let first_status = active.device_status.is_none();
            let resumed = first_status && status.features.contains(&Feature::Transfer);
            let sync_macros = first_status && status.features.contains(&Feature::Input);
            let fingerprint = active.peer.cert_fingerprint_sha256.clone();
            active.device_status = Some(status);
            self.publish(&state);
            drop(state);
            if resumed {
                self.transfers.resumed(self, connection, &fingerprint).await;
            }
            if sync_macros {
                self.tools.sync_macros(self, connection).await;
            }
        }
    }

    async fn latency(&self, connection: Uuid, value: u64) {
        let mut state = self.inner.lock().await;
        if let Some(active) = state
            .active
            .as_mut()
            .filter(|active| active.connection == connection)
        {
            active.latency_ms = Some(value);
            active.peer.last_seen_at = protocol::now_ms();
            self.publish(&state);
        }
    }

    async fn ended(&self, connection: Uuid, unexpected: bool) {
        let mut state = self.inner.lock().await;
        if state
            .active
            .as_ref()
            .is_none_or(|active| active.connection != connection)
        {
            return;
        }
        self.exchange.set_connection(None).await;
        if let Some(active) = state.active.take() {
            let mut next = state.trust.clone();
            if let Some(peer) = next
                .devices
                .iter_mut()
                .find(|peer| peer.device_id == active.peer.device_id)
            {
                peer.last_seen_at = active.peer.last_seen_at;
                let _ = state.save(next).await;
            }
        }
        self.publish(&state);
        drop(state);
        self.controls.disconnected(connection, unexpected).await;
        self.tools.disconnected(connection).await;
        self.transfers.disconnected(connection, !unexpected).await;
    }
}
