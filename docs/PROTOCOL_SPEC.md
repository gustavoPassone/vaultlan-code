# VaultLAN — Local Network Protocol Specification (`v1.0`)

This document is the canonical contract between **VaultLAN Desktop** (`apps/desktop`) and **VaultLAN Android** (`apps/android`).

---

## 1. Discovery (mDNS / Zeroconf)

- **Service Type:** `_vaultlan._tcp.local.`
- **Default Port:** `53317` (Desktop binds `53317`; if unavailable, binds ephemeral port `0` and advertises the bound port via mDNS and QR Code).
- **TXT Records Advertised by Desktop:**
  - `ver=1` (Protocol major version)
  - `id=<device_uuid_v4>` (Stable unique Desktop ID)
  - `name=<hostname>` (Display name)
  - `fp=<first_16_hex_of_sha256_cert>` (Certificate fingerprint prefix for fast matching)

---

## 2. Cryptographic Identity & Pairing (TOFU + mTLS)

- **Identity Keypair:** On first launch, both Desktop and Android generate a persistent **ECDSA P-256 (`secp256r1`)** keypair and self-signed X.509 certificate valid for 10 years. The fingerprint is SHA-256 of the complete certificate DER, encoded as 64 lowercase hexadecimal characters on the wire.
  - Windows storage: **Windows Credential Manager** (DPAPI encrypted).
  - Android storage: **Android Keystore** (hardware-backed when available).
- **QR Code Pairing Payload (JSON, expires in 60 seconds):**
  ```json
  {
    "v": 1,
    "id": "desktop-uuid-v4",
    "name": "DESKTOP-WORK",
    "ips": ["192.168.1.15"],
    "port": 53317,
    "fp": "full_sha256_hex_of_desktop_cert",
    "token": "single_use_32_byte_base64_nonce",
    "exp": 1765210000
  }
  ```

- **Manual Fallback:** Enter the Desktop's directly connected IPv4 address, port and six ASCII digits. A single 60-second Desktop grant holds both the QR token and the PIN. A correct request consumes the whole grant. Close the grant after five failed credential attempts.
- **Verification (MITM Prevention):**
  1. Require TLS 1.3 and proof of possession of both certificate keys. Android pins the full Desktop fingerprint from the QR or from a saved peer. With manual entry, Android temporarily accepts the valid self-signed P-256 certificate presented at the entered address and uses its full fingerprint for the SAS. The PIN alone never authorizes a peer.
  2. Derive the SAS with HKDF-SHA256, absent salt, and `info = desktop_fp || android_fp` using the two raw 32-byte digests. The input key material is the QR token decoded from standard Base64, the six ASCII bytes of the manual PIN, or the decoded 32-byte nonce for reauthorization. Expand to four bytes, read as an unsigned big-endian integer, reduce modulo 1,000,000, then zero-pad and format as `DDD-DDD`.
  3. Show the locally calculated SAS on both devices. Both users must explicitly accept the matching code within 45 seconds. Do not send the SAS over the network. On rejection or timeout, close the temporary socket.
  4. Commit the peer fingerprint only after both confirmations. Desktop sends its final `PAIR_CONFIRM` after the peer is durably stored. Android saves the current network signature only on confirmed pairing or after local device authentication.
  - **SAS test vector:** input bytes `00 01 … 1f`, Desktop fingerprint `11` repeated 32 times, Android fingerprint `22` repeated 32 times. Expected SAS `713-515`.
