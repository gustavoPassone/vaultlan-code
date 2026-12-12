# VaultLAN — Unified Design System (`DESIGN_SYSTEM.md`)

> Single source of truth for brand identity, color tokens, elevation, typography, component boundaries, and motion across **Desktop** (`apps/desktop`), **Android** (`apps/android`), and **Web** (`apps/web`).

---

## 1. Brand Identity — Vault Signal Orange (90 / 8 / 2 Rule)

- **Reference Bar:** Established, precision-engineered enterprise software (Linear, 1Password, Stripe, Raycast).
- **Visual Archetype:** Refined Utilitarianism — quiet authority, high legibility, immediate state comprehension (< 2 seconds per screen), zero visual gimmicks.
- **Color Budget — The 90 / 8 / 2 Rule:**
  - **90% Neutrals & Typography:** Warm graphite dark canvas (apps) or warm architectural off-white canvas (web), paired with disciplined high-contrast typography and generous negative space.
  - **8% Layered Surfaces & Edge Definition:** Distinct elevation tiers separated by translucent `1px` hairline borders, subtle top-edge specular highlights (`top-edge specular`) in Dark Mode, and refined neutral multi-layer shadows (`beautiful-shadows`) in Light Mode.
  - **2% Vault Signal Orange Accent:** High-precision orange reserved strictly for primary CTAs, active navigation/selection states, focus rings, and key brand interactions.
- **Surface Modes (`impeccable` alignment):**
  - **Operate (`apps/desktop`, `apps/android`, `apps/web/studio`):** Scanability, tactile speed, spatial stability, and functional restraint come first.
  - **Read (`apps/web/docs`, `apps/web/blog`, in-app Docs):** Editorial typography, generous measure, effortless comprehension.
  - **Persuade (`apps/web` marketing landing pages):** Editorial storytelling, high-contrast focal points, and intentional GSAP + Lenis scroll choreography.
- **Hard Anti-Slop & Anti-"Card Soup" Bans (Forbidden Everywhere):**
  - Strictly **ZERO Unicode emojis** in UI components, buttons, notifications, headings, empty states, or documentation.
  - **ZERO "Card-in-Card" Nesting:** Never nest bordered boxes inside bordered boxes. Use at most **one** surface tier per logical group, relying on generous spacing, crisp typography, and subtle `1px` horizontal/vertical hairlines (`rgba(255, 255, 255, 0.07)` Dark / `rgba(15, 23, 42, 0.07)` Light) instead of boxing every item.
  - Zero glowing neon cards, purple/blue/rainbow AI gradients, floating ambient orbs/blobs, glassmorphism soup, or generic default template chrome.

---

## 2. Color Palette & Semantic Tokens

### 2.1 Dark Mode — Primary for Apps (`apps/desktop` & `apps/android` default; toggleable on Web)

| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#0E0F12` | Deep warm graphite app background (never pure `#000000`) |
| `--bg-surface` | `#15171C` | Primary cards, sidebar, title bar, docked panels |
| `--bg-elevated` | `#1C1F26` | Hover surfaces, popovers, dropdowns, floating toasts |
| `--bg-surface-active` | `#232732` | Active list rows, selected segments, pressed secondary controls |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | Default `1px` translucent surface and divider border |
| `--border-strong` | `rgba(255, 255, 255, 0.14)` | Interactive hover borders and emphasized separators |
| `--surface-top-highlight` | `rgba(255, 255, 255, 0.05)` | Top-edge specular highlight (`inset 0 1px 0 0`) on cards, panels, and modals |
| `--text-primary` | `#F4F4F6` | Headings, primary values, active labels |
| `--text-secondary` | `#9CA3AF` | Descriptions, metadata, secondary labels |
| `--text-muted` | `#6B7280` | Captions, placeholders, timestamps, disabled labels |
| `--accent-primary` | `#F97316` | **Vault Signal Orange** — primary CTA fills, active indicators, key toggles |
| `--accent-primary-hover` | `#FB923C` | Primary CTA hover state |
| `--accent-subtle` | `rgba(249, 115, 22, 0.14)` | Active tab/nav pills, selected row tint, subtle focus halos |
| `--accent-border` | `rgba(249, 115, 22, 0.32)` | Active control borders, focused input outline, dropzone active stroke |
| `--accent-foreground` | `#0E0F12` | High-contrast label/icon color on `#F97316` solid buttons (~6.8:1 contrast) |

