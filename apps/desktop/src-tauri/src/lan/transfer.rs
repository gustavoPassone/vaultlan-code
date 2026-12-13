mod files;

use std::{collections::HashMap, io, path::PathBuf, sync::Arc, time::Duration};

use http_body_util::{BodyExt, Full, Limited};
use hyper::{
    Method, Request, Response, StatusCode,
    body::{Bytes, Incoming},
    header,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tokio::{
    fs::{self, OpenOptions},
    io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt, SeekFrom},
    sync::Mutex,
    time::{Instant, timeout},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::{
    CommandError, CommandResult,
    protocol::{
        self, FileAccept, FileFailure, FileId, FileOffer, FileProgress, FilePurpose, FileReject,
        Message,
    },
    server::Lan,
    storage,
};

const KEEP: Duration = Duration::from_secs(600);
const LIMIT: usize = 12;
const MAX_FILE: u64 = i64::MAX as u64;

#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Stage {
    Waiting,
    Active,
    Paused,
    Complete,
    Failed,
    Cancelled,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferView {
    id: Uuid,
    name: String,
    size: u64,
    bytes: u64,
    bytes_per_second: u64,
    sending: bool,
    stage: Stage,
    error: Option<FileFailure>,
    updated_at: u64,
}

struct Entry {
    session: Uuid,
    peer: String,
    offer: FileOffer,
    path: PathBuf,
    destination: Option<PathBuf>,
    accepted: bool,
    verifying: bool,
    served_until: u64,
    since: Instant,
    base: u64,
    touched: Instant,
    view: TransferView,
}

#[derive(Clone)]
struct Tracked {
    cancel: CancellationToken,
    owner: String,
    data: Arc<Mutex<Entry>>,
}

#[derive(Clone, Default, Deserialize, Serialize)]
struct Preferences {
    directory: Option<PathBuf>,
}

pub struct Transfers {
    app: AppHandle,
    records: Mutex<HashMap<Uuid, Tracked>>,
    prefs: Mutex<Preferences>,
}

impl Transfers {
    pub fn new(app: AppHandle) -> Self {
        Self {
            app,
            records: Mutex::default(),
            prefs: Mutex::default(),
        }
    }

    fn settings(&self) -> CommandResult<PathBuf> {
        self.app
            .path()
            .app_data_dir()
            .map(|p| p.join("transfer_settings.json"))
            .map_err(|_| CommandError::TransferFailed)
    }

    pub async fn load(&self) {
        if let Ok(path) = self.settings()
            && let Ok(bytes) = fs::read(path).await
            && let Ok(saved) = serde_json::from_slice::<Preferences>(&bytes)
        {
            *self.prefs.lock().await = saved;
        }
    }

    pub async fn directory(&self) -> CommandResult<PathBuf> {
        if let Some(path) = self.prefs.lock().await.directory.clone() {
            return Ok(path);
        }
        self.app
            .path()
            .download_dir()
            .map(|path| path.join("VaultLAN"))
            .map_err(|_| CommandError::TransferFailed)
    }

    pub async fn set_directory(&self, path: PathBuf) -> CommandResult<()> {
        let path = fs::canonicalize(path)
            .await
            .map_err(|_| CommandError::TransferFailed)?;
        if !fs::metadata(&path).await.is_ok_and(|info| info.is_dir()) {
            return Err(CommandError::TransferFailed);
        }
        let mut settings = self.prefs.lock().await;
        let next = Preferences {
            directory: Some(path),
        };
        storage::write_json(&self.settings()?, &next)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        *settings = next;
        Ok(())
    }

    async fn insert(
        &self,
        peer: String,
        session: Uuid,
        offer: FileOffer,
        path: PathBuf,
        destination: Option<PathBuf>,
    ) -> Result<Tracked, FileFailure> {
        let mut records = self.records.lock().await;
        if records.len() >= LIMIT || records.contains_key(&offer.transfer_id) {
            return Err(FileFailure::Busy);
        }
        let now = Instant::now();
        let view = TransferView {
            id: offer.transfer_id,
            name: files::name(&offer.file_name),
            size: offer.size_bytes,
            bytes: 0,
            bytes_per_second: 0,
            sending: destination.is_none(),
            stage: Stage::Waiting,
            error: None,
            updated_at: protocol::now_ms(),
        };
        let owner = peer.clone();
        let entry = Entry {
            session,
            peer,
            offer,
            path,
            destination,
            accepted: false,
            verifying: false,
            served_until: 0,
            since: now,
            base: 0,
            touched: now,
            view,
        };
        let tracked = Tracked {
            cancel: CancellationToken::new(),
            owner,
            data: Arc::new(Mutex::new(entry)),
        };
        records.insert(tracked.data.lock().await.view.id, tracked.clone());
        Ok(tracked)
    }

    async fn get(&self, id: Uuid) -> Option<Tracked> {
        self.records.lock().await.get(&id).cloned()
    }

    async fn entries(&self) -> Vec<Tracked> {
        self.records.lock().await.values().cloned().collect()
    }

    pub async fn list(&self) -> Vec<TransferView> {
        let mut result = Vec::new();
        for tracked in self.entries().await {
            result.push(tracked.data.lock().await.view.clone());
        }
        result.sort_by(|a, b| {
            let a_active = matches!(a.stage, Stage::Waiting | Stage::Active | Stage::Paused);
            let b_active = matches!(b.stage, Stage::Waiting | Stage::Active | Stage::Paused);
            b_active
                .cmp(&a_active)
                .then_with(|| b.updated_at.cmp(&a.updated_at))
                .then_with(|| a.id.cmp(&b.id))
        });
        result
    }

    pub async fn clear_finished(&self) {
        let mut removed = Vec::new();
        for tracked in self.entries().await {
            let entry = tracked.data.lock().await;
            let id = entry.view.id;
            let finished = entry.terminal();
            drop(entry);
            if finished && self.records.lock().await.remove(&id).is_some() {
                removed.push(id);
            }
        }
        for id in removed {
            let _ = self.app.emit("lan:transfer-removed", id);
        }
    }

    fn emit(&self, entry: &Entry) {
        let _ = self.app.emit("lan:transfer", entry.view.clone());
    }

    pub async fn send(&self, lan: &Lan, path: PathBuf) -> CommandResult<()> {
        let (session, peer) = lan.transfer_peer(None).await?;
        let name = path
            .file_name()
            .and_then(|v| v.to_str())
            .map(files::name)
            .ok_or(CommandError::TransferFailed)?;
        if !fs::metadata(&path)
            .await
            .is_ok_and(|meta| meta.is_file() && meta.len() <= MAX_FILE)
        {
            return Err(CommandError::TransferFailed);
        }
        let (size, sha256) = files::hash(&path, &CancellationToken::new())
            .await
            .map_err(|_| CommandError::TransferFailed)?;
        let (current, _) = lan.transfer_peer(Some(&peer)).await?;
        if current != session {
            return Err(CommandError::SessionEnded);
        }
        let offer = FileOffer {
            transfer_id: Uuid::new_v4(),
            file_name: name,
            size_bytes: size,
            sha256,
            chunk_size: files::CHUNK,
            purpose: FilePurpose::General,
        };
        let tracked = self
            .insert(peer, session, offer.clone(), path, None)
            .await
            .map_err(|_| CommandError::Busy)?;
        self.emit(&*tracked.data.lock().await);
        if let Err(error) = lan.send_feature(session, Message::FileOffer(offer)).await {
            self.pause(&tracked, false).await;
            return Err(error);
        }
        Ok(())
    }

    async fn accept_offer(
        &self,
        peer: String,
        session: Uuid,
        offer: FileOffer,
    ) -> Result<Tracked, FileFailure> {
        if !protocol::is_v4(offer.transfer_id)
            || offer.chunk_size != files::CHUNK
            || offer.size_bytes > MAX_FILE
            || offer.sha256.len() != 64
            || offer
                .sha256
                .bytes()
                .any(|c| !matches!(c,b'0'..=b'9'|b'a'..=b'f'))
        {
            return Err(FileFailure::Invalid);
        }
        if let Some(tracked) = self.get(offer.transfer_id).await {
            let mut entry = tracked.data.lock().await;
            if entry.peer != peer
                || entry.offer != offer
                || entry.view.sending
                || tracked.cancel.is_cancelled()
                || !matches!(
                    entry.view.stage,
                    Stage::Paused | Stage::Waiting | Stage::Active | Stage::Complete
                )
            {
                return Err(FileFailure::Invalid);
            }
            if entry.view.stage != Stage::Complete {
                let destination = entry.destination.clone().ok_or(FileFailure::Invalid)?;
                let size = offer.size_bytes;
                let stored = entry.view.bytes;
                check_space(destination, size, stored).await?;
                entry.start(session, stored);
            } else {
                entry.session = session;
            }
            drop(entry);
            return Ok(tracked);
        }
        let directory = self.directory().await.map_err(|_| FileFailure::IoError)?;
        let staging = directory.join(".vaultlan-partials");
        fs::create_dir_all(&staging)
            .await
            .map_err(|_| FileFailure::IoError)?;
        check_space(directory.clone(), offer.size_bytes, 0).await?;
        let part = staging.join(format!("{}.part", offer.transfer_id));
        let tracked = self
            .insert(peer, session, offer, part.clone(), Some(directory))
            .await?;
        if OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(part)
            .await
            .is_err()
        {
            let mut entry = tracked.data.lock().await;
            entry.finish(Stage::Failed, Some(FileFailure::IoError));
            self.emit(&entry);
            return Err(FileFailure::IoError);
        }
        tracked.data.lock().await.start(session, 0);
        Ok(tracked)
    }

    pub async fn incoming(&self, lan: &Lan, session: Uuid, peer: String, message: Message) {
        match message {
            Message::FileOffer(offer) => {
                let id = offer.transfer_id;
                match self.accept_offer(peer, session, offer).await {
                    Err(reason) => {
                        let _ = lan
                            .send_feature(
                                session,
                                Message::FileReject(FileReject {
                                    transfer_id: id,
                                    reason,
                                }),
                            )
                            .await;
                    }
                    Ok(tracked) => {
                        let mut entry = tracked.data.lock().await;
                        self.emit(&entry);
                        let accepted = Message::FileAccept(FileAccept {
                            transfer_id: id,
                            resume_offset: entry.view.bytes,
                            transfer_path: Some(format!("/transfer/{id}")),
                        });
                        if lan.send_feature(session, accepted).await.is_ok()
                            && entry.view.bytes == entry.offer.size_bytes
                            && !entry.verifying
                        {
                            self.verify(lan, &tracked, &mut entry).await;
                        }
                    }
                }
            }
            Message::FileAccept(accept) => {
                let Some(tracked) = self.get(accept.transfer_id).await else {
                    return;
                };
                let mut entry = tracked.data.lock().await;
                if entry.peer == peer
                    && entry.session == session
                    && entry.view.sending
                    && matches!(entry.view.stage, Stage::Waiting | Stage::Paused)
                    && files::offset_valid(accept.resume_offset, entry.offer.size_bytes)
                {
                    entry.start(session, accept.resume_offset);
                    self.emit(&entry);
                }
            }
            Message::FileProgress(progress) => {
                let Some(tracked) = self.get(progress.transfer_id).await else {
                    return;
                };
                let mut entry = tracked.data.lock().await;
                if entry.peer == peer
                    && entry.session == session
                    && entry.view.sending
                    && entry.accepted
                    && progress.bytes_transferred >= entry.view.bytes
                    && progress.bytes_transferred <= entry.served_until
                    && files::offset_valid(progress.bytes_transferred, entry.offer.size_bytes)
                {
                    entry.progress(progress.bytes_transferred);
                    self.emit(&entry);
                }
            }
            Message::FileComplete(done) => {
                let Some(tracked) = self.get(done.transfer_id).await else {
                    return;
                };
                let mut entry = tracked.data.lock().await;
                if entry.peer == peer
                    && entry.session == session
                    && entry.view.sending
                    && entry.accepted
                    && entry.served_until == entry.offer.size_bytes
                {
                    entry.view.bytes = entry.offer.size_bytes;
                    entry.finish(Stage::Complete, None);
                    self.emit(&entry);
                }
            }
            Message::FileCancel(FileId { transfer_id }) => {
                self.remote_stop(peer, session, transfer_id, None).await
            }
            Message::FileReject(FileReject {
                transfer_id,
                reason,
            }) => {
                self.remote_stop(peer, session, transfer_id, Some(reason))
                    .await
            }
            _ => {}
        }
    }

    async fn remote_stop(&self, peer: String, session: Uuid, id: Uuid, error: Option<FileFailure>) {
        if let Some(tracked) = self.get(id).await
            && tracked.owner == peer
        {
            tracked.cancel.cancel();
            let entry = tracked.data.lock().await;
            if entry.peer == peer && entry.session == session && !entry.terminal() {
                drop(entry);
                self.stop(&tracked, error).await;
            }
        }
    }

    pub async fn cancel(&self, lan: &Lan, id: Uuid) -> CommandResult<()> {
        let tracked = self.get(id).await.ok_or(CommandError::InvalidAction)?;
        tracked.cancel.cancel();
        let session = tracked.data.lock().await.session;
        self.stop(&tracked, None).await;
        let _ = lan
            .send_feature(session, Message::FileCancel(FileId { transfer_id: id }))
            .await;
        Ok(())
    }

    async fn stop(&self, tracked: &Tracked, error: Option<FileFailure>) {
        tracked.cancel.cancel();
        let mut entry = tracked.data.lock().await;
        if entry.terminal() {
            return;
        }
        if !entry.view.sending {
            let _ = fs::remove_file(&entry.path).await;
        }
        entry.finish(
            if error.is_some() {
                Stage::Failed
            } else {
                Stage::Cancelled
            },
            error,
        );
        self.emit(&entry);
    }

    async fn pause(&self, tracked: &Tracked, stop: bool) {
        if stop {
            self.stop(tracked, None).await;
            return;
        }
        let mut entry = tracked.data.lock().await;
        if entry.terminal() {
            return;
        }
        entry.finish(Stage::Paused, None);
        self.emit(&entry);
    }

    pub async fn disconnected(&self, session: Uuid, explicit: bool) {
        for tracked in self.entries().await {
            let matches = tracked.data.lock().await.session == session;
            if matches {
                self.pause(&tracked, explicit).await;
            }
        }
    }

    pub async fn resumed(&self, lan: &Lan, session: Uuid, peer: &str) {
        for tracked in self.entries().await {
            let mut entry = tracked.data.lock().await;
            if entry.view.sending
                && entry.view.stage == Stage::Paused
                && entry.peer == peer
                && entry.touched.elapsed() < KEEP
            {
                entry.session = session;
                if lan
                    .send_feature(session, Message::FileOffer(entry.offer.clone()))
                    .await
                    .is_ok()
                {
                    entry.finish(Stage::Waiting, None);
                    self.emit(&entry);
                }
            }
        }
    }

    pub async fn reap(&self) {
        for tracked in self.entries().await {
            let entry = tracked.data.lock().await;
            let id = entry.view.id;
            let expired = entry.touched.elapsed() >= KEEP;
            drop(entry);
            if expired {
                self.stop(&tracked, None).await;
                self.records.lock().await.remove(&id);
                let _ = self.app.emit("lan:transfer-removed", id);
            }
        }
    }

    pub async fn published_path(&self, id: Uuid) -> CommandResult<PathBuf> {
        let tracked = self.get(id).await.ok_or(CommandError::InvalidAction)?;
        let entry = tracked.data.lock().await;
        if entry.view.stage != Stage::Complete {
            return Err(CommandError::InvalidAction);
        }
        Ok(entry.path.clone())
    }

    async fn verify(&self, lan: &Lan, tracked: &Tracked, entry: &mut Entry) {
        let id = entry.view.id;
        if entry.view.stage != Stage::Complete {
            let result = self.commit(tracked, entry).await;
            if let Err(reason) = result {
                let _ = fs::remove_file(&entry.path).await;
                let stage = if tracked.cancel.is_cancelled() {
                    Stage::Cancelled
                } else {
                    Stage::Failed
                };
                entry.finish(stage, Some(reason));
                self.emit(entry);
                let _ = lan
                    .send_feature(
                        entry.session,
                        Message::FileReject(FileReject {
                            transfer_id: id,
                            reason,
                        }),
                    )
                    .await;
                return;
            }
            entry.finish(Stage::Complete, None);
            self.emit(entry);
            if !entry.view.sending {
                if entry.offer.purpose.is_scan() {
                    let published = entry.path.clone();
                    let purpose = entry.offer.purpose;
                    lan.tools.handle_scan_received(published, purpose).await;
                } else if let Some((title, body)) = self
                    .app
                    .try_state::<crate::tray::TrayMenu>()
                    .and_then(|tray| tray.file_received_toast(&entry.view.name))
                {
                    crate::win_toast::show_toast(&self.app, title, body);
                }
            }
        }
        let _ = lan
            .send_feature(
                entry.session,
                Message::FileComplete(FileId { transfer_id: id }),
            )
            .await;
    }

    async fn commit(&self, tracked: &Tracked, entry: &mut Entry) -> Result<(), FileFailure> {
        let base_destination = entry.destination.as_deref().ok_or(FileFailure::Invalid)?;
        let (size, digest) = files::hash(&entry.path, &tracked.cancel)
            .await
            .map_err(|_| FileFailure::IoError)?;
        if size != entry.offer.size_bytes || digest != entry.offer.sha256 {
            return Err(FileFailure::Integrity);
        }
        if tracked.cancel.is_cancelled() {
            return Err(FileFailure::IoError);
        }
        let (destination, publish_name) = if entry.offer.purpose.is_scan() {
            let scans_dir = base_destination.join("Scans");
            fs::create_dir_all(&scans_dir)
                .await
                .map_err(|_| FileFailure::IoError)?;
            (scans_dir, crate::scanner::scan_file_name(&entry.view.name))
        } else {
            (base_destination.to_path_buf(), entry.view.name.clone())
        };
        let path = files::publish(&entry.path, &destination, &publish_name)
            .await
            .map_err(|_| FileFailure::IoError)?;
        entry.view.name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or(&entry.view.name)
            .to_owned();
        entry.path = path;
        Ok(())
    }

    pub async fn http(
        &self,
        lan: Arc<Lan>,
        fingerprint: &[u8; 32],
        request: Request<Incoming>,
    ) -> Response<Full<Bytes>> {
        let Ok((session, peer)) = lan.transfer_peer(Some(&hex::encode(fingerprint))).await else {
            return status(StatusCode::FORBIDDEN);
        };
        let Some(id) = request
            .uri()
            .path()
            .strip_prefix("/transfer/")
            .and_then(|raw| Uuid::parse_str(raw).ok().filter(|id| id.to_string() == raw))
        else {
            return status(StatusCode::NOT_FOUND);
        };
        if request.uri().query().is_some() {
            return status(StatusCode::NOT_FOUND);
        }
        let Some(tracked) = self.get(id).await else {
            return status(StatusCode::NOT_FOUND);
        };
        let mut entry = tracked.data.lock().await;
        if entry.session != session
            || entry.peer != peer
            || !entry.accepted
            || tracked.cancel.is_cancelled()
        {
            return status(StatusCode::FORBIDDEN);
        }
        match (request.method(), entry.view.sending) {
            (&Method::PUT, false) => {
                let response = self.put(&lan, request, &tracked, &mut entry).await;
                if response.status() == StatusCode::NO_CONTENT
                    && !entry.terminal()
                    && !entry.verifying
                    && entry.view.bytes == entry.offer.size_bytes
                {
                    entry.verifying = true;
                    drop(entry);
                    tokio::spawn(async move {
                        let mut entry = tracked.data.lock().await;
                        if !entry.terminal() {
                            lan.transfers.verify(&lan, &tracked, &mut entry).await;
                        }
                        entry.verifying = false;
                    });
                }
                response
            }
            (&Method::GET, true) => self.get_chunk(&lan, request, &tracked, &mut entry).await,
            _ => status(StatusCode::METHOD_NOT_ALLOWED),
        }
    }

    async fn put(
        &self,
        lan: &Lan,
        request: Request<Incoming>,
        tracked: &Tracked,
        entry: &mut Entry,
    ) -> Response<Full<Bytes>> {
        let total = entry.offer.size_bytes;
        let range = request
            .headers()
            .get(header::CONTENT_RANGE)
            .and_then(|value| value.to_str().ok())
            .and_then(|s| s.split_once('/'))
            .and_then(|(part, size)| {
                (size.parse::<u64>().ok() == Some(total))
                    .then(|| files::parse_range(part, "bytes "))
                    .flatten()
            });
        let Some((start, end)) =
            range.filter(|&(start, end)| files::next_range(start, total) == Some((start, end)))
        else {
            return status(StatusCode::RANGE_NOT_SATISFIABLE);
        };
        if end < entry.view.bytes {
            return ack(entry.view.bytes);
        }
        if start != entry.view.bytes || entry.terminal() {
            return status(StatusCode::CONFLICT);
        }
        let count = (end - start + 1) as usize;
        if request
            .headers()
            .get(header::CONTENT_LENGTH)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse::<usize>().ok())
            != Some(count)
        {
            return status(StatusCode::BAD_REQUEST);
        }
        let body = tokio::select! {
            _ = tracked.cancel.cancelled() => return status(StatusCode::GONE),
            result = timeout(Duration::from_secs(10), Limited::new(request.into_body(), count).collect()) => match result {
                Ok(Ok(body)) => body.to_bytes(),
                _ => return status(StatusCode::BAD_REQUEST),
            },
        };
        if body.len() != count
            || tracked.cancel.is_cancelled()
            || lan
                .transfer_peer(Some(&entry.peer))
                .await
                .ok()
                .is_none_or(|(session, _)| session != entry.session)
        {
            return status(StatusCode::CONFLICT);
        }
        let write = async {
            let mut file = OpenOptions::new().write(true).open(&entry.path).await?;
            file.set_len(start).await?;
            file.seek(SeekFrom::Start(start)).await?;
            file.write_all(&body).await?;
            file.flush().await?;
            Ok::<_, io::Error>(())
        }
        .await;
        if write.is_err() {
            return status(StatusCode::INSUFFICIENT_STORAGE);
        }
        entry.progress(end + 1);
        self.emit(entry);
        let _ = lan
            .send_feature(
                entry.session,
                Message::FileProgress(FileProgress {
                    transfer_id: entry.view.id,
                    bytes_transferred: end + 1,
                }),
            )
            .await;
        ack(end + 1)
    }

    async fn get_chunk(
        &self,
        lan: &Lan,
        request: Request<Incoming>,
        tracked: &Tracked,
        entry: &mut Entry,
    ) -> Response<Full<Bytes>> {
        let total = entry.offer.size_bytes;
        let parsed = request
            .headers()
            .get(header::RANGE)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| files::parse_range(v, "bytes="));
        let Some((start, end)) =
            parsed.filter(|&(start, end)| files::next_range(start, total) == Some((start, end)))
        else {
            return status(StatusCode::RANGE_NOT_SATISFIABLE);
        };
        if entry.terminal() || tracked.cancel.is_cancelled() {
            return status(StatusCode::GONE);
        }
        if start > entry.served_until {
            return status(StatusCode::CONFLICT);
        }
        let mut bytes = vec![0; (end - start + 1) as usize];
        let read = async {
            let mut file = fs::File::open(&entry.path).await?;
            if file.metadata().await?.len() != total {
                return Err(io::ErrorKind::InvalidData.into());
            }
            file.seek(SeekFrom::Start(start)).await?;
            file.read_exact(&mut bytes).await?;
            Ok::<_, io::Error>(())
        }
        .await;
        if read.is_err()
            || tracked.cancel.is_cancelled()
            || lan
                .transfer_peer(Some(&entry.peer))
                .await
                .ok()
                .is_none_or(|(session, _)| session != entry.session)
        {
            return status(StatusCode::CONFLICT);
        }
        entry.touched = Instant::now();
        entry.served_until = entry.served_until.max(end + 1);
        Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(
                header::CONTENT_RANGE,
                format!("bytes {start}-{end}/{total}"),
            )
            .header(header::CONTENT_LENGTH, bytes.len())
            .header(header::CONTENT_TYPE, "application/octet-stream")
            .body(Full::new(Bytes::from(bytes)))
            .unwrap_or_else(|_| status(StatusCode::INTERNAL_SERVER_ERROR))
    }
}

