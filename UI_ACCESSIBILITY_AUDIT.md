# Lirune Reader — UI Accessibility Audit (WCAG 2.2 AA)

**Audit Date:** 2026-12-13  
**Scope:** Windows Electron Renderer (`C:\lirune`), Android Mobile (`C:\lirune\mobile`), and Official Website (`https://lirune-reader.web.app`).  
**iOS Scope:** `NOT TESTED (PAUSED / FROZEN)` per user directive.

---

## 1. Color Contrast Remediation (WCAG 2.2 AA — Normal Text >= 4.5:1)

### A. Windows Desktop (`css/tokens.css`)
Live Chromium CDP computed-color audit (`qa-evidence/ui/accessibility/desktop-a11y-audit.json`) across all three desktop application themes verified after fix:

| Theme | Token Pair | Before Ratio | After Token | Measured Contrast Ratio | WCAG AA (>= 4.5:1) |
|---|---|---:|---|---:|---|
| **Light** | `--text-primary` on `--bg-base` | — | `#202A31` / `#EEECF8` | **13.36 : 1** | **PASS (AAA)** |
| **Light** | `--text-secondary` on `--bg-base` | — | `#53616B` / `#EEECF8` | **5.84 : 1** | **PASS (AA)** |
| **Light** | `--text-tertiary` on `--bg-base` | 3.88 : 1 (FAIL) | `#5B6770` | **5.31 : 1** | **PASS (AA)** |
| **Light** | `--text-tertiary` on `--bg-surface` | — | `#5B6770` / `#FFFFFF` | **5.80 : 1** | **PASS (AA)** |
| **Dark** | `--text-primary` on `--bg-base` | — | `#E9E7F5` / `#11151B` | **15.01 : 1** | **PASS (AAA)** |
| **Dark** | `--text-secondary` on `--bg-base` | — | `#9A98B0` / `#11151B` | **6.53 : 1** | **PASS (AA)** |
| **Dark** | `--text-tertiary` on `--bg-base` | 3.07 : 1 (FAIL) | `#908EA5` | **5.75 : 1** | **PASS (AA)** |
| **Dark** | `--text-tertiary` on `--bg-surface` | — | `#908EA5` / `#171C24` | **5.37 : 1** | **PASS (AA)** |
| **OLED** | `--text-primary` on `--bg-base` | — | `#F2F0FF` / `#000000` | **18.68 : 1** | **PASS (AAA)** |
| **OLED** | `--text-secondary` on `--bg-base` | — | `#8886A0` / `#000000` | **5.96 : 1** | **PASS (AA)** |
| **OLED** | `--text-tertiary` on `--bg-base` | < 3.0 : 1 (FAIL) | `#908EA5` | **6.60 : 1** | **PASS (AA)** |
| **OLED** | `--text-tertiary` on `--bg-surface` | — | `#908EA5` / `#070709` | **6.32 : 1** | **PASS (AA)** |

### B. Android Mobile (`mobile/theme/Colors.ts`)
- Updated `Colors.light.textMuted` from `#888884` (`3.56:1` on `#FFFFFF`, FAIL) to **`#666660`** (`5.74:1` on `#FFFFFF`, **PASS**).
- Preserved `Theme Consistency & Hex Color Audit` test compatibility (`mobile/tests/themeConsistency.test.ts`).

---

## 2. Semantic Labels, Keyboard Navigation & Focus Management (Desktop)

1. **Form & Control Labeling (`index.html`):**
   - Previous static DOM scan found `181` buttons properly labeled and `3` unlabeled inputs/select/textarea elements (`#search-input`, `#reading-profile-select`, `#note-textarea`).
   - Added explicit `aria-label` attributes to all three controls in `index.html`.
   - Re-verified via live Electron CDP audit (`qa-evidence/ui/accessibility/desktop-a11y-audit.json`): `unlabeledCount: 0`.
2. **Closed Dropdown Keyboard Focus Trap (`css/components.css`):**
   - Previously, closed `.custom-dropdown-menu` items used `opacity: 0; pointer-events: none` without `visibility: hidden`, leaving inner `<button>` items reachable via keyboard `Tab`.
   - Added `visibility: hidden` (when closed) and `visibility: visible` (when `.custom-dropdown.open`).
   - Verified via live CDP `Input.dispatchKeyEvent` `Tab` traversal across 12 stops (`tabFocusTrail` in `desktop-a11y-audit.json`): `0` invisible or hidden-dropdown focus traps, all focused controls visible (`width > 0 && height > 0`).