- **Session Expiration & Network Change Guard:**
  - The Desktop policy defaults to `30d`. An expired `7d` or `30d` peer needs a fresh QR or PIN. With `always_ask_on_reboot`, the first session for each known certificate after restarting VaultLAN requires a new two-sided SAS confirmation over the already pinned connection. Later connections in the same process can resume directly.
  - On Android, use `ConnectivityManager.LinkProperties` from the active local Wi-Fi or Ethernet network to compute `SHA-256(gatewayIp + subnetPrefix + dnsList)`. Hash the UTF-8 lines `gateway IPv4\nnetwork IPv4/prefixLength\nDNS list`; use canonical IP text, remove IPv6 scope suffixes, deduplicate and lexically sort DNS addresses, and join them with commas. A missing IPv4 default gateway or subnet means no usable signature.
  - If a saved peer has an unfamiliar signature, pause before opening a socket. Require Android biometric or device credential confirmation bound to that peer and that signature. Recheck the signature before opening or continuing a session. No location permission is required.

---

## 3. Transport & Framing

- **Control Channel:** Persistent **TLS 1.3 Mutual Auth (mTLS)** WebSocket (`wss://<ip>:<port>/ws/v1`) or Length-Prefixed TCP Frame (4-byte Big-Endian uint32 length + UTF-8 JSON payload). **Selected standard: mTLS WebSocket (**`wss`**)** for clean framing, built-in ping/pong heartbeats, and easy Rust (`tokio-tungstenite` + `rustls`) / Kotlin (`OkHttp` TLS 1.3) parity.
- **Heartbeat:** Send a `PING` every `15s`; if the matching `PONG` does not arrive within `5s`, mark disconnected. For saved peers retry after `1s, 2s, 4s, 8s` (capped at 8s) with mDNS re-query and network trust checks.
- **Resume from Sleep:** On Windows Power Resume event, Desktop restarts mDNS advertisement and accepts immediate reconnection.

---

## 4. Base Message Envelope

Every JSON message over the mTLS channel MUST conform to this envelope:

JSON

```
{
  "id": "uuid-v4",
  "ts": 1765210000123,
  "type": "MESSAGE_TYPE",
  "payload": {}
}
```

### Pairing and heartbeat control messages

- `PAIR_REQUEST` (Android to Desktop): `{ "deviceId": "uuid-v4", "deviceName": "Phone", "token": "base64" }` or the same payload with `"pin": "012345"` in place of `token`. A pinned resume sends neither credential.
- `PAIR_CHALLENGE` (Desktop to Android): `{ "sessionId": "uuid-v4", "desktopId": "uuid-v4", "desktopName": "PC", "expiresAt": 1765210000123, "nonce": null }`. Use a Base64 nonce only for pinned reauthorization. `expiresAt` is Unix milliseconds for display. Each app also uses a local monotonic confirmation limit.
- `PAIR_CONFIRM` (both directions): `{ "sessionId": "uuid-v4" }`. Android sends its local acceptance. Desktop sends the final acknowledgment only after both confirmations and a successful write. An ordinary pinned resume uses Desktop acknowledgment with `"sessionId": null`.
- `PAIR_REJECT` (both directions): `{ "sessionId": "uuid-v4 or null", "reason": "declined" }`. Reasons are `declined`, `expired`, `invalid`, `busy`, `pair_required`, `revoked` and `disconnected`. A rejection ends the attempt or current session. After an explicit disconnect or revocation, stop automatic retries for that peer until user action.
- `PING`: `{ "sentAt": 1765210000123 }`. `PONG`: `{ "pingId": "original envelope id", "sentAt": 1765210000123 }`. Echo the timestamp and ID, and measure elapsed milliseconds on the sender's monotonic clock. Both directions use the same structure.
- Before authorization, process pairing messages only. After authorization, synchronize `DEVICE_STATUS` and answer heartbeat messages. Require text frames on `/ws/v1` and limit each JSON envelope to 16 KiB.
- The Desktop final `PAIR_CONFIRM` and the Android `DEVICE_STATUS` may advertise `notifications`, `clipboard`, `links`, `transfer`, `media`, `input` and `ring` in `features`. A feature requires support from both peers. An absent list indicates a pairing and heartbeat-only peer. Ignore unknown feature names.

### Standardized `MESSAGE_TYPE` Definitions