impl Entry {
    fn terminal(&self) -> bool {
        matches!(
            self.view.stage,
            Stage::Complete | Stage::Failed | Stage::Cancelled
        )
    }
    fn start(&mut self, session: Uuid, offset: u64) {
        self.session = session;
        self.since = Instant::now();
        self.base = offset;
        self.accepted = true;
        self.served_until = offset;
        self.view.stage = Stage::Active;
        self.progress(offset);
    }
    fn progress(&mut self, bytes: u64) {
        self.view.bytes = bytes;
        self.view.updated_at = protocol::now_ms();
        self.touched = Instant::now();
        let millis = self.since.elapsed().as_millis().max(1);
        self.view.bytes_per_second =
            u64::try_from(u128::from(bytes.saturating_sub(self.base)) * 1000 / millis)
                .unwrap_or(u64::MAX);
    }
    fn finish(&mut self, stage: Stage, error: Option<FileFailure>) {
        self.accepted = false;
        self.view.stage = stage;
        self.view.error = error;
        self.view.bytes_per_second = 0;
        self.view.updated_at = protocol::now_ms();
        self.touched = Instant::now();
    }
}

async fn check_space(path: PathBuf, size: u64, stored: u64) -> Result<(), FileFailure> {
    let free = tokio::task::spawn_blocking(move || files::free(&path))
        .await
        .map_err(|_| FileFailure::IoError)?
        .map_err(|_| FileFailure::IoError)?;
    if !files::disk_enough(free, size, stored) {
        return Err(FileFailure::InsufficientStorage);
    }
    Ok(())
}

pub fn status(code: StatusCode) -> Response<Full<Bytes>> {
    let mut response = Response::new(Full::default());
    *response.status_mut() = code;
    response
}

fn ack(offset: u64) -> Response<Full<Bytes>> {
    Response::builder()
        .status(StatusCode::NO_CONTENT)
        .header("vaultlan-offset", offset)
        .body(Full::default())
        .unwrap_or_else(|_| status(StatusCode::INTERNAL_SERVER_ERROR))
}