3. **PDF Sign Dialog Close Icon (`index.html`):**
   - Fixed `#pdf-sign-close-btn` SVG (`<line x1="18" y1="6" x2="6" y2="18"/>` was missing `<line x1="6" y1="6" x2="18" y2="18"/>`, causing a `/` icon instead of `×`). Confirmed both diagonals render cleanly in `qa-evidence/ui/windows/08-pdf-sign-1366x768.png`.

---

## 3. Touch Targets & Screen-Reader Labels (Android Mobile)

1. **Touch-Target Expansions Applied (`>= 48dp` interactive hit area via `hitSlop`):**
   - `mobile/components/reader/SettingsSheet.tsx`: Added `hitSlop={8}` to 6 remaining `stepBtn` controls.
   - `mobile/components/reader/TtsControlsSheet.tsx`: Added `hitSlop={8}` to all 4 `tuningButton` pitch/rate controls.
   - `mobile/components/reader/PdfSigningModal.tsx`: Added `hitSlop={8}` to `closeBtn` and `hitSlop={6}` plus explicit `accessibilityLabel`s (`Decrease signature page`, `Increase signature page`, `Decrease signature width`, `Increase signature width`) on all 4 `stepBtn` controls.
   - `mobile/app/(tabs)/settings.tsx`: Added `hitSlop={8}` to all 8 `miniBtn` stepper controls.
   - `mobile/app/(tabs)/annotations.tsx`: Added `hitSlop={8}` (`50x50dp`) to `exportButton`.
   - `mobile/app/(tabs)/collections.tsx`: Added `hitSlop={8}` and `accessibilityLabel`s (`Manage books in ...`, `Delete collection ...`, `Select color ...`, `accessibilityRole="radio"`) to collection action icons and color swatches.
   - `mobile/app/reader.tsx`: Increased `highlightSwatch` `hitSlop` to `7` (`48x48dp`) and added `hitSlop={6}` on `defineActionBtn` and `highlightCancel` (`>= 48dp` height).
2. **Static Heuristic Audit Classification (`mobile_audit.py mobile`):**
   - Checked `249` mobile files: `311` passed checks, `149` static CSS sizing flags, `893` heuristic warnings.
   - **Heuristic Classification:**
     - **Genuine Issues Fixed:** Light `textMuted` contrast (`#888884` -> `#666660`), small interactive buttons missing `hitSlop` or `accessibilityLabel` (`SettingsSheet`, `TtsControlsSheet`, `PdfSigningModal`, `settings.tsx`, `annotations.tsx`, `collections.tsx`, `reader.tsx` swatches/pills).
     - **False Positives:** Non-interactive elements matching `< 44px` CSS regexes (`index.tsx:1048/1058` progress label `width: 32` & icon container `22x22`; `collections.tsx:377` decorative `colorBar` `height: 36`; `hitSlop`-expanded buttons whose base style keeps compact visual `32-36px` boxes).
     - **Platform-Specific / Acceptable Behavior:** Missing iOS SafeArea/haptic warnings inside web/fallback templates (`+not-found.tsx`, legacy `legal-notices.tsx` webview styles).
     - **Requires Physical Device Verification:** Live Android TalkBack & Windows Narrator screen-reader audio (`NOT TESTED`).

---

## 4. Verification Scope Boundaries & NOT TESTED Items

| Check | Status | Notes / Method |
|---|---|---|
| Desktop WCAG contrast & ARIA labels | **PASS** | Live Electron CDP `desktop-a11y-audit.json` (`0` unlabeled inputs, all Light/Dark/OLED pairs >= 5.31:1) |
| Desktop Keyboard `Tab` traversal (Library shell) | **PASS** | CDP `Input.dispatchKeyEvent` (`12` consecutive stops, `0` trapped/invisible items) |
| Android Light muted text contrast & hitSlop fixes | **PASS** | `mobile test` (`461/461`), `lint` (`0`/`0`), `typecheck` (`0`), live APK Screenshots on `lirune_test_avd` |
| Website route & live deployment checks | **PASS** | `Lirune-Website`: `358/358` static route/asset checks + `21` HTTP `200` checks (`verify-live.mjs`) |
| Windows Narrator / NVDA / JAWS walkthrough | **NOT TESTED** | Automated CDP DOM/contrast/focus verified; full live AT screen-reader speech verification not executed |
| Android TalkBack interactive walkthrough | **NOT TESTED** | Emulator `uiautomator` + Maestro hierarchy/labels verified; live TalkBack audio not tested |
| iOS VoiceOver & iOS UI | **NOT TESTED (FROZEN)** | Explicitly frozen at `5.1.0` per user directive |
