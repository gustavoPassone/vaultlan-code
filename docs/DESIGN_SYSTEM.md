# VaultLAN — Unified Design System (`DESIGN_SYSTEM.md`)

## 1. Brand Personality
- **Tone:** Quiet confidence, precision engineering, local privacy, immediate clarity.
- **Visual Archetype:** Refined utilitarianism (Conservative-Modern). A user opens any screen and understands its purpose in under 2 seconds.
- **Anti-Patterns (Forbidden):** Zero emojis, zero glowing neon cards, zero rainbow/purple AI gradients, zero decorative floating blobs, zero crowded dashboards.

---

## 2. Color Palette (Semantic Tokens)
VaultLAN uses an architectural neutral slate palette paired with a single high-precision **Vault Emerald** accent to signify encrypted local trust.

### Dark Mode (Default for Desktop & Android; Toggleable on Web)
- `--bg-canvas`: `#0B0D10` (Deep obsidian slate — never pure `#000000`)
- `--bg-surface`: `#12151B` (Elevated cards, sidebar)
- `--bg-surface-hover`: `#181C24`
- `--bg-surface-active`: `#1E232E`
- `--border-subtle`: `rgba(255, 255, 255, 0.08)` (Translucent hairline border, never harsh solid gray)
- `--border-strong`: `rgba(255, 255, 255, 0.14)`
- `--text-primary`: `#F3F5F8`
- `--text-secondary`: `#9AA4B2`
- `--text-muted`: `#646E7D`

### Light Mode (Default Editorial Experience for Web Blog & Docs; Optional on Apps)
- `--bg-canvas`: `#F9FAFB` (Warm architectural off-white — avoids sterile `#FFFFFF` glare)
- `--bg-surface`: `#FFFFFF`
- `--bg-surface-hover`: `#F3F4F6`
- `--border-subtle`: `rgba(15, 23, 42, 0.08)`
- `--border-strong`: `rgba(15, 23, 42, 0.15)`
- `--text-primary`: `#0F172A`
- `--text-secondary`: `#475569`
- `--text-muted`: `#64748B`

### Brand & Status Accents
- `--accent-primary`: `#10B981` (Vault Emerald — connected state, primary CTAs, encrypted badge)
- `--accent-primary-hover`: `#059669`
- `--accent-subtle`: `rgba(16, 185, 129, 0.12)`
- `--status-warning`: `#D97706` (Unrecognized Wi-Fi network, low battery, expiring 2FA)
- `--status-danger`: `#DC2626` (Disconnected error, revoke device, destructive action)
- `--status-info`: `#2563EB` (Neutral informational callouts)

---

## 3. Typography
- **UI & Headings:** `Plus Jakarta Sans` (headings with tight tracking `-0.025em`) + `Inter` (body/UI controls for maximum legibility at 13px–16px). On Windows/Android native fallbacks: system sans if offline until bundled font loads.
- **Technical Data (IPs, 2FA Codes, PINs, Shortcuts, Code Blocks):** `JetBrains Mono` with `font-variant-numeric: tabular-nums`.
- **Editorial Blog Body (`apps/web`):** `17px` / `1.7` line-height, max width `68ch` for effortless reading.

---

## 4. Layout, Geometry & Elevation
- **Radius Scale:**
  - Buttons / Inputs / Badges: `8px`
  - Cards / Popovers / Toasts: `12px`
  - Modals / Main Containers: `16px`
  - Avoid overly bubbly `9999px` pill overload except for compact status tags and toggles.
- **Borders & Shadows:** Prefer 1px translucent borders (`--border-subtle`) + crisp subtle multi-layer shadows over heavy drop shadows.
- **Iconography:** Strictly vector SVG icons (`16px` inline, `18px–20px` navigation, `stroke-width: 1.75`). Zero emojis.

---

## 5. Motion & Micro-Interaction Tokens
Following Emil Kowalski's design engineering standards:
- **Snappy Tactile Press:** Interactive buttons scale down to `0.97` on active press (`100ms ease-out`).
- **Standard Enter Curve:** `cubic-bezier(0.22, 1, 0.36, 1)` (`180ms–220ms`).
- **Fast Exit Curve:** `cubic-bezier(0.4, 0, 1, 1)` (`120ms–150ms`).
- **List / Tab Switching:** Smooth sliding indicator (`layoutId` / spring) with no bounce overshoot (`stiffness: 420, damping: 34`).
- **2FA Copy Micro-Interaction:** Clicking "Copy Code" morphs the Copy icon into a Checkmark icon (`scale(0.85 -> 1)`) with emerald tint for `1800ms`.
- **Android Haptics:** Pair state confirmations (pairing confirmed, 2FA copied, remote lock triggered, slide advanced) with subtle native `HapticFeedbackConstants.CONFIRM` / `KEYBOARD_TAP`.