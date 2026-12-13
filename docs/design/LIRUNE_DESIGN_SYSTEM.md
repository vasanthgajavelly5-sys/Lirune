# Lirune Reader — Unified Design System Specification

**Document Date:** 2026-12-13  
**Applies To:** Windows Desktop (`6.1.1`, Electron CSS tokens) and Android Mobile (`5.1.1`, React Native `theme/`)  
**Authoritative Token Sources:** `css/tokens.css`, `css/base.css`, `css/components.css`, `css/design-system.css`, `mobile/theme/Colors.ts`, `mobile/theme/Tokens.ts`, `mobile/theme/ThemeContext.tsx`

---

## 1. Visual Direction & Principles
Lirune Reader uses an **Operate / Read minimalism** direction inspired by calm archival typography and distraction-free book surfaces. Application chrome uses quiet slate/neutral surfaces paired with a single slate-teal/lilac accent so book typography and reader presets govern reading time without visual glare.

---

## 2. Color Tokens & App Themes (Light / Dark / System / OLED)

### Application Chrome Tokens
| Token Role | Desktop Dark / OLED (`css/tokens.css`) | Desktop Light (`css/tokens.css`) | Android Dark (`mobile/theme/Colors.ts`) | Android Light (`mobile/theme/Colors.ts`) |
|---|---|---|---|---|
| **Base Background** | `#11151B` (`--bg-base`) | `#F3F5F6` (`--bg-base`) | `#1A1A1D` (`background`) | `#F8F8F5` (`background`) |
| **Surface / Card** | `#171C24` / `#222A35` | `#FFFFFF` / `#FFFFFF` | `#202024` / `#232328` | `#FFFFFF` / `#FAFAF8` |
| **Elevated Surface** | `#1D232D` (`--bg-elevated`) | `#F8FAFB` (`--bg-elevated`) | `#2A2A2F` (`surfaceElevated`) | `#F0F0EB` (`surfaceElevated`) |
| **Primary Text** | `#E9E7F5` (`--text-primary`) | `#202A31` (`--text-primary`) | `#F0F0EB` (`text`) | `#1A1A18` (`text`) |
| **Secondary / Muted Text** | `#9A98B0` / `#68667A` | `#53616B` / `#6F7D86` | `#B8B8B0` / `#888880` | `#5A5A56` / `#888884` |
| **Default Brand Accent** | `#8DB7CC` (`--accent`) | `#426F86` (`--accent`) | `#EEECF8` (lilac glow) | `#4C4666` (`accent`) |
| **On-Accent Foreground** | `#11151B` (`--text-on-accent`) | `#FFFFFF` (`--text-on-accent`) | Dynamic luminance check (`ThemeContext.tsx:74-80` -> `#1A1A1D` or `#FFFFFF`) | `#FFFFFF` (or dynamic luminance) |
| **Borders (Subtle / Default)** | `rgba(255,255,255,0.055)` / `0.09` | `rgba(0,0,0,0.06)` / `0.10` | `#2E2E32` / `#3A3A3E` | `#E8E8E4` / `#E0E0DC` |
| **Semantic (Success / Warning / Error / Info)** | `#10B981` / `#F59E0B` / `#EF4444` / `#60A5FA` | `#059669` / `#D97706` / `#DC2626` / `#2563EB` | `#4ECDC4` / `#FFB86C` / `#FF6B6B` / `#E06C75` | `#00A898` / `#D48800` / `#D84040` / `#6D28D9` |

*Note: Custom user accents override `--accent` / `accent` while computing luminance-safe text contrast (`ThemeContext.tsx`) and keeping reader canvas presets isolated inside the Reader surface unless inside a reader view.*

### Reader Theme Presets (Dedicated Surface Isolation)
- Desktop & Mobile keep reader themes (`Neutral` `#FDFCF8`/`#1A1410`, `Sepia` `#F4ECDA`/`#342921`, `Paper` `#E9E0CF`/`#2D271F`, `Night` `#1B1D21`/`#E7E3D8`, `Pure Black` `#000000`/`#FFFFFF`, plus dark presets `Nord`, `Gruvbox`, `Solarized`, `Rose Pine`, `Dracula`, `Mocha`) independent of application chrome.

---

## 3. Typography Scale & Font Weights

- **Desktop UI Font (`--font-ui`):** `"Segoe UI", system-ui, -apple-system, sans-serif` (effective override at `css/tokens.css:452`).
- **Desktop Reading Fonts:** Cormorant Garamond, Lora, Playfair Display, Merriweather, Georgia, Inter, JetBrains Mono.
- **Mobile Typography Scale (`mobile/theme/Tokens.ts`):**
  - **Display:** `57px` / `45px` / `36px` (`700`)
  - **Headlines:** `32px` / `28px` / `24px` (`700`)
  - **Titles:** `22px` (`700`), `18px` (`700`), `14px` (`700`)
  - **Body:** `16px` (`400`, LH `24`), `14px` (`400`, LH `20`), `12px` (`400`, LH `16`)
  - **Labels:** `14px` / `12px` / `10px` (`600`)
  - **Reading Serif:** `19px` (LH `31`), `17px` (LH `28`), `14px` (LH `20`)

---

## 4. Spacing, Layout Grid & Component Metrics

- **4px Base Grid:**
  - Desktop CSS: `--sp-1: 4px`, `--sp-2: 8px`, `--sp-3: 12px`, `--sp-4: 16px`, `--sp-5: 20px`, `--sp-6: 24px`, `--sp-8: 32px`, `--sp-10: 40px`, `--sp-12: 48px`, `--sp-16: 64px`.
  - Mobile RN (`Spacing`): `xs: 4`, `sm: 8`, `md: 16`, `lg: 24`, `xl: 32`, `xxl: 48`.
