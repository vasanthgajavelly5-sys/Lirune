# Lirune Reader — Final Release Readiness Report

**Report Date:** 2026-12-06  
**Repository:** `vasanthgajavelly5-sys/Lirune` (`C:\lirune`)  
**Development Branch:** `feature/ios-support` (Open PR: [#46](https://github.com/vasanthgajavelly5-sys/Lirune/pull/46) targeting `main`)  
**Stable Baseline:** `main` at `8ddd57c` (`stable-baseline-2026-12-05`)  
**Campaign Starting HEAD:** `599f8e4` (`fix(ui): resolve application-wide layout and interaction regressions`)  
**Latest Verified Code/CI Commit:** `d98b212` (`fix(ci): parallelize iOS simulator release and device builds and guard Android E2E pidof poll`)  
**Release Versions Audited:** Windows Desktop `6.1.0` | Mobile (Android / iOS) `5.1.0`  

---

## Section A — Executive Release Readiness Verdict

| Platform Target | Distribution Channel | Functional & CI QA | Security & Privacy | IP / License Compliance | Release Readiness Verdict |
|---|---|---|---|---|---|
| **Windows Desktop (`6.1.0`)** | GitHub Release NSIS Installer (`Lirune Reader-6.1.0-Setup.exe`) & Unpacked Binary | **PASS** (Local + CI `47635845069` Stage 4–7/9–11 & live CDP E2E) | **PASS** (0 prod vulns; CodeQL/Gitleaks clear) | **CONDITIONAL** (`pst-parser@0.0.7` `NOASSERTION`, unsigned EXE SmartScreen prompt, tagged GPL-3.0 Corresponding Source) | **CONDITIONAL** — Technically ready for engineering preview; resolve `pst-parser` + code signing (or document SmartScreen) & tag Corresponding Source prior to public distribution |
| **Android (`5.1.0`)** | GitHub Direct APK Only (`app-release.apk`; **NO Google Play Store**) | **PASS** (451/451 JS tests, API 30 live interactive Phone + Tablet QA, CI API 34 E2E `47635845069`) | **PASS** (`INTERNET` stripped & verified offline-only; 0 leaks) | **CONDITIONAL** (`pst-parser@0.0.7` `NOASSERTION`, consolidated `THIRD_PARTY_NOTICES.md` not yet surfaced in APK runtime UI, tagged GPL-3.0 Corresponding Source) | **CONDITIONAL** — Signed offline APK verified for GitHub direct sideloading once `pst-parser` & notice-bundling items are addressed |
| **iOS / iPadOS (`5.1.0`)** | GitHub Launch Package / Simulator Preview (**NO Apple App Store**) | **PARTIAL** (Xcode `26.6` Debug + Release Simulator `.app` + `iphoneos` generic compile PASS; headless `simctl` boot/launch screenshots on `iPhone 16e` & `iPad Air 11-inch (M3)` PASS; interactive gestures & physical device `NOT TESTED`) | **PASS** (Hardened WebView policy, `ITSAppUsesNonExemptEncryption: false`) | **BLOCKED (Device)** / **CONDITIONAL (Simulator)** (`pst-parser@0.0.7`, missing Apple Distribution Cert & Provisioning Profile for `.ipa`, iOS UI notice bundling) | **NO-GO / BLOCKED** for end-user device install (no Apple signing identity for `.ipa`); **CONDITIONAL** for developer iOS Simulator `.app` preview |

**Overall Campaign Summary:** All 18 GitHub Actions checks on PR `#46` at commit `d98b212` passed cleanly, including `Mandatory Release Gate & Validation Pipeline` (Stages 1–12 with build provenance attestation) and both parallel `iOS Build` jobs on `macos-26` (`Xcode 26.6`, Swift `6.3.3`). Live interactive verification passed on Windows Desktop (Electron CDP) and Android Emulator (`API 30` Phone Portrait/Landscape and Tablet `1600x2560` Portrait/Landscape). Automated iOS Simulator installation and cold-launch screenshot checks succeeded on both `iPhone 16e` and `iPad Air 11-inch (M3)`, with a minor cold-launch icon-font timing observation on the 6-second iPhone frame and interactive multi-screen iOS tap flows remaining `NOT TESTED` without a local macOS GUI host. Public release publication and store submissions were **not** performed, in strict compliance with project policy.

---

## Section B — Repository State, Git History & Branch Diff Summary

- **Stable Baseline:** `main` at `8ddd57c` (`chore: establish stable Windows and Android baseline`, tagged `stable-baseline-2026-12-05`).
- **Pre-Campaign Development Commits on `feature/ios-support` (since `8ddd57c`):**
  - `c42a9f2` (`feat(ios): implement iPhone, iPad and cross-platform tablet support`)
  - `0569382` (`feat(library): redesign library and introduce contextual greetings`)
  - `b157a64` (`test(e2e): wait for TXT viewport before Auto-Scroll`)
  - `7c35fd6` (`test(e2e): cover reduced-motion Auto-Scroll step`)
  - `074ec2e` (`feat(library): refine cross-platform Library experience`)
  - `7a4ec27` (`feat: refine Library and reader behavior across platforms`)
  - `599f8e4` (`fix(ui): resolve application-wide layout and interaction regressions`)
- **Commits Added & Pushed on `feature/ios-support` During This Campaign:**
  1. `a23d03e` — `fix(ui,ci): finalize Library/Settings UI fixes, reader background theme sync, and CI security/iOS simulator checks` (35 files changed, `+1040/-925`)
  2. `3e93fea` — `docs(compliance): add Phase 13 IP provenance, asset license audits, consolidated notices, and SPDX SBOM` (23 files changed)
  3. `5782e4e` — `fix(ci): avoid find/head SIGPIPE in iOS Release Simulator launch check`
  4. `d1c4f76` — `fix(security,ci): replace Math.random in greeting session IDs and target LiruneReader scheme in iOS CI`
  5. `b0c186d` — `fix(ci): use macos-26 runner with Swift 6.2 toolchain for ExpoModulesJSI iOS build`
  6. `d98b212` — `fix(ci): parallelize iOS simulator release and device builds and guard Android E2E pidof poll`
- **Pull Request Policy Adherence:** PR `#46` remains open and unmerged; no direct pushes or force-pushes were made to `main`.

---

## Section C — Change Audit & UI Preservation Verification

1. **Desktop Library & Settings UI Preservation:**
   - Preserved approved Library ordering (`Import` button in front of style controls) and Library greeting/layout across desktop and mobile.
   - Verified side-by-side `Apply accent` and `Reset to Lirune default` actions in Desktop Appearance Settings (`js/settingsUI.js`, `css/panels.css`, `index.html`).
   - Verified `System default` card (`Light` / `System default` / `Dark`) in Settings `App theme` and bidirectional sync with `#fs-follow-system` (`FOLLOW_SYSTEM_SYNC: {"fsFollowChecked":"true","switchState":"system"}` observed via CDP).
   - Verified `Shortcuts` and `Storage & Data` are cleanly consolidated inside the `Accessibility` Settings tab (`npm test` asserts this layout).
2. **Reader Viewport Background Synchronization Bug Fixed (`a23d03e`):**
   - Root cause: `clearReaderPanelTheme()` previously stripped background styling on `#reader-view`, causing reader theme background switches (`night`, etc.) to fail to paint the viewport.
   - Fix: Scoped `clearReaderPanelTheme()` strictly to `READER_PANEL_IDS` (`js/themes.js`) and wired `css/reader.css` to `background: var(--reader-theme-bg, var(--reading-bg));`. Verified across all 9 format E2E adapters (`#1B1D21` / `rgb(27, 29, 33)`).
3. **E2E Determinism Fix (`a23d03e`):**
   - `test/e2e/desktop-e2e.test.mjs` step `[9/9]` returned to library via `await App.openLibrary()` before calling `NoveraDB.updateProgress('e2e-test-book-1', { progressPercent: 50 })`, preventing asynchronous `epub.js` `locations.generate()` callbacks from overwriting persisted test progress.
4. **Security Remediation (`d1c4f76`):**
   - Replaced `Math.random()` inside `createSessionId()` (`js/greeting.js`, lines 59–69) with Web Crypto `cryptoApi.getRandomValues(new Uint32Array(2))`, resolving CodeQL High Alerts `#97` and `#98` (`js/insecure-randomness`).
5. **CI/CD & Emulator Reliability Fixes (`5782e4e`, `d1c4f76`, `b0c186d`, `d98b212`):**
   - Selected actual Xcode app target `LiruneReader` from `*.xcodeproj` instead of `.xcworkspace` scheme index `[0]` (which previously built `boost`).
   - Upgraded iOS workflow runner from `macos-15` (Xcode `16.4` / Swift `6.1.0`) to `macos-26` (Xcode `26.6` / Swift `6.3.3`) required by `expo-modules-jsi@58.0.24` (`swift-tools-version: 6.2`).
   - Parallelized `.github/workflows/ios-build.yml` into `iOS Simulator Release Build & Launch` and `iOS Simulator Debug & Device Build` so neither job hits the 45-minute CI runner cap.
   - Hardened `mobile/scripts/test_android_e2e_lifecycle.ps1` Step `12/12` `pidof` polling against `$null.Trim()` exceptions during slow cold restarts.

---

## Section D — Complete Feature & Regression Matrix

| Feature Area | Windows Desktop (`6.1.0`) | Android (`5.1.0`) | iOS / iPadOS (`5.1.0`) |
|---|---|---|---|
| **Startup, First-Launch & Library Greeting** | **PASS** (147 unit/int + 9 E2E + live CDP) | **PASS** (451 JS tests + API 30/34 launch + Guide modal) | **PARTIAL** (Boot/launch + Guide modal screenshot PASS; full walkthrough `NOT TESTED`) |
| **Library Search, Continue Reading, Favorites, Filters, Persist** | **PASS** (MRU cap `2`, E2E `[9/9]` persistence, CDP verified) | **PASS** (Live UI chips, Search, Continue Reading & Grid) | **PARTIAL** (UI hierarchy visible behind modal on iPad; interactive actions `NOT TESTED`) |
| **File Import & Storage Boundaries / Permissions** | **PASS** (Archive Zip Slip, extension allowlist, fail-closed storage, tamper checks) | **PASS** (Live SAF/limited-access `Not now -> Proceed without` + scoped import) | **PARTIAL** (Entitlements/prebuild PASS; live Document Picker interaction `NOT TESTED`) |
| **Core Readers (`EPUB`, `PDF`, `TXT`, `HTML`, `MD`, `FB2`, `DOCX`, `ODT`, `RTF`, `FBZ`, `CBZ`)** | **PASS** (`9/9` synthetic adapters strict observable PASS + EPUB/PDF corpus engines) | **PASS** (Live `qa_sample.epub` `1/6 • Ch 1/2` rendering + 451 JS unit/adapter tests) | **NOT TESTED** interactively (PDF.js assets verified in bundle & CI) |
| **Expanded Formats (`CBR`, `DOC`, `CHM`, `DJVU`)** | **PARTIAL / GAP** (Registry parity `71/71` PASS; live binary fixtures documented as E2E gap) | **PARTIAL / GAP** (Native `77` Kotlin IDs + `71` model IDs PASS; binary runtime `NOT TESTED`) | **PARTIAL / GAP** (Documented iOS format compatibility + unit coverage only) |
| **Typography, Zoom, Themes & Reader Controls** | **PASS** (`zoom=150%`, `fontSize=28px`, alignment, `night` bg `#1B1D21`) | **PASS** (Live `ReaderControls`, `SettingsSheet` `Flow=Scroll`) | **NOT TESTED** interactively |
| **Auto-Scroll & Reduced Motion** | **PASS** (Live TXT CDP + reduced-motion E2E + unit tests) | **PASS** (Live active Auto-Scroll progressed `6% -> 13%` on API 30) | **NOT TESTED** interactively (unit tests shared in mobile suite) |
| **Bookmarks & Annotations** | **PASS** (Live EPUB CDP modal `02-win-annotations.png`) | **PASS** (Live `AnnotationsSheet` `Bookmarks (1)` verified) | **NOT TESTED** interactively |
| **Settings (Themes, Accent, System Sync, Accessibility)** | **PASS** (CDP `05-win-settings-appearance-synced.png` + unit tests) | **PASS** (Live `Dark \| Light \| System` verified) | **NOT TESTED** interactively |
| **Responsive / Tablet / Orientation** | **PASS** (`800x600` CDP responsive check `07-win-responsive-800x600.png`) | **PASS** (Live Phone Landscape + Tablet `1600x2560` Portrait & Landscape `LiruneSideRail`) | **PARTIAL** (`iPhone 16e` & `iPad Air 11-inch (M3)` `LiruneSideRail` launch frames verified; rotation `NOT TESTED`) |

- **Format Registry Parity (`npm run validate:formats`):** `64` canonical families (`50` Primary, `7` Extended, `7` Partial, `3` Container); Windows Registry `71`, Windows Adapters `71`, Android Model `71`, Android Native Kotlin `77` — **100% PASS**.
- **Optional Corpus Suite (`node scripts/validate-corpus.js`):** Skipped locally (`Corpus not found: C:\lirune\Master_EPUB_Library_All`).

---

## Section E — GitHub CI/CD, Dependabot & Security Alert Report

### E.1 GitHub Actions Status on PR `#46` at Commit `d98b212` (18/18 Checks Passing)

| Workflow / Job | Trigger | Conclusion | Run / Job Link |
|---|---|---|---|
| `CodeQL (JavaScript / TypeScript)` | `pull_request` & `push` | **pass** | [`47635845102`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845102/job/146038713357) |
| `Dependency Review` | `pull_request` | **pass** | [`47635845164`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845164/job/146038713906) |
| `Scan Secrets & Credentials` (Gitleaks) | `pull_request` & `push` | **pass** | [`47635845203`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845203/job/146038713812) |
| `Security, Lint & CI Gate` — `Mobile Validation (Node 22 / Ubuntu)` | `pull_request` & `push` | **pass** | [`47635845116`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845116/job/146038713506) |
| `Security, Lint & CI Gate` — `Desktop Validation (Node 22 / Windows)` | `pull_request` & `push` | **pass** | [`47635845116`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845116/job/146038713679) |
| `Security, Lint & CI Gate` — `Android Debug APK Build (JDK 17 / CMake / Gradle)` | `pull_request` & `push` | **pass** | [`47635845116`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845116/job/146039066156) |
| `Mandatory Release Gate` — `Stage 1-3 — Source, Modernization & Security Gate` | `pull_request` | **pass** | [`47635845069`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845069/job/146038713510) |
| `Mandatory Release Gate` — `Stage 4-7, 9-11 — Windows Tests, Build, BAT & Install Lifecycle` | `pull_request` | **pass** | [`47635845069`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845069/job/146039041101) |
| `Mandatory Release Gate` — `Stage 4-5, 8 — Android Automated Suite & Release Build` | `pull_request` | **pass** | [`47635845069`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845069/job/146039041126) |
| `Mandatory Release Gate` — `Stage 12 — Mandatory Release Acceptance Gate` | `pull_request` | **pass** | [`47635845069`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845069/job/146043241294) |
| `iOS Build` — `iOS Simulator Release Build & Launch` | `pull_request` | **pass** (41m30s) | [`47635845121`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845121/job/146038713536) |
| `iOS Build` — `iOS Simulator Debug & Device Build` | `pull_request` | **pass** (32m40s) | [`47635845121`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845121/job/146038713690) |

### E.2 Dependabot, CodeQL & Open PR Disposition

- **Local Production Audits:**
  - Desktop (`node scripts/audit-prod.js`): `10 total vulns, 0 production high/critical. OK.` (all 10 moderate advisories are dev-only transitive `glob@7.2.3` via `electron-builder@26.18.1 -> @electron/asar@3.4.1 / rimraf@2.6.3`).
  - Mobile (`npm --prefix mobile ci --ignore-scripts`): `found 0 vulnerabilities` (`minimatch@11.0.10`).
- **GitHub Dependabot Alerts on Default Branch (`main`):**
  - **Open on `main` (3):**
    - `#71` (`mobile/package-lock.json` `minimatch`, low, `GHSA-3924-r96c-gp9w`) — **Resolved on `feature/ios-support`** (upgraded to `11.0.10`); closes when PR `#46` merges to `main`.
    - `#73` (`package-lock.json` `minimatch`, low, `GHSA-3924-r96c-gp9w`) — **Resolved on `feature/ios-support`** (upgraded to `11.0.10`); closes when PR `#46` merges to `main`.
    - `#72` (`package-lock.json` `glob`, medium, `GHSA-c6wh-w8c3-cv3g`) — **Accepted dev-only build exception** documented in [`DEPENDENCY_POLICY.md`](file:///c:/lirune/DEPENDENCY_POLICY.md) (`@electron/asar@3.4.1` callback incompatibility with newer `glob`, zero shipped runtime exposure).
  - **Historical (`fixed`):** Alerts `#40`–`#70` (`undici`, `node-forge`, `minimatch`, `tar`, `cross-spawn`).
- **GitHub CodeQL Code Scanning Alerts:**
  - **PR `#46` (`refs/pull/46/merge`):** Alerts `#97` & `#98` (`js/greeting.js` lines `66` & `337`, `js/insecure-randomness`) — **`state: fixed`** after commit `d1c4f76`; **0 open CodeQL alerts on PR `#46`**.
  - **Default Branch (`main`):** Alerts `#93` & `#94` (`js/reader/expansionAdapters.js` lines `23` & `38`, `js/incomplete-html-attribute-sanitization`) remain `open` on `main` only until PR `#46` (which fixes them via `Utils.escapeAttr(...)`) is merged.
- **Other Open Repository PRs (Informational Only — Not Closed):**
  - PR `#43` (`dependabot/npm_and_yarn/minimatch-11.0.10`) & PR `#44` (`dependabot/npm_and_yarn/mobile/minimatch-11.0.10`): Redundant once PR `#46` merges.
  - PR `#45` (`security/phase4-security-remediation`): Superseded by PR `#46` (predated E2E TXT viewport wait commit `b157a64`).

---

## Section F — Defect Register & Remediation Summary

| ID | Severity | Component / File | Finding | Disposition |
|---|---|---|---|---|
| **DEF-01** | High | `js/themes.js`, `css/reader.css` | `#reader-view` background styling cleared on theme switch | **Fixed (`a23d03e`)** — Scoped clear helper to `READER_PANEL_IDS`; 9/9 format themes verified |
| **DEF-02** | High | `js/greeting.js` (`#97`, `#98`) | `Math.random()` used in `createSessionId()` flagged by CodeQL (`js/insecure-randomness`) | **Fixed (`d1c4f76`)** — Replaced with `cryptoApi.getRandomValues`; CodeQL alerts `fixed` |
| **DEF-03** | High | `.github/workflows/ios-build.yml`, `scripts/ios-build.sh` | Workspace scheme selection built `boost` instead of `LiruneReader`, and `macos-15` (Xcode `16.4`/Swift `6.1`) failed `expo-modules-jsi@58.0.24` (`swift-tools-version: 6.2`) & 45m single-job limit | **Fixed (`5782e4e`, `d1c4f76`, `b0c186d`, `d98b212`)** — Targets `LiruneReader` on `macos-26` (`Xcode 26.6`/Swift `6.3.3`) across parallel jobs; PASS |
| **DEF-04** | Medium | `test/e2e/desktop-e2e.test.mjs` | Async `epub.js` `locations.generate()` overwrote `[9/9]` test progress save | **Fixed (`a23d03e`)** — Called `await App.openLibrary()` before progress update; 9/9 E2E PASS |
| **DEF-05** | Medium | `mobile/scripts/test_android_e2e_lifecycle.ps1` | Step `12/12` `pidof` crashed with `$null.Trim()` on slower CI emulator restart (`47631573208`) | **Fixed (`d98b212`)** — Added 20s polling guard; `47635845069` PASS |
| **DEF-06** | Low | Mobile iOS (`iphone-simulator-launch.png`) | At 6s post-cold-launch on `iPhone 16e`, vector font glyphs in circular bottom-tab/modal icon badges had not yet painted (blank circles), whereas `iPad Air` frame rendered all icons cleanly | **Open (Cosmetic / Non-Blocking)** — Recommend preloading icon font asset before hiding splash screen |
| **DEF-07** | Low | `mobile/` ESLint (`lint`) & Kotlin `compileReleaseKotlin` | `27` existing React Hook/unused-var ESLint warnings (`0` errors); `7` Kotlin deprecation warnings in `MainActivity.kt`, `LiruneScreenPackage.kt`, `LiruneStoragePackage.kt`, `SourceManager.kt`; `:app:testDebugUnitTest NO-SOURCE` (0 Kotlin JUnit tests) | **Open (Pre-Existing)** — Documented for post-release cleanup |
| **DEF-08** | Blocker (Compliance) | `package.json`, `mobile/package.json` (`pst-parser@0.0.7`) | No OSS license declared (`NOASSERTION`) + ships upstream sample `.json` fixtures inside ASAR | **Open (Compliance Blocker)** — Remove/replace `pst-parser` or obtain upstream license confirmation before public distribution |

---

## Section G — Windows Live Interactive Testing Report (`6.1.0`)

Executed after final Desktop code change (`d1c4f76`, rebuilt `Lirune Reader-6.1.0-Setup.exe` and unpacked `Lirune Reader.exe`):
- `npm run lint`: **PASS** (`lint ok: 57 scripts, 17 modules`)
- `npm run check:types`: **PASS** (`exit 0`)
- `npm run check:modernization`: **PASS** (`0 acknowledged finding(s)`)
- `npm run validate:formats`: **PASS** (`64` families / `71` Desktop IDs)
- `node scripts/audit-prod.js`: **PASS** (`0 production high/critical`)
- `npm test`: **PASS** (`tests 147, pass 147, fail 0`)
- `npm run test:e2e`: **PASS** (`9/9` Desktop E2E scenarios including real Electron bootstrap & Auto-Scroll)
- `node test/e2e/format-e2e.mjs`: **PASS** (`9/9` synthetic format adapters with zoom/typography/alignment/theme verification)
- `powershell -ExecutionPolicy Bypass -File scripts/test-real-launcher.ps1`: **PASS** (`6/6` NSIS install to path with spaces, `Launch-Lirune.bat` from `C:\`, upgrade install, post-upgrade launch, NSIS uninstaller cleanup, missing executable fallback)
- Performance Benchmark (`node test/perf/benchmark.mjs`, executed prior to CSPRNG-only `js/greeting.js` tweak): Cold Startup `5404.1ms` (`<8s`), 10k-line parse median `188.7ms` (`<700ms`), Archive inspect median `1.6ms` (`<400ms`), Memory 10 cycles `26.32MB -> 26.32MB` (`Delta 0.00MB`, `<40MB`), 14 Theme switches `0.10ms`.
- Live Electron CDP Visual Inspection (`scratch/windows/01-win-reader-epub.png` through `07-win-responsive-800x600.png` + Settings screens): Verified EPUB reading, Annotations dialog, Library Light/Dark modes, Settings Appearance `System default` + `#fs-follow-system` synchronization, live TXT Auto-Scroll, and `800x600` responsive reflow cleanly.

---

## Section H — Android Live Emulator & Release Verification Report (`5.1.0`)

No mobile application source files changed after these checks; further confirmed by CI `47635845069` & `47635845116`:
- `npm --prefix mobile ci --ignore-scripts`: `found 0 vulnerabilities` (`minimatch@11.0.10`)
- `npm --prefix mobile run lint`: **PASS** (`0` errors, `27` pre-existing warnings)
- `npm --prefix mobile run typecheck`: **PASS** (`tsc --noEmit` `0` errors)
- `npm --prefix mobile run check:pdfjs`: **PASS** (`PDFJS_SOURCE` `524958` B, `PDFJS_WORKER` `1445485` B match pipeline)
- `npm --prefix mobile test`: **PASS** (`tests 451, suites 10, pass 451, fail 0`)
- `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease --no-daemon`: **BUILD SUCCESSFUL** (`assembleRelease` PASS; note `:app:testDebugUnitTest NO-SOURCE`, `7` Kotlin deprecation warnings)
- `node scripts/check-apk-offline.js mobile/android/app/build/outputs/apk/release/app-release.apk`: **PASS** (`Release APK has no INTERNET permission`)
- Signed APK Packaging Audit (`app-release.apk`, `69,783,036` B): `1,238` entries, `25` `.so` native libraries per ABI (`arm64-v8a` & `x86_64`), `0` test/corpus leaks; notices verified (`META-INF/androidx/annotation/annotation/LICENSE.txt`, `okhttp3/internal/publicsuffix/NOTICE`).
- **Live Interactive Android Emulator QA (`lirune_test_avd`, `android-30` API 30 `x86_64`, `1080x2340` @ `440dpi`):**
  - `test_android_e2e_lifecycle.ps1`: `12/12` lifecycle steps exited 0 locally (and CI `47635845069` passed on `API 34` after commit `d98b212`).
  - Interactive UI walkthrough & visual inspection (`scratch/android/`): Tested first-launch `Allow Storage Access` -> `Not now` -> `Proceed without` (SAF / limited access), opened `qa_sample.epub` (`1 / 6 • Ch 1/2`), verified page turns, `ReaderControls`, `SettingsSheet` (`Flow=Scroll`), active Auto-Scroll (`6% -> 13%`), `AnnotationsSheet` (`Bookmarks (1)`), Settings (`Dark | Light | System`), **Phone Landscape**, and **Tablet (`wm size 1600x2560`, `wm density 240`) Portrait & Landscape** (`LiruneSideRail` persistent rail + grid library layout), with zero crashes in `logcat`.

---

## Section I — iOS Simulator Compilation & Verification Report (`5.1.0`)

Executed via GitHub Actions on Apple Silicon macOS runner (`macos-26`, `Xcode 26.6`, `Apple Swift 6.3.3`) in run [`47635845121`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845121):
- **Toolchain & Prebuild Checks:** `npx expo-doctor`, `npm run check:pdfjs`, `npx expo prebuild --clean --platform ios --no-install`, and `pod install --repo-update` — **ALL PASS**.
- **Debug Compilation (`Build iOS Simulator (Debug)` & `Build generic iOS device target`):** Both compiled scheme `LiruneReader` cleanly for `iphonesimulator` and `iphoneos` (`CODE_SIGNING_ALLOWED=NO`).
- **Release Simulator Compilation (`Release-iphonesimulator/LiruneReader.app`):** Built cleanly (`192` bundle files, `97,777,597` bytes total in `LiruneReader.app`).
- **Automated `xcrun simctl` Simulator Launches & Visual Screenshot Inspection:**
  1. **iPhone 16e (`com.apple.CoreSimulator.SimRuntime.iOS-26-2`, UDID `4C9BE871-7F26-4E9B-A796-E113372DC092`):** Installed and launched `com.lirune.reader` (`PID 70611`). Screenshot (`iphone-simulator-launch.png`, `401,193` B) visually inspected: renders `"Welcome to Lirune!"`, `"Import"`, search input, bottom tab bar, and `"Lirune Reader — Guide & Introduction / A Calm, Private Home"` onboarding modal (`Skip` / `Continue`), with DEF-06 vector glyph timing noted at 6s.
  2. **iPad Air 11-inch (M3) (`com.apple.CoreSimulator.SimRuntime.iOS-26-2`, UDID `7F91C059-C614-4CFC-AECB-F1124342CC03`):** Installed and launched `com.lirune.reader` (`PID 73050`). Screenshot (`ipad-simulator-launch.png`, `374,792` B) visually inspected: crisp rendering of persistent tablet `LiruneSideRail` (`Library`, `Folders`, `Collections`, `Files`, `Annotations`, `Vocabulary`, `Statistics`, `Settings`, `About`), header `+ Import`, sort/filter pills (`All 0`, `Reading 0`, `Favorites 0`), and centered `"A Calm, Private Home"` Guide modal.
- **Explicit iOS Verification Scope & Limits:**
  - Headless CI `simctl` boot, install, cold launch, and launch screenshot capture: **PASS**.
  - Interactive multi-screen tap flows (importing books, reading EPUB/PDF, reader settings/Auto-Scroll gestures, orientation toggles on iOS Simulator): **NOT TESTED** (`PARTIAL` — no interactive GUI macOS host available locally).
  - Signed `.ipa` archive and physical iPhone/iPad device installation: **BLOCKED / NOT TESTED** (no Apple Developer Distribution certificate or provisioning profile configured).

---

## Section J — Release Candidate Packages, Checksums & Phase 13 Compliance Summary

### J.1 Verified Release Candidate Artifacts & Checksums

| Platform | Artifact | Origin | Byte Size | SHA-256 Checksum |
|---|---|---|---|---|
| **Windows** | [`dist/Lirune Reader-6.1.0-Setup.exe`](file:///c:/lirune/dist/Lirune%20Reader-6.1.0-Setup.exe) | Local Build (post-`d1c4f76`) | `127,830,886` | `31357367DDA0490B1BA6B0106713148CE00D15DD59DC4E89FC21EB236A1B36AE` |
| **Windows** | [`dist/win-unpacked/Lirune Reader.exe`](file:///c:/lirune/dist/win-unpacked/Lirune%20Reader.exe) | Local Build (post-`d1c4f76`) | `250,417,152` | `84F3284C6AA348A05C1DADB01063EF2861150E275A0A06185D969164788C74B0` |
| **Windows** | `Lirune Reader-6.1.0-Setup.exe` (CI Artifact) | GitHub CI [`47635845069`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845069) | — | `27DC4C5A21D0C20890BD8BFF62BA28EE48DC271D84B2A5F09B3A9C3685A42B7D` |
| **Android** | [`mobile/android/app/build/outputs/apk/release/app-release.apk`](file:///c:/lirune/mobile/android/app/build/outputs/apk/release/app-release.apk) | Local Signed Release Build | `69,783,036` | `72713A86D50A35E3B389CBA0D0A4CF318B20D97E19B4F1368F8814574229FFA4` |
| **Android** | `app-release.apk` (CI Ephemeral-Signed Artifact) | GitHub CI [`47635845069`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845069) | — | `D9439E169AAB8083C06C4080B76F241916DB87D976E38C3E3B264FDB5F21BE29` |
| **iOS** | `LiruneReader.app` (`ios-simulator-artifacts`, Simulator x86_64/arm64 bundle) | GitHub CI [`47635845121`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47635845121) | `97,777,597` (`192` files) | Downloaded artifact bundle inspected cleanly |
| **CI Attestation** | SLSA Build Provenance (`Stage 12`) | GitHub Attestations | — | [`attestations/77058947`](https://github.com/vasanthgajavelly5-sys/Lirune/attestations/77058947) (Sigstore `4277062627`) |

- **Distribution Scope:** Android and iOS builds are strictly scoped for **GitHub distribution only** (no Google Play Store or Apple App Store publishing).

### J.2 Phase 13 IP, Licensing, Assets, SBOM & Privacy Audit Deliverables

All Phase 13 governance artifacts are committed in `c:\lirune`:
- [`RELEASE_COMPLIANCE_MANIFEST.md`](file:///c:/lirune/RELEASE_COMPLIANCE_MANIFEST.md) (Master Compliance Gate verdict)
- [`IP_CODE_PROVENANCE_AUDIT.md`](file:///c:/lirune/IP_CODE_PROVENANCE_AUDIT.md)
- [`THIRD_PARTY_LICENSE_AUDIT.md`](file:///c:/lirune/THIRD_PARTY_LICENSE_AUDIT.md)
- [`ASSET_COPYRIGHT_AND_LICENSE_AUDIT.md`](file:///c:/lirune/ASSET_COPYRIGHT_AND_LICENSE_AUDIT.md)
- [`LIRUNE_IP_OWNERSHIP_AND_BRANDING_REVIEW.md`](file:///c:/lirune/LIRUNE_IP_OWNERSHIP_AND_BRANDING_REVIEW.md)
- [`CONFIDENTIALITY_AND_CODE_PROVENANCE_REVIEW.md`](file:///c:/lirune/CONFIDENTIALITY_AND_CODE_PROVENANCE_REVIEW.md)
- [`THIRD_PARTY_SERVICE_TERMS_REVIEW.md`](file:///c:/lirune/THIRD_PARTY_SERVICE_TERMS_REVIEW.md)
- [`PRIVACY_AND_DATA_HANDLING_AUDIT.md`](file:///c:/lirune/PRIVACY_AND_DATA_HANDLING_AUDIT.md)
- [`THIRD_PARTY_NOTICES.md`](file:///c:/lirune/THIRD_PARTY_NOTICES.md) & [`licenses/THIRD_PARTY_NOTICES.md`](file:///c:/lirune/licenses/THIRD_PARTY_NOTICES.md) (11 license texts bundled into Windows ASAR/build via `package.json` `"licenses/**/*"`)
- [`release/compliance/lirune-sbom.spdx.json`](file:///c:/lirune/release/compliance/lirune-sbom.spdx.json) (`SPDX 2.3`, `1,143` dependency entries)

**Phase 13 Mandatory Gate Answer:**  
> *No / Conditional.* Windows and Android binaries pass technical security and packaging hygiene checks with zero leaked secrets or test fixtures, and macOS CI produces a working iOS Simulator `.app`, but public redistribution across channels currently remains **CONDITIONAL / BLOCKED** until:
> 1. `pst-parser@0.0.7` (`NOASSERTION` + bundled sample `.json` fixtures) is replaced/removed or cleared by upstream license grant;
> 2. Consolidated `THIRD_PARTY_NOTICES.md` is embedded inside mobile app resources (`APK` & iOS bundle) alongside an accessible About/Notices screen;
> 3. Tagged `GPL-3.0` Corresponding Source accompanies binary releases per GPL-3.0 §5;
> 4. Apple Distribution signing credentials & provisioning profile are supplied for end-user iOS `.ipa` generation (and optional Authenticode signing for Windows SmartScreen + `Lirune` trademark clearance).

---

## Section K — Pre-Publish Action Checklist

1. **Merge Review:** Review & merge PR [#46](https://github.com/vasanthgajavelly5-sys/Lirune/pull/46) into `main` when authorized (automatically closes Dependabot `#71`/`#73` and CodeQL `#93`/`#94` on `main`, and supersedes `#43`, `#44`, `#45`).
2. **Resolve `pst-parser@0.0.7` (`DEF-08`):** Remove, replace with a clearly permissively/GPL-compatible parser, or obtain explicit written OSS license confirmation from `IJMacD/pst-parser`, plus bundle `THIRD_PARTY_NOTICES.md` in mobile runtime resources.
3. **Interactive iOS Simulator & Device Sign-Off:** Run interactive EPUB/PDF/Settings/Orientation testing on an interactive macOS Simulator host (and supply Apple Distribution signing identity if targeting physical iOS installs).
4. **Release Signing & Source Correspondence:** Optionally configure Authenticode certificate for Windows (`Lirune Reader-6.1.0-Setup.exe`) and publish a matching GPL-3.0 Corresponding Source tag on GitHub alongside any public GitHub Release.