### 2.2 Light Mode — Primary for Web (`apps/web` default; optional theme in Desktop & Android)

| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#FAFAF9` | Warm architectural stone canvas (avoids harsh `#FFFFFF` glare) |
| `--bg-surface` | `#FFFFFF` | Cards, panels, modals, editorial containers |
| `--bg-elevated` | `#F4F4F5` | Hover states, subtle inset wells, active tabs, secondary controls |
| `--bg-surface-active` | `#E4E4E7` | Pressed secondary surfaces and selected neutral chips |
| `--border-hairline` | `rgba(15, 23, 42, 0.08)` | Default `1px` crisp translucent border |
| `--border-strong` | `rgba(15, 23, 42, 0.15)` | Interactive hover borders and emphasized dividers |
| `--text-primary` | `#111317` | Headings, primary copy, active controls |
| `--text-secondary` | `#4B5563` | Supporting copy, descriptions, sub-labels |
| `--text-muted` | `#6B7280` | Captions, placeholders, disabled text |
| `--accent-primary` | `#EA580C` | **Vault Signal Orange (Light)** — primary CTAs, active markers, links |
| `--accent-primary-hover` | `#C2410C` | Primary CTA hover state |
| `--accent-subtle` | `rgba(234, 88, 12, 0.10)` | Active nav pill fill, selected state tint, subtle badges |
| `--accent-border` | `rgba(234, 88, 12, 0.28)` | Active borders and focused input rings |
| `--accent-foreground` | `#FFFFFF` | Semi-bold (`600`) label/icon on solid `#EA580C` / `#C2410C` buttons |

### 2.3 Semantic Status Colors (Strictly Punctual Usage)

> **Rule:** Semantic colors communicate live system state ONLY. Never use green, amber, or red as full-surface themes or default CTA buttons.

| Token | Value | Strict Permitted Usage |
|---|---|---|
| `--status-connected` | `#10B981` | **Encrypted mTLS tunnel active** — discrete LED dot (`6px–8px`) and compact verified/connected badge ONLY |
| `--status-warning` | `#F59E0B` | Unrecognized Wi-Fi network signature, missing permission alert, low battery, expiring pairing session |
| `--status-error` | `#EF4444` | Disconnected fault, SHA-256 integrity failure, device revocation, destructive confirmation action |

---

## 3. Surface Elevation, Geometry & Shadows

### 3.1 Dark Mode Depth Recipe (Specular Layering)
Dark surfaces rely on tonal separation + hairline borders + subtle top-edge light catch instead of heavy murky shadows:
- **Card / Panel:** `background: var(--bg-surface); border: 1px solid var(--border-hairline); box-shadow: inset 0 1px 0 0 var(--surface-top-highlight);`
- **Elevated Popover / Modal:** `background: var(--bg-elevated); border: 1px solid var(--border-strong); box-shadow: inset 0 1px 0 0 rgba(255, 255, 255, 0.06), 0 16px 40px -12px rgba(0, 0, 0, 0.55);`
- **Android Jetpack Compose Parity:** Apply `1.dp` border (`Color.White.copy(alpha = 0.08f)`) with a subtle `1.dp` top-edge specular brush (`Color.White.copy(alpha = 0.05f)` fading vertically) drawn via `drawWithContent` on cards and dialogs.

### 3.2 Light Mode Depth Recipe (`beautiful-shadows`)
Light surfaces pair clean fills (`#FFFFFF`) and hairline borders with exact layered neutral shadows — never default blunt Tailwind shadows and never colored glows:

- **Beautiful sm** (compact cards, inputs, controls, pills, quieter surfaces):
  ```txt
  shadow-[0px_2px_3px_-1px_rgba(0,0,0,0.1),0px_1px_0px_0px_rgba(25,28,33,0.02),0px_0px_0px_1px_rgba(25,28,33,0.08)]
  ```
