# Lirune Reader — Windows & Android UI Validation Report

**Campaign Date:** 2026-12-13  
**Branch / Target PR:** `feat/resume-pdf-signing-legal-parity` -> `main` (PR `#50`)  
**Frozen Platform:** iOS (`5.1.0`) — `NOT TESTED (PAUSED)` per user directive.

---

## 1. Windows Desktop Live GUI Validation (Electron CDP)

Executed live Electron application verification via CDP across `1920x1080`, `1440x900`, `1366x768`, and `800x600`, testing Light and Dark themes (`qa-evidence/ui/windows/`, `qa-evidence/ui/before-after/`, `qa-evidence/ui/accessibility/`), alongside the `9 / 9` Desktop E2E suite (`npm run test:e2e`).

| Screen / Flow | Viewport(s) | Console Errors | Overflow / Overlap | Evidence Screenshot |
|---|---|---|---|---|
| **Empty Welcome Screen (Light)** | `1920x1080`, `1440x900`, `1366x768`, `800x600` | `0` | `docOverflow: false`, `overlapCount: 0` (`800x600` caption button scrolls below fold cleanly) | `qa-evidence/ui/before-after/baseline-welcome-1920x1080.png`, `baseline-welcome-800x600.png` |
| **Empty Welcome Screen (Dark)** | `1366x768` | `0` | `docOverflow: false`, `clippedCount: 0`, `overlapCount: 0` | `qa-evidence/ui/before-after/after-welcome-dark-1366x768.png` |
| **Settings Drawer (Light)** | `1366x768` | `0` | `docOverflow: false`, `overlapCount: 0` (scrollable `.settings-page` extends cleanly) | `qa-evidence/ui/windows/03b-settings-light-1366x768.png` |
| **About Panel** | `1366x768`, `800x600` | `0` | `docOverflow: false`, `clippedCount: 0` (`1366x768`) | `qa-evidence/ui/windows/03-about-1366x768.png` |
| **Populated Library + Continue Reading** | `1366x768`, `800x600` | `0` | `docOverflow: false`, `clippedCount: 0`, `overlapCount: 0` | `qa-evidence/ui/windows/04-library-populated-1366x768.png`, `05-library-populated-800x600.png` |
| **Library Sort Dropdown Menu** | `1366x768` | `0` | `left: 1125, right: 1314 <= vw: 1366` (zero right-edge clipping) | `qa-evidence/ui/windows/04b-library-sort-dropdown-1366x768.png` |
| **EPUB Reader + Paginated / Scrolled Flow** | `1366x768`, `800x600` | `0` | `docOverflow: false`, `clippedCount: 0`, `overlapCount: 0` | `qa-evidence/ui/windows/06-reader-epub-1366x768.png`, `07-reader-epub-800x600.png` |
| **Auto-Scroll Pill Bar (`Scrolling`, `55 px/s`)** | `1366x768` | `0` | `autoScrollVisible: true`, `autoScrollState: running` | `qa-evidence/ui/windows/06b-reader-autoscroll-1366x768.png` |
| **PDF Sign Modal (`×` Close Icon Fix)** | `1366x768`, `800x600` | `0` | `1366x768` zero clip; `800x600` modal body scrolls cleanly with pinned footer | `qa-evidence/ui/windows/08-pdf-sign-1366x768.png`, `08b-pdf-sign-800x600.png` |
| **Import Queue Two-Option Cancel Modal** | `1366x768` | `0` | `clippedCount: 0`, `overlapCount: 0`, `docOverflow: false` | `qa-evidence/ui/windows/10-import-queue-cancel-1366x768.png` |
| **JSON Interactive Page Cards** | `1366x768` | `0` | Rendered safely via DOM/text nodes (`</script>` escaped) | `qa-evidence/ui/windows/09-json-cards-1366x768.png` |

### Defects Caught & Fixed During Windows Visual Validation
1. `#pdf-sign-close-btn` (`index.html`): Added missing second diagonal `<line x1="6" y1="6" x2="18" y2="18"/>` so close icon renders `×` instead of `/`.
2. Right-aligned `.custom-dropdown-menu` (`css/library.css`): Right-aligned `.library-search-row .custom-dropdown:last-child .custom-dropdown-menu` so the Sort menu no longer overflows past `1366px` (`right: 1314 <= 1366`).
3. Closed dropdown keyboard trap (`css/components.css`): Added `visibility: hidden`/`visible` on `.custom-dropdown-menu`.
4. Contrast & form labels (`css/tokens.css`, `index.html`): Dark/OLED `--text-tertiary` -> `#908EA5`; Light `--text-tertiary` -> `#5B6770`; added `aria-label` on `#search-input`, `#reading-profile-select`, `#note-textarea`.