1. `DEVICE_STATUS` (Android <-> Desktop)
   - Payload: `{ "batteryLevel": 84, "isCharging": false, "deviceName": "Galaxy S24", "freeStorageBytes": 42000000000 }`
2. `NOTIFICATION_POST` (Android -> Desktop)
   - Payload (backward-compatible extended schema):
     ```json
     {
       "notifId": "string",
       "messageId": "string",
       "appPackage": "com.whatsapp",
       "appName": "WhatsApp",
       "title": "DAVI",
       "body": "mando sim",
       "messages": [
         { "sender": "DAVI", "text": "mando sim", "ts": 1765210000123 }
       ],
       "appIconBase64": "optional_base64_webp_or_png_48x48_sent_once_per_session",
       "appIconMime": "image/webp",
       "isSilent": false,
       "canReply": true
     }
     ```
   - Android uses a **blacklist (`mutedPackages`)** model: all installed apps mirror notifications by default once listener access is granted, skipping self (`com.vaultlan.app`), `FLAG_ONGOING_EVENT`, `FLAG_GROUP_SUMMARY` summaries, blank content, and user-muted packages.
   - Chat notifications extract full recent messages via `NotificationCompat.MessagingStyle` (fallback `EXTRA_TEXT_LINES` / `EXTRA_BIG_TEXT` / `EXTRA_TEXT`) with deterministic `messageId` hashes so Desktop merges chronological conversation history (up to 30 messages per conversation) without overwriting previous messages.
   - `appIconBase64` (`48x48` WebP/PNG) is sent at most once per `appPackage` per active connection session and cached in memory on Desktop.
   - _Anti-Flood Rule:_ Desktop shows up to three eligible pop-ups per app in a five-second window and summarizes additional notifications in one pop-up. Silent notifications remain visible in the session history.
3. `NOTIFICATION_ACTION` (Desktop -> Android)
   - Payload: `{ "notifId": "string", "action": "DISMISS | REPLY | MUTE_APP | UNMUTE_APP", "replyText": "Ok!", "appPackage": "optional_for_mute_sync" }`
4. `TWO_FA_DETECTED` (Android -> Desktop)
   - Payload: `{ "code": "849201", "sender": "Banco Atlas", "appName": "Messages", "appPackage": "com.google.android.apps.messaging", "expiresAt": 1765210090123 }`
   - When a likely one-time verification code is detected on Android, the raw notification is suppressed from `NOTIFICATION_POST` and only the extracted code + sender metadata is delivered via `TWO_FA_DETECTED` over the encrypted local mTLS tunnel.
   - _Zero Auto-Copy Rule:_ Desktop MUST NEVER write a 2FA code to the Windows clipboard automatically. It keeps active codes in memory only (auto-expiring after 90 seconds and cleared on disconnect) and writes to the clipboard ONLY upon explicit user click on `[ Copy <code> ]` in the Desktop UI or native Windows Toast action button.
5. `CLIPBOARD_SYNC` (Bidirectional)
   - Payload: `{ "mimeType": "text/plain", "content": "hello", "sha256": "hex_hash" }`
   - _Anti-Loop Rule:_ Both clients calculate SHA-256 of UTF-8 text and verify the received digest before writing to the local clipboard. Ignore an inbound duplicate and suppress the resulting observer event. The limit is 2,048 UTF-8 bytes. Ignore content flagged as sensitive (`EXTRA_IS_SENSITIVE` on Android). Automatic sending is opt-in and starts with the next clipboard change on an active session. Android reads from the clipboard only while VaultLAN has window focus.
6. `OPEN_URL` (Bidirectional)
   - Payload: `{ "url": "https://example.com" }`
   - _Security Rule:_ Require an absolute HTTP or HTTPS URL with a host and no embedded credentials. Reject malformed URLs and non-HTTP schemes without logging the URL. Open through the system browser. When Android is in the background, offer a notification to open the validated link. Confirm externally supplied Android shares in VaultLAN before relaying their text or URL.
