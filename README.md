# VaultLAN

VaultLAN is a zero-cloud, local-network (LAN) phone-to-PC bridge for Windows and Android, paired with a multilingual web platform, public documentation, and blog CMS.

## What Is VaultLAN?

VaultLAN connects your Android phone and Windows PC directly over your local Wi-Fi — **without accounts, cloud servers, cables, or tracking**. Everything stays inside your own network.

Use it to turn both devices into one seamless workspace:

- **Encrypted local pairing:** Connect via QR code (or manually without a camera) and verify a matching 6-digit confirmation code on both screens.
- **Notifications & 2FA codes:** Mirror phone notifications with real app icons and thumbnails, keep chat threads organized by contact/group, open links in one click, and copy detected 2FA verification codes manually only when you click (never overwriting your clipboard automatically).
- **Clipboard, history & quick links:** Share copied text between devices, revisit your last 10 session snippets, and send web links straight to the other device's browser.
- **Wireless file transfer:** Move photos, videos, documents, and large files directly over Wi-Fi without compression.
- **Media, trackpad & two-way shortcuts:** Control media playback, volume, and shortcuts in both directions, use your phone as a remote trackpad, or schedule a PC sleep timer.
- **Specialist tools:** Turn your phone into a document scanner (sent straight to clipboard), physical barcode reader, voice dictation microphone, teleprompter, live PC monitor, and custom macro deck.
- **Privacy controls:** Manage paired devices, approve unfamiliar Wi-Fi networks with biometrics, and enable automatic PC screen lock.

## Architecture

This repository is a monorepo with three applications and shared specifications:

| Path | Description | Stack |
| --- | --- | --- |
| `apps/desktop` | Windows 10/11 desktop app | Tauri v2, Rust, React 19, TypeScript, Tailwind CSS v4 |
| `apps/android` | Native Android app (minSdk 26, targetSdk 35) | Kotlin, Jetpack Compose, Material 3 |
| `apps/web` | Marketing site, localized docs, blog, and `/studio` CMS | Next.js (App Router), TypeScript, Tailwind CSS v4, `@opennextjs/cloudflare` (D1 + R2) |
| `docs/PROTOCOL_SPEC.md` | Specification for PC <-> Android communication and pairing | Markdown |
| `docs/DESIGN_SYSTEM.md` | Shared typography, palette, spacing, and motion tokens | Markdown |
| `docs/USER_DOCS.json` | Single source of truth for public user docs across Web, Desktop, and Android | JSON |

## Zero-Cloud Core

`apps/desktop` and `apps/android` require no user accounts, cloud relays, telemetry SDKs, or ad SDKs. All pairing, clipboard sync, file transfers, notifications, and remote controls happen directly over the local network.

The only external HTTP request performed by the native apps is an optional, anonymous, read-only `GET` to `https://vaultlan.com/api/feed.json` (at most once every 24 hours or on manual refresh) to display recent blog articles. If you fork this repository and host your own website, update the feed endpoint and allowed origin in:

- `apps/desktop/src-tauri/src/blog.rs`
- `apps/android/app/src/main/java/com/vaultlan/app/blog/BlogRepository.kt`
- `apps/android/app/src/main/java/com/vaultlan/app/blog/BlogFeed.kt`
- `apps/web/src/config/site.ts`

## Getting Started

### Prerequisites

- **Desktop:** Node.js, Rust toolchain, and Windows Tauri v2 build dependencies
- **Android:** Android Studio / Android SDK (JDK 17+)
- **Web:** Node.js and a Cloudflare account (only needed for remote deployment)

### Desktop (`apps/desktop`)

```bash
cd apps/desktop
npm install
npm run dev       # Frontend dev server
npm run build     # Type-check and build frontend
```

Rust backend verification (from `apps/desktop/src-tauri`):

```bash
cargo check
cargo clippy -- -D warnings
```

### Android (`apps/android`)

Create `apps/android/local.properties` with your local `sdk.dir` (or open `apps/android` in Android Studio, which generates it automatically), then run:

```bash
cd apps/android
./gradlew assembleDebug
```

Public user docs are automatically copied from `docs/USER_DOCS.json` into Android assets by the `syncUserDocs` Gradle task during build.

### Web (`apps/web`)

Copy the example configuration files before running locally:

```bash
cd apps/web
npm install
cp .env.example .env.local
cp .dev.vars.example .dev.vars
cp wrangler.example.jsonc wrangler.jsonc
```

Edit `apps/web/wrangler.jsonc` with your own Cloudflare D1 `database_id`, R2 bucket, and `NEXT_PUBLIC_MEDIA_BASE_URL` (keep `/api/media` for local development). Production secrets such as `ADMIN_EMAIL`, `CF_ACCESS_TEAM_DOMAIN`, and `CF_ACCESS_AUD` should be configured in your Cloudflare dashboard or via Wrangler secrets rather than committed to Git.

> `apps/web/wrangler.jsonc`, `.env*`, and `.dev.vars*` are gitignored so your Cloudflare IDs and credentials never enter version control.

Common scripts:

```bash
npm run dev        # Local Next.js dev server (127.0.0.1)
npm run typecheck  # Sync docs, generate Next types, and run tsc --noEmit
npm run build      # Production build
npm run preview    # Build and preview via @opennextjs/cloudflare
```

Local database setup:

```bash
npm run db:migrate:local
```

## Security

Please report security vulnerabilities privately following the instructions in [SECURITY.md](SECURITY.md). Do not open public issues for security bugs.

## License

This project is licensed under the [MIT License](LICENSE).

Third-party font, icon, and library notices are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
