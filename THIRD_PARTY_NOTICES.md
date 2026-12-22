# Third-Party Notices

VaultLAN uses open-source fonts, icons, and libraries. Full license texts for bundled Android font and icon assets are included in `apps/android/app/src/main/assets/licenses/`.

## Bundled Fonts

Used offline in both `apps/desktop` (via `@fontsource/*`) and `apps/android` (`apps/android/app/src/main/res/font/`).

- **JetBrains Mono** — Copyright 2020 The JetBrains Mono Project Authors (`https://github.com/JetBrains/JetBrainsMono`)
  - License: SIL Open Font License, Version 1.1 (`apps/android/app/src/main/assets/licenses/jetbrains-mono.txt`)
- **Plus Jakarta Sans** — Copyright 2020 The Plus Jakarta Sans Project Authors (`https://github.com/tokotype/PlusJakartaSans`)
  - License: SIL Open Font License, Version 1.1 (`apps/android/app/src/main/assets/licenses/plus-jakarta-sans.txt`)
- **Space Grotesk** — Copyright 2020 The Space Grotesk Project Authors (`https://github.com/floriankarsten/space-grotesk`)
  - License: SIL Open Font License, Version 1.1 (`apps/android/app/src/main/assets/licenses/space-grotesk.txt`)

## Icons

- **Lucide Icons** — Copyright (c) 2026 Lucide Icons and Contributors
  - License: ISC License (`apps/android/app/src/main/assets/licenses/lucide.txt`)
  - Derived Feather icons included in Lucide are Copyright (c) 2013-present Cole Bemis under the MIT License (full notice in `apps/android/app/src/main/assets/licenses/lucide.txt`).

## Major Application Dependencies

Exact dependency versions are tracked in each application's manifest and lockfile.

### Desktop (`apps/desktop`)
- **Rust (`apps/desktop/src-tauri/Cargo.toml`):** Tauri v2, Tokio, Hyper, `hyper-tungstenite`, `tokio-tungstenite`, Rustls (`ring`), `tokio-rustls`, `rcgen`, `x509-parser`, `mdns-sd`, `hkdf`, `sha2`, `subtle`, `getrandom`, `keyring`, `reqwest`, `serde`, `serde_json`, `arboard`, `image`, `sysinfo`, `thiserror`, `windows`, `windows-sys`.
- **Frontend (`apps/desktop/package.json`):** React, `@tauri-apps/api`, `lucide-react`, `i18next`, `react-i18next`, `gsap`, `@gsap/react`, `motion`, `qrcode.react`, Tailwind CSS, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans`, `@fontsource/space-grotesk`.

### Android (`apps/android`)
- **Gradle (`apps/android/gradle/libs.versions.toml`):** AndroidX Compose, Material 3, Activity, AppCompat, Fragment, Lifecycle, Biometric, CameraX, OkHttp, Conscrypt, ZXing (`core`).

### Web (`apps/web`)
- **Node (`apps/web/package.json`):** Next.js, React, `next-intl`, `@opennextjs/cloudflare`, TipTap, `jose`, `sanitize-html`, `htmlparser2`, `dom-serializer`, `lowlight`, `zod`, `lucide-react`, `gsap`, `@gsap/react`, `lenis`, `motion`, `qrcode.react`, Tailwind CSS.