- **Beautiful md** (cards, panels, popovers, default elevated containers):
  ```txt
  shadow-[0px_0px_0px_1px_rgba(0,0,0,0.06),0px_1px_1px_-0.5px_rgba(0,0,0,0.06),0px_3px_3px_-1.5px_rgba(0,0,0,0.06),_0px_6px_6px_-3px_rgba(0,0,0,0.06),0px_12px_12px_-6px_rgba(0,0,0,0.06),0px_24px_24px_-12px_rgba(0,0,0,0.06)]
  ```
- **Beautiful lg** (hero product showcases, feature callouts, modals, highest lift — never on dense lists or small controls):
  ```txt
  shadow-[0_2.8px_2.2px_rgba(0,_0,_0,_0.034),_0_6.7px_5.3px_rgba(0,_0,_0,_0.048),_0_12.5px_10px_rgba(0,_0,_0,_0.06),_0_22.3px_17.9px_rgba(0,_0,_0,_0.072),_0_41.8px_33.4px_rgba(0,_0,_0,_0.086),_0_100px_80px_rgba(0,_0,_0,_0.12)]
  ```

### 3.3 Radius & Iconography Scale
- **Border Radius:**
  - Buttons, inputs, selects, inline badges: `8px`
  - Cards, popovers, dropdowns, toasts, dropzones: `12px`
  - Modals, dialogs, primary shell frames: `16px`
  - Full pill (`9999px`): strictly reserved for compact status badges, LED indicators, and toggle switch tracks.
- **Iconography:**
  - Strictly crisp vector stroke SVGs: `lucide-react` on Desktop & Web; `Material Symbols Rounded` / `Lucide Compose` on Android.
  - Consistent stroke weight: `1.5px` or `1.75px` (`16px` inline/button icons, `18px–20px` navigation icons).
  - Strictly zero Unicode emojis anywhere.

---

## 4. Typography

VaultLAN uses a deliberate three-voice type system embedded 100% offline across Desktop, Android, and Web (never relying on external CDNs inside native apps):

- **Headings (`H1`, `H2`, `H3`) & `VaultLAN` Wordmark:** `Space Grotesk` — weights `600` (SemiBold) and `700` (Bold), tight tracking `-0.03em`.
- **Body, Navigation, Labels & Buttons:** `Plus Jakarta Sans` — weights `400` (Regular), `500` (Medium), and `600` (SemiBold), optimized legibility at `13px–16px`, clean optical line-height (`1.45–1.55`).
- **Technical & Cryptographic Data:** `JetBrains Mono` — weights `400` and `500` with `font-variant-numeric: tabular-nums` (`fontFeatureSettings = "tnum"` on Android). Mandatory for latency (`78 ms`), IP addresses, port numbers, 6-digit manual PINs, SAS verification codes (`DDD-DDD`), SHA-256 fingerprints, file sizes, transfer rates, and keyboard shortcuts.
- **Editorial Reading (`apps/web` Blog & Docs):** `Plus Jakarta Sans` `17px` body, `1.7` line-height, `68ch` max measure for effortless long-form reading.
- **Offline Bundling:** Desktop bundles `@fontsource/space-grotesk`, `@fontsource/plus-jakarta-sans`, and `@fontsource/jetbrains-mono`; Android bundles official static `.ttf` weights in `app/src/main/res/font/`.

---

## 4.1 Native Familiar Pattern Language (Anti-"Card Soup" Mandate)

Guided by Apple Human Interface Guidelines (`apple-design`) and Material Design 3 (`mobile-android-design`), every screen adopts the native pattern users already recognize instead of repeating identical grids of bordered boxes:

| Surface / Purpose | Mandatory Familiar Pattern | Forbidden Anti-Pattern |
|---|---|---|
| **Settings & Controls** | **Inset Grouped List:** Quiet section heading above a single continuous surface with thin `1px` horizontal dividers (`rgba(255,255,255,0.07)`) between rows (macOS / iOS / Android Settings). | Wrapping every single toggle or control row in its own separate bordered card. |
| **Device Metrics** | **Clean Telemetry Strip:** Unified top surface pairing device identity + session actions above a single metric row separated by subtle `1px` vertical dividers (`75%`, `31.2 GB`, `78 ms`). | Three separate nested sub-cards with thick borders inside an outer card. |
| **Pairing** | **Split Assistant (Disconnected):** Crisp QR code + timer left, clean copyable `IP` / `Port` / `PIN` list right separated by hairlines. **Device Header + Grouped List (Connected):** Unified session header + inset grouped authorized-device rows. | Stacked box-in-box fields or empty blank states. |
| **Transfers & Dropzone** | **Direct Surface Dropzone:** The drop target IS the primary surface itself, with transfer rows separated by thin `1px` hairlines below. | A dashed box trapped inside an outer bordered card. |
| **Blog, Docs & Notifications** | **Editorial List / Clean Accordion:** Continuous readable list with `1px` horizontal dividers and clear typographic rhythm. | Boxing every single article link or offline status line into nested cards. |
| **Android Quick Actions & Media** | **Quick Settings Tiles & Native Media Widget:** 48dp+ tactile tiles with prominent icon + 1-line label; clean media player with track/artist contrast, centered transport bar, and slim Signal Orange `VaultVolumeSlider`. | Uniform tall outlined buttons or raw Material green sliders. |
| **Desktop Window Chrome** | **Seamless Unified Shell:** Frameless `TitleBar` and `Sidebar` share one seamless surface (`--bg-chrome`, zero divider lines between them or the recessed `12px`-rounded canvas); sidebar connection status sits subtly in the footer behind a single top `1px` hairline. | Heavy boxed sidebar footers or double borders between title bar, nav, and workspace. |

---

## 5. Mandatory Brand Component Library & OS Boundaries

### 5.1 Brand Component Mandate
Every visible interface element across Desktop, Android, and Web MUST be built from reusable **VaultLAN Brand Components**. Raw unstyled browser inputs, native HTML range sliders, default `window.confirm` dialogs, unstyled Material 3 stock chrome, or default OS window titlebars on Desktop are forbidden.

| Component | Brand Requirements |
|---|---|
| **`VaultButton`** | Variants: `primary` (Signal Orange), `secondary` (layered surface + hairline + specular), `ghost`, `destructive` (punctual `#EF4444` text/border or explicit confirmation fill). Tactile `scale(0.97)` on active press; supports Copy -> Check icon morph and inline spinner. |
| **`VaultCard`** | Layered surface (`--bg-surface`), `12px` radius, `1px` hairline border, Dark Mode top-edge specular highlight / Light Mode `Beautiful md` shadow. Optional interactive hover step (`--bg-elevated`). |
| **`VaultInput` / `VaultPinInput` / `VaultSelect`** | Custom surface field (`8px` radius), hairline border, Signal Orange focus border (`--accent-border`) + subtle focus halo (`--accent-subtle`). Monospace `tabular-nums` for IP/Port/PIN. Invalid state triggers micro-shake + clear error message. |
| **`VaultSwitch`** | Brand-crafted pill track (`--bg-surface-active` off, `--accent-primary` on) with smooth spring/eased thumb translation and crisp inner border. |
| **`VaultSlider`** | Custom track, Signal Orange active fill, precision circular/pill thumb with hover/drag elevation — mandatory for Media Volume and sensitivity settings (never native `<input type="range">`). |
| **`VaultTitleBar` (Desktop) & Navigation Chrome** | **Desktop (`apps/desktop`) MUST use a custom frameless window title bar** (`decorations: false` in Tauri, `data-tauri-drag-region`) displaying the VaultLAN mark, compact connection status pill, and custom minimize / maximize / close buttons. Unified sidebar (`Desktop`/`Studio`) and bottom bar / top bar (`Android`) share identical active indicators (`--accent-subtle` + orange edge bar/icon). |
| **`BreadcrumbPath`** | Structured hierarchical path component displaying the exact step-by-step activation or navigation path (e.g., `Settings > Permissions > Notification Access` or Android guidance paths like `System Settings > Apps > VaultLAN > Battery > Unrestricted`) with crisp chevron SVG separators and monospace/medium emphasis on the target toggle. |
| **`VaultConfirmModal` / `VaultDialog`** | Centered (`transform-origin: center`), `16px` radius, backdrop dim + subtle blur, entry from `scale(0.96)` + `opacity: 0`. Mandatory for two-sided SAS `DDD-DDD` verification, device revocation, clearing history, and untrusted network confirmations. |
| **`VaultToaster` (Toast Stack)** | Custom brand toast stack supporting **Success**, **Warning**, and **Error** variants with layered elevated surfaces, hairline borders, punctual left/icon semantic indicator, swipe/click dismissal, hover pause, and interruptible stacking transitions. |
| **Domain Primitives** | `TunnelStatusBadge` (`#10B981` discrete LED + latency), `SasCodeCells` (`DDD-DDD` segmented monospace cells), `VaultDropzone` (dashed hairline -> Signal Orange active drag state with GSAP drop feedback), `EmptyStatePanel` (purposeful icon + concise copy + single CTA). |