7. `MEDIA_STATE` (Bidirectional: Desktop <-> Android)
   - Payload:
     ```json
     {
       "source": "DESKTOP | ANDROID",
       "appName": "Spotify",
       "title": "Song Name",
       "artist": "Artist",
       "isPlaying": true,
       "volumePercent": 65,
       "isMuted": false,
       "unavailableReason": null
     }
     ```
   - `unavailableReason` is `null` or `"PERMISSION_REQUIRED"` (for example, when Android Notification Listener access has been revoked).
   - _Anti-Loop Rule:_ Desktop renders Android's player UI strictly from frames with `"source": "ANDROID"` and ignores `"DESKTOP"`. Android renders PC's player UI strictly from frames with `"source": "DESKTOP"` (or omitted `source` from legacy Desktop peers) and ignores `"ANDROID"`.
8. `MEDIA_COMMAND` (Bidirectional: Desktop <-> Android)
   - Payload:
     ```json
     {
       "target": "DESKTOP | ANDROID",
       "command": "PLAY_PAUSE | NEXT | PREV | VOLUME_SET | MUTE_TOGGLE",
       "volumePercent": 70
     }
     ```
   - _Anti-Loop Rule:_ Desktop executes `MEDIA_COMMAND` ONLY when `"target": "DESKTOP"` (or omitted `target` for backward compatibility with legacy Android clients) and NEVER executes `"target": "ANDROID"`. Android executes `MEDIA_COMMAND` ONLY when `"target": "ANDROID"` and NEVER echoes back a `MEDIA_COMMAND`.
9. `INPUT_EVENT` (Android -> Desktop — Trackpad, Keyboard & Macros)
   - Payload: `{ "kind": "MOUSE_MOVE | MOUSE_CLICK | SCROLL | KEY_TEXT | MACRO", "dx": 12, "dy": -4, "button": "LEFT | RIGHT", "text": "", "macroId": "<ALLOWLISTED_MACRO>" }`
   - Strict `macroId` Allowlist (any value outside this allowlist MUST be rejected with a typed error):
     - Presentation: `SLIDE_START`, `SLIDE_PREV`, `SLIDE_NEXT`, `SLIDE_BLACK_SCREEN`, `SLIDE_EXIT`
     - Power & Session: `LOCK_PC`, `SLEEP_PC`, `DISPLAY_OFF`
     - Navigation & Windows: `NAV_BACK`, `NAV_FORWARD`, `TAB_PREV`, `TAB_NEXT`, `TOGGLE_FULLSCREEN`, `SWITCH_WINDOW`, `SHOW_DESKTOP`
     - System Utilities: `MUTE_MIC`, `SCREENSHOT`, `OPEN_CALC`, `OPEN_TASK_MANAGER`
   - Desktop defaults remote input permission (`remote_control_enabled`) to `true` and persists user preference locally. Desktop sends `INPUT_STATE` (`{ "enabled": true | false }`) immediately upon session start and whenever toggled from the Dashboard. Macros use fixed actions and accept no arguments. `SCROLL` uses signed wheel ticks in `dy`. Keyboard text is bounded, with line feed and backspace as the only controls.
10. `ACTIVE_WINDOW_STATE` (Desktop -> Android)
    - Payload: `{ "category": "PRESENTATION | MEETING | MEDIA | GENERAL", "appLabel": "PowerPoint", "isMicMuted": false }`
    - _Privacy Rule:_ Desktop inspects the foreground process locally and transmits ONLY the coarse category, a sanitized friendly app label, and the default microphone mute boolean — NEVER private browser tab titles, document names, or banking window titles. Emitted only when `category`, `appLabel`, or `isMicMuted` changes while connected.
11. `RING_DEVICE` (Bidirectional — Find My Phone)
    - Payload: `{ "active": true }`
    - Desktop requests start or stop. Android returns the actual state, including after an on-device stop, timeout or playback error. Playback ends within 45 seconds, upon explicit stop or when the active connection ends.