*Note on Installed PC App:* `%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe` remains at the previously installed `6.1.1` build (`SHA-256 E8A83A94...`) and was intentionally **not uninstalled or replaced** per user constraints. All Windows UI validation was performed directly against the updated local Electron source (`npm test`: `157/157`, `npm run test:e2e`: `9/9`, plus CDP audit).

---

## 2. Android Live APK Validation (`lirune_test_avd` + Maestro 2.11.0)

Rebuilt signed release APK after all mobile UI/accessibility fixes:
- **Command:** `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease --no-daemon` -> `BUILD SUCCESSFUL in 1m 51s`
- **APK:** `mobile/android/app/build/outputs/apk/release/app-release.apk` (`70,289,159` bytes, `versionCode 16`, `versionName 5.1.1`)
- **SHA-256:** `F2C3D37CA9AE61650F22BC7E7708F0DBCEDB76CE541920EEB55C76F3C25624E3`
- **Offline Privacy Check:** `node scripts/check-apk-offline.js ...` -> `Release APK has no INTERNET permission.`

### Emulator & Maestro Verification Matrix (`emulator-5554`)

| Flow / Screen | Result | Evidence Screenshot |
|---|---|---|
| **Clean Install (`adb install -r`) & Boot** | **PASS** | `android-ui-runner-report.json` (`logcatFatals: []`) |
| **Welcome Guide Onboarding Carousel** | **PASS** | `qa-evidence/ui/android/android-01-welcome-guide.png` |
| **Storage Permission Decline -> `Proceed without`** | **PASS** | Dismissed cleanly via Maestro |
| **Empty Library (Light, No Search Bar)** | **PASS** | `qa-evidence/ui/android/android-02-library-empty-light.png` |
| **Folders Screen (Storage Volume + Add Location)** | **PASS** | `qa-evidence/ui/android/android-03-folders-light.png` |
| **Collections Empty State (`+ New Shelf`)** | **PASS** | `qa-evidence/ui/android/android-04-collections-light.png` |
| **Settings Light & Dark Toggle (`#666660` Muted Contrast)** | **PASS** | `qa-evidence/ui/android/android-05-settings-light.png`, `android-06-settings-dark.png` |
| **About & Acknowledgements (Dark, Clean Single Branding)** | **PASS** | `qa-evidence/ui/android/android-07-settings-about-row-dark.png`, `android-07b-about-dark.png` |
| **JSON Interactive Page Cards (`</script>` Escaped)** | **PASS** | `qa-evidence/ui/android/android-08-reader-json-cards.png` |
| **Populated Library (`PDF` & `JSON` Cards Grid)** | **PASS** | `qa-evidence/ui/android/android-09-reader-pdf.png`, `android-09b-library-populated.png` |
| **Tablet Landscape (`1280x800`, `LiruneSideRail`)** | **PASS** | `qa-evidence/ui/android/android-10-tablet-landscape.png` (`tabletLandscapeHasSideRail: true`) |

*Note on Maestro Flow Tail:* Steps 1–28 (through Settings -> About Dark verification & Back) passed completely. Step 29 (`scrollUntilVisible "App Theme|Appearance|General"` upward after returning from About) failed in Maestro because the `"GENERAL"` header text renders uppercase while at the bottom of the scroll view; all subsequent intent-open, populated-library, tablet landscape, and `logcat` fatal checks passed with `0` crashes.

---

## 3. NOT TESTED Summary
- **Physical Android device & Physical iOS / iOS Simulator:** `NOT TESTED` (iOS explicitly frozen at `5.1.0`; Android verified on `lirune_test_avd` emulator).
- **Windows Store (`.appx`) side-loaded installation & Windows high-DPI physical monitor scaling:** `NOT TESTED` (desktop verified via Electron CDP + existing `validate:release` & `validate:release:store` structural checks).
- **Screen-reader audio (Narrator / TalkBack):** `NOT TESTED` (automated ARIA/accessibilityLabel/focus-trap/contrast checks verified).