### 5.2 Strict OS Native Boundaries (Only Permitted System Surfaces)
Only surfaces mandated by OS security policy or deep platform integration remain native:

1. **System Permission Prompts:** OS-managed runtime permission dialogs and system settings handoffs (Camera for QR scanning, Notifications / Notification Listener access, Battery Optimization exemption).
2. **Biometric / Device Credential Verification:** Android native `BiometricPrompt` (mandatory for unfamiliar Wi-Fi network signature confirmation and sensitive local authentication).
3. **Native File Pickers:** System file and directory pickers (`tauri-plugin-dialog` on Windows; Android Storage Access Framework / `PickVisualMedia`).
4. **Persistent Background Service Notification:** Android native `ForegroundService` ongoing notification (`connectedDevice|dataSync`).
5. **Windows Native Quick-Action Toast:** Windows native system toast notification specifically for quick actions (e.g., quick-copy 2FA / reply action) when the Desktop app is minimized to tray or unfocused.

---

## 6. Design & Motion Skill Division of Labor (Zero Overlap)

Every UI and motion decision follows an exact division of responsibility across the project's installed skills:

| Skill Family | Installed Skills | Exact Scope & Platform Ownership |
|---|---|---|
| **Visual Architecture, Native Familiarity & Anti-Slop** | **`apple-design`** + **`mobile-android-design`** + **`MengTo/Skills`** (`no-ai-design-slop`, `design-first-ui-prompting`, `beautiful-shadows`) + **`impeccable`** (`layout`, `typeset`, `quieter`, `distill`, `onboard`, `harden`, `critique`, `polish`) | Visual architecture, anti-"card soup" Inset Grouped Lists, Telemetry Strips, Android Quick Settings Tiles, typographic hierarchy (`Space Grotesk` + `Plus Jakarta Sans` + `JetBrains Mono`), contrast verification, layered neutral shadows (`beautiful-shadows`), onboarding & empty states, copy clarity, and passive anti-AI-slop quality gating across **Desktop, Android, and Web**. |
| **Tactile Micro-Interactions** | **`emilkowalski/skills`** (`emil-design-eng`, `animate`, `choreograph`, `gestures`, `review-animations`, `animation-performance`, `remove-animations`, `ask-sonner`) | Tactile interaction polish across **Desktop & Web** (and interaction blueprint for Android): button press (`scale(0.97)`), Copy -> Check icon morph, input focus states, origin-aware popovers (`transform-origin: var(--transform-origin)`), centered modals (`scale(0.96)` -> `1`), interruptible CSS transitions, momentum swipe-to-dismiss, and strict animation removal on high-frequency actions. |
| **State & Timeline Choreography** | **`greensock/gsap-skills`** (`gsap-core`, `gsap-timeline`, `gsap-react`, `gsap-performance`) | **Desktop (`apps/desktop`, React 19):** Stateful UI transitions, mDNS LAN discovery radar/pulse rings, invalid PIN/IP validation horizontal shake, file dropzone magnetic/accept feedback, and toast timeline choreography (always via `useGSAP()` / `gsap.context()` and `gsap.matchMedia()`). **Web (`apps/web`):** Interactive product demos and multi-step UI animations. **Android (`apps/android`, Kotlin):** Replicate identical curves, timings, and choreographies natively via Jetpack Compose Animations (`Animatable`, `AnimatedContent`, `Transition`) + vector `Canvas` + Android haptics. |
| **Cinematic Editorial Scroll** | **`MengTo/Skills`** (`cinematic-gsap-lenis-motion-system`, `cinematic-scroll-storytelling`, `landing-page`) | **EXCLUSIVELY in `apps/web` (public marketing pages):** Smooth Lenis scrolling synced to GSAP ticker + `ScrollTrigger` editorial reveals, pinned product storytelling scenes, and conversion-focused landing choreography. **STRICTLY FORBIDDEN** inside utility apps (`apps/desktop`, `apps/android`, and `/studio` CMS). |

