# AGENTS.md — VaultLAN Engineering & Design Constitution

You are working on **VaultLAN** (`vaultlan.com`), a Zero-Cloud, military-grade local network (LAN) Phone-PC bridge, paired with a high-performance SEO website and blog on Cloudflare.

Read this file completely before writing or modifying any code. Every rule here is mandatory.

---

## 1. Monorepo Architecture
- `docs/PROTOCOL_SPEC.md`: Single source of truth for PC <-> Android communication. NEVER deviate from message types, field names, or security flows defined there. Update the spec first if a protocol change is required.
- `docs/DESIGN_SYSTEM.md`: Single source of truth for brand identity, typography, palette, spacing, and motion tokens across Desktop, Android, and Web.
- `apps/desktop`: Windows 10/11 desktop app built with **Tauri v2** (Rust backend + React 19 + TypeScript + Tailwind CSS v4 frontend).
- `apps/android`: Native Android app built with **Kotlin + Jetpack Compose (Material 3)** targeting minSdk 26, targetSdk 35.
- `apps/web`: Marketing landing page, public documentation, SEO blog, and `/studio` admin CMS built with **Next.js (App Router) + TypeScript + Tailwind CSS v4**, deployed via `@opennextjs/cloudflare` using **Cloudflare D1** (SQLite) and **Cloudflare R2** (media storage).

---

## 2. Hard Engineering Rules (Zero Bugs & Zero Cloud)
1. **Strict Zero-Cloud for App Core:** `apps/desktop` and `apps/android` MUST NEVER require user accounts, cloud relays, telemetry SDKs, or ad SDKs. The ONLY allowed external HTTP call from the apps is a single anonymous, read-only GET request once per 24h (or on user refresh) to `https://vaultlan.com/api/feed.json` to display recent blog articles.
2. **Rust Safety (`apps/desktop/src-tauri`):**
   - Zero `.unwrap()` or `.expect()` in production runtime paths. Propagate typed errors cleanly using `thiserror` / `anyhow` mapped to structured frontend error codes.
   - All network I/O, crypto, and file streaming must be non-blocking (`tokio`).
   - Enforce single-instance (`tauri-plugin-single-instance`).
3. **Android Reliability (`apps/android`):**
   - Use Clean Architecture + MVVM (`ViewModel` + `StateFlow`).
   - All persistent LAN connectivity MUST run inside a `ForegroundService` with proper Android 14/15 `foregroundServiceType="connectedDevice|dataSync"` declarations.
   - Never crash when permissions are revoked at runtime; degrade gracefully and prompt the user via the Onboarding/Settings checklist.
4. **Web & Cloudflare (`apps/web`):**
   - Strictly compatible with Cloudflare Workers runtime (`@opennextjs/cloudflare`). Avoid Node-only native C++ binaries in runtime routes.
   - All `/studio` admin Server Actions and API routes MUST verify the Cloudflare Access JWT header (`Cf-Access-Jwt-Assertion`) or local dev bypass strictly gated by `NODE_ENV === 'development'`. Never rely on URL obscurity alone.
   - Use parameterized SQL queries exclusively with Cloudflare D1 (zero SQL string interpolation).
5. **Internationalization (i18n) from Day 1:**
   - **ZERO hardcoded user-facing strings** in components, ViewModels, or Rust notification builders.
   - `apps/desktop`: `i18next` + `react-i18next` (`en.json`, `pt-BR.json`, `es.json`).
   - `apps/android`: standard Android `res/values/strings.xml`, `res/values-pt-rBR/strings.xml`, `res/values-es/strings.xml`.
   - `apps/web`: `next-intl` with localized routes (`/en`, `/pt`, `/es`) and proper `hreflang` + `canonical` SEO metadata.
6. **Public Documentation Security Rule:**
   - The in-app Documentation screen and `/docs` web pages are consumer-facing user guides ONLY. NEVER expose internal code architecture, programming languages, library names, TCP ports, JSON schemas, crypto primitives implementation details, or database/hosting internals in user-facing documentation.

---

## 3. Design & Craft Rules (Anti-AI-Slop Mandate)
VaultLAN must look and feel like an established, enterprise-grade software company (reference bar: Linear, 1Password, Stripe, Raycast).

1. **STRICTLY NO EMOJIS:** Never use Unicode emojis (`🔒`, `🚀`, `🔥`, `✅`, `📋`, etc.) anywhere in UI components, buttons, notifications, headings, or documentation. Use crisp, consistent stroke SVG icons (`lucide-react` on Desktop/Web; `Material Symbols Rounded / Lucide Compose` on Android) with consistent stroke width (`1.5px` or `1.75px`).
2. **Design Skill Division of Labor (No Overlap):**
   - Use **`impeccable`** (`layout`, `typeset`, `quieter`, `distill`, `onboard`, `harden`, `critique`, `polish`) for layout hierarchy, visual restraint, typography, empty states, onboarding, copy clarity, and eliminating generic AI visuals.
   - Use **`emilkowalski/skills`** (`emil-design-eng`, `animate`, `review-animations`) exclusively for micro-animations, tactile button press physics, popovers, dialogs, toast transitions, and motion review.
   - NEVER use decorative parallax, floating orbs, purple/blue neon gradients, glassmorphism soup, or gratuitous scroll-jacking.
3. **Micro-Interaction Standards:**
   - Enter/exit UI transitions: `150ms–220ms` using `ease-out` curves; exit faster than enter.
   - Scale transitions start at `scale(0.96)` + `opacity: 0` (never `scale(0)`).
   - Never use `transition: all`; specify explicit GPU-composited properties (`transform`, `opacity`).
   - Keyboard-driven actions (shortcuts, arrow navigation) must remain instant with zero sluggish animation.
   - Respect `prefers-reduced-motion` across Web, Desktop, and Android.

---

## 4. Verification Protocol Before Finishing Any Task
Before declaring any phase or task complete, you MUST run and verify:
- `apps/desktop`: `cargo check` (and `cargo clippy -- -D warnings` where feasible) + `npm run build` / `tsc --noEmit`.
- `apps/android`: `./gradlew assembleDebug` (or report clearly if SDK path needs Android Studio sync).
- `apps/web`: `npm run typecheck` + `npm run build`.
Never claim code works without verifying compilation/types.