- **Responsive Breakpoints:**
  - Desktop narrow threshold `<= 720px` / `<= 600px` / `<= 900px` (`css/design-system.css:163-171`).
  - Mobile phone vs tablet hysteresis: `WIDE_SCREEN_ON_DP = 680`, `WIDE_SCREEN_OFF_DP = 640` (`LiruneSideNav.tsx:135-136`) switching between 4-tab `LiruneBottomTabBar` + drawer and persistent `84dp` `LiruneSideRail`.
- **Standard Margins & Chrome Metrics (Desktop):**
  - Top bar `--topbar-h: 60px`; reading progress bar `3px`; TOC / Settings drawer width `355px` (expanded Settings `min(720px, 94vw)`).
  - Page horizontal padding scales smoothly via `clamp(var(--sp-5), 4vw, var(--sp-10))`.
- **Component Heights & Touch Targets:**
  - Desktop default `.btn` `36px` (`.btn-sm` `30px`); `.home-primary-action` `42px`; `--touch-target-min: 44px` enforced automatically on `@media (any-pointer: coarse)`; Settings rows `min-height: 46px`.
  - Mobile target minimum: `44–48dp` interactive hit area (`hitSlop` or container `minWidth`/`minHeight: 44` — see Phase 6/9 audit fixes).

---

## 5. Radii, Elevation & Borders

- **Border Radii:**
  - Effective Desktop tokens (`css/tokens.css:453-457`): `--r-sm: 4px`, `--r-md: 8px`, `--r-lg: 12px`, `--r-xl: 16px`, `--r-2xl: 20px`, `--r-full: 9999px`.
  - Mobile `BorderRadius`: `sm: 4`, `md: 8`, `lg: 12`, `xl: 16`, `xxl: 24`, `full: 9999`.
- **Elevation & Borders:**
  - Desktop prefers crisp single `1px solid var(--border-subtle)` boundaries (`css/design-system.css:9-15,92-97`) with optional `data-glass-effect="on"` blur (`16px`) and subtle `--shadow-sm` / `--shadow-lg` on floating panels and modals.
  - Mobile `Shadows`: `none`, `sm` (elevation 2), `md` (elevation 6), `lg` (elevation 12), `xl` (elevation 20).

---

## 6. Component Standards (Desktop & Mobile)

- **Buttons & Icon Buttons:** Primary action uses solid `--accent` / `accent` fill with luminance-safe text; Secondary uses explicit outlined `--border-default` / `colors.border`; Ghost uses transparent background with subtle hover/press feedback; Icon buttons maintain accessible `aria-label` / `accessibilityLabel` and `>= 36px` desktop / `>= 44dp` touch targets.
- **Toggles, Checkboxes & Dropdowns:** Single accessible focus indicator (`:focus-visible`, zero outer-box double-rings on inputs); switches carry `role="switch"` + `aria-checked`; dropdowns wrap gracefully on narrow viewports.
- **Navigation:**
  - **Desktop:** Top header (`#lib-nav`) on Library; smart autohide/visible toolbar (`#reader-toolbar`) inside Reader; left-aligned greeting above balanced search/filter row (hidden cleanly on empty Library).
  - **Mobile:** `LiruneBottomTabBar` (`Library`, `Folders`, `Collections`, `Settings`) on phones `< 640dp`; slide-out `LiruneSlideDrawer` (hamburger) for `Files`, `Annotations`, `Vocabulary`, `Statistics`, `About`; persistent `84dp` `LiruneSideRail` on `>= 680dp` tablets.
- **Cards, Dialogs, Sheets & Queues:**
  - Book cards respect aspect-ratio covers, progress bar / format badge preferences (`AppPrefs`), and hairline contrast.
  - Import Queue distinguishes `Queued`, `Importing`, `✓ Successfully Imported`, `Cancelled`, `✗ Failed` with two-step cancel choices (`Stop & load only imported`, `Cancel entirely`) and `All` / `Successfully Imported` filter pills.
  - Modals/Sheets wrap footer actions (`flex-wrap: wrap`) cleanly down to `800×600` (Desktop) and narrow screens (Android) without clipping or horizontal overflow.
- **Empty, Loading & Error States:**
  - **Empty Library:** No empty-state search bar; shows calm welcome card (`Add files` / `Import Book` + `Open without importing` / `Try Welcome to Lirune`).
  - **Reader Loading:** Preserves toolbar & background, shows small centered spinner + **`Opening book...`** (zero modal, zero percentage, zero rotating ring around book art, zero duplicate filename).
  - **Error States:** Clear problem + recovery action (`CorruptBookError`, unsupported format notice), never raw stack traces or silent stalls.

---

## 7. Accessibility & Motion Rules

- **Contrast Target:** WCAG 2.2 AA (`>= 4.5:1` body text/labels, `>= 3:1` UI components & large headings); High-Contrast option reinforces borders and secondary text contrast on Mobile (`ThemeContext.tsx:82-89`) and forced-colors mode on Desktop (`css/base.css:45-50`).
- **Keyboard & Focus:** `:focus-visible` ring (`2px` `--accent`) on all focusable Desktop controls (`css/base.css:40-43`); wrapper focus (`:focus-within`) on compound search inputs (`css/design-system.css:211-214`).
- **Motion:** Desktop calm transitions (`70ms–320ms`, `cubic-bezier(0.16, 1, 0.3, 1)`), zero motion under `@media (prefers-reduced-motion: reduce)` (`css/design-system.css:178-183`); Mobile Auto-Scroll adapts tick interval when OS Reduced Motion is enabled (`computeReducedMotionStepIntervalMs`) and uses native driver animations where supported.