---

## 7. Motion Tokens, Physics & Accessibility

### 7.1 Core Timing & Easing Tokens

| Token / Usage | CSS / Compose Curve | GSAP Ease | Duration |
|---|---|---|---|
| **Tactile Button Press** (`:active`) | `cubic-bezier(0.23, 1, 0.32, 1)` | `power3.out` | `100ms–160ms` (`scale(0.97)`) |
| **Standard UI Enter** (`--ease-out`) | `cubic-bezier(0.23, 1, 0.32, 1)` | `power3.out` | `150ms–220ms` |
| **Standard UI Exit** (`--ease-exit`) | `cubic-bezier(0.4, 0, 1, 1)` | `power2.in` | `110ms–150ms` (faster than enter) |
| **On-Screen Morph / Tab Slide** (`--ease-in-out`) | `cubic-bezier(0.77, 0, 0.175, 1)` | `power3.inOut` | `180ms–240ms` |
| **Drawer / Sheet** (`--ease-drawer`) | `cubic-bezier(0.32, 0.72, 0, 1)` | `power3.out` | `260ms–360ms` |
| **Validation Error Shake** | Keyframed / GSAP `x: [0, -6, 6, -4, 4, 0]` | `power2.inOut` | `320ms` |
| **Discovery Pulse (LAN Scan)** | Continuous radial scale + opacity fade | `power2.out` | `1800ms` loop (paused when paired) |
| **Web Cinematic Reveals (`apps/web` only)** | Lenis `lerp: 0.08`, `scrub: 0.8–1.2` | `power4.out` | `750ms–1000ms` (`start: "top 82%"`) |

### 7.2 Signature Micro-Interactions
- **Copy -> Check Morph:** Triggering copy (SAS fingerprint, IP address, code snippet) morphs Copy icon -> Check icon (`scale(0.85 -> 1)`, optional `blur(2px -> 0)` bridge) with `#10B981` subtle tint for `1800ms`.
- **Entry Scale Floor:** Modals, dialogs, and popovers MUST enter from `scale(0.96)` + `opacity: 0` (never `scale(0)`). Popovers scale from their trigger (`transform-origin: var(--transform-origin)`); modals stay centered (`transform-origin: center`).
- **File Dropzone Feedback:** Drag-over transitions hairline border to `--accent-primary` with `--accent-subtle` fill and subtle GSAP icon lift; drop triggers a crisp confirmation pulse before transitioning into chunked transfer progress (`tabular-nums`).
- **Android Haptics:** Pair state confirmations (SAS pairing accepted, remote lock triggered, ring toggled, slide advanced, copy confirmed) with subtle native `HapticFeedbackConstants.CONFIRM` / `KEYBOARD_TAP`.

### 7.3 Hard Performance & Accessibility Rules
1. **Compositor-Only Animation:** Animate strictly `transform`, `opacity`, and short-lived `clip-path`. NEVER use `transition: all`, and NEVER animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).
2. **Zero Latency on Keyboard Actions:** Keyboard shortcuts, focus jumps, and arrow-key list navigation MUST be instant (`0ms`).
3. **Touch Hover Guard:** Gate hover-only visual lifts behind `@media (hover: hover) and (pointer: fine)` to eliminate sticky hover states on touch screens.
4. **Reduced Motion Parity:**
   - Web & Desktop: Respect `@media (prefers-reduced-motion: reduce)` and `gsap.matchMedia()`. Disable Lenis smooth-scroll, parallax, displacement, and shakes; retain gentle `150ms` opacity fades where needed for state comprehension.
   - Android: Respect system `ANIMATOR_DURATION_SCALE` and Compose reduced-motion settings.
5. **Clean Teardown:** Every GSAP setup in React (`apps/desktop` and `apps/web`) MUST run inside `useGSAP()` / `gsap.context()` (or `gsap.matchMedia()`) and revert cleanly on unmount or route change.