12. File Transfer (Bidirectional over the Desktop mTLS port)
    - `FILE_OFFER`: `{ "transferId": "uuid", "fileName": "video.mp4", "sizeBytes": 1073741824, "sha256": "hex", "chunkSize": 1048576 }`
    - Receiver checks real free space (`freeSpace > sizeBytes * 1.05` for a fresh transfer, counting already written bytes for a resume). `FILE_REJECT` carries `{ "transferId": "uuid", "reason": "INSUFFICIENT_STORAGE | INVALID | BUSY | IO_ERROR | INTEGRITY" }`.
    - Android to Desktop: Desktop sends `FILE_ACCEPT` with `{ "transferId": "uuid", "resumeOffset": 0, "transferPath": "/transfer/<transferId>" }`. Android sends HTTPS `PUT` with `Content-Range: bytes <start>-<end>/<total>`. Each successful response is `204` with the next offset in `VaultLAN-Offset`.
    - Desktop to Android: Android sends `FILE_ACCEPT` with `transferId` and `resumeOffset`. Android sends HTTPS `GET` with `Range: bytes=<start>-<end>` to the same relative path. Desktop returns `206` with exact `Content-Range` and body length. Requests use the same pinned OkHttp mTLS client and address as `/ws/v1`. Android does not open a server.
    - Accept only sequential chunks of at most 1 MiB, with inclusive end and a final short chunk. Both HTTPS methods require the authorized WebSocket peer's certificate, active session and accepted transfer ID. A zero-byte file has no HTTP chunks. Verify the complete SHA-256 before publishing a receiver's temporary `<transferId>.part` file under a sanitized collision-free name.
    - `FILE_PROGRESS` carries `{ "transferId": "uuid", "bytesTransferred": 1048576 }`. `FILE_COMPLETE` carries `{ "transferId": "uuid" }` and is sent by the receiver after verification and publication. `FILE_CANCEL` carries `{ "transferId": "uuid" }` and stops I/O and removes staging data. Failed integrity checks remove staging data and return `FILE_REJECT`.
    - After an unexpected disconnect, a sender may repeat the same offer after the same peer authenticates again. A receiver responds with its committed offset and retains staging data for up to ten minutes. Reuse requires matching offer metadata and peer identity. Explicit disconnect or revocation cancels the transfer.

---

## 5. Blog Feed Integration (Read-Only, Zero Telemetry)

- Endpoint: `GET https://vaultlan.com/api/feed.json?lang=pt` (or `en`, `es`)
- Response Schema:
  JSON
  ```
  {
    "updatedAt": "2026-12-08T17:00:00Z",
    "latestPostId": "post-slug-123",
    "posts": [
      {
        "id": "post-slug-123",
        "title": "How to secure your home Wi-Fi network",
        "excerpt": "Practical steps to isolate IoT devices...",
        "category": "Security",
        "publishedAt": "2026-12-08T12:00:00Z",
        "url": "https://vaultlan.com/en/blog/how-to-secure-home-wifi",
        "coverUrl": "https://cdn.vaultlan.com/posts/wifi-cover.webp"
      }
    ]
  }
  ```
- Apps make at most one automatic GET in any 24-hour period across languages, including failed attempts. A manual refresh may make a new GET. Requests carry no device identifiers, credentials or cookies and do not follow redirects.
- Cache the last valid response and the last seen post ID separately for each language. A failed refresh preserves the cached feed. An empty feed may return `latestPostId: null` with `posts: []`. Article clicks open HTTPS URLs on `vaultlan.com` in the system browser. Clients use local artwork and do not fetch `coverUrl` in the app.
- Compare `latestPostId` against the saved post ID to show the unread indicator. Mark the latest displayed post as read when its blog tab is open. Publication notifications are a local opt-in.
