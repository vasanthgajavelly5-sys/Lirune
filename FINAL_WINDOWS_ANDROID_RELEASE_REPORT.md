# Lirune Reader — Phase 15 Final Windows & Android Release Report

**Report Date:** 2026-12-06  
**Repository:** `vasanthgajavelly5-sys/Lirune` (`C:\lirune`)  
**Website Repository:** `vasanthgajavelly5-sys/Lirune-Website` (Live URL: https://lirune-reader.web.app)  
**Merged Release Baseline:** `main` at `e403b70` (PR [#46](https://github.com/vasanthgajavelly5-sys/Lirune/pull/46) merged from `feature/ios-support` `a8b032f`)

---

## A. Executive Release Summary

| Platform | Target Version | Distribution Channel | Outcome | Notes |
|---|---:|---|---|---|
| **Windows Desktop** | **`6.1.1`** | GitHub Release [`v6.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1) & https://lirune-reader.web.app | **PUBLISHED & LIVE VERIFIED** | Unsigned NSIS EXE (`NotSigned`) explicitly disclosed with SmartScreen notice & SHA-256 verification. Not submitted to Microsoft Store. |
| **Android** | **`5.1.1`** (`versionCode 15`) | GitHub Release [`android-v5.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1) & https://lirune-reader.web.app | **PUBLISHED & LIVE VERIFIED** | GitHub Direct APK only (No Google Play). V2 signed matching `v5.1.0`; `5.1.0 -> 5.1.1` in-place upgrade verified live. |
| **iOS / iPadOS** | **`5.1.0`** (Unchanged) | **None / Paused** | **`iOS: PAUSED`** | **iOS: PAUSED — device-distribution signing credentials unavailable. Existing implementation preserved. No new iOS release in this cycle.** |

---

## B. iOS Park Statement

In strict accordance with Phase 15 scope:
- No Apple Distribution certificate or provisioning profile was fabricated, requested, or bypassed.
- No fake or unsigned `.ipa` was built or published, and no Apple App Store submission was attempted.
- Existing iOS implementation and `5.1.0` configuration remain preserved in the repository (`mobile/app/(tabs)/about.tsx` & `settings.tsx` preserve `5.1.0` when `Platform.OS === 'ios'`).
- Historical CI reference: `iOS Build` run `47653328836` on `15a47f8` completed with `iOS Simulator Release Build & Launch` = **success**, `iOS Simulator Debug & Device Build` = **success**, and `iOS Simulator Interactive XCUITest (iPhone & iPad)` = **failure**. Physical iOS devices and new interactive iOS release tests remain **`NOT TESTED` / `PAUSED`**.

---

## C. Version Upgrade Inventory

Full file-by-file inventory recorded in [`NEXT_RELEASE_VERSION_MAP.md`](./NEXT_RELEASE_VERSION_MAP.md):
- **Windows:** `package.json` (`6.1.1`), `package-lock.json` (`6.1.1`), `Launch-Lirune.bat` (`v6.1.1`), `test/hardening.test.js`, `test/archive-import.test.js`, `THIRD_PARTY_NOTICES.md`, `licenses/THIRD_PARTY_NOTICES.md`, `js/legalNoticesData.js`, `release/compliance/lirune-windows-sbom.spdx.json` (`6.1.1`), `release/compliance/lirune-sbom.spdx.json` (`6.1.1+android-5.1.1`).
- **Android:** `mobile/package.json` (`5.1.1`), `mobile/package-lock.json` (`5.1.1`), `mobile/app.json` (`version: 5.1.1`, `android.versionCode: 15`), `mobile/android/app/build.gradle` (`versionName "5.1.1"`, `versionCode 15` via `expo prebuild --clean --platform android`), `mobile/app/(tabs)/about.tsx`, `mobile/app/(tabs)/settings.tsx`, `mobile/services/compliance/thirdPartyNotices.ts`, `release/compliance/lirune-android-sbom.spdx.json` (`5.1.1`).
- **iOS (Preserved):** `mobile/app.json` iOS block preserved at `5.1.0`, `release/compliance/lirune-ios-sbom.spdx.json` preserved at `5.1.0`.

---

## D. Build Artifacts & Exact SHA-256 Checksums

Complete manifest recorded in [`FINAL_RELEASE_ARTIFACT_MANIFEST.md`](./FINAL_RELEASE_ARTIFACT_MANIFEST.md):

| Artifact | Release Tag | Size (Bytes) | SHA-256 Checksum |
|---|---|---:|---|
| `Lirune.Reader-6.1.1-Setup.exe` | `v6.1.1` | `127,705,082` | `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1` |
| `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `v6.1.1` | `2,326,245` | `db0b5a1b5d9101badab49f27757414f366149252dd99b6f0ccc2c15c2727fae7` |
| `lirune-windows-sbom.spdx.json` | `v6.1.1` | `253,747` | `ea05e7089371bac388a8a809d91d1e4be4d445c1fc92d4d8637f72d3a5b50b3a` |
| `Lirune-Reader-v5.1.1-release.apk` (and `app-release.apk`) | `android-v5.1.1` | `69,679,872` | `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a` |
| `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `android-v5.1.1` | `2,565,791` | `0f0269391bd68b1d71913f87fc07a2c3682972b43585b667d29beb1e4ab29d05` |
| `lirune-android-sbom.spdx.json` | `android-v5.1.1` | `685,357` | `a794a4c990a311e0280e73bebdf4cf76433b5c4c2ea7b63f17664ec68a6ca428` |
| `THIRD_PARTY_NOTICES.md` (both releases) | `v6.1.1` / `android-v5.1.1` | `5,826` | `03bc33d112105757f781591541330ab72b5eba1c0572fa89f37254a4bb545d35` |

- **Windows Signing Status:** Authenticode `NotSigned`.
- **Android V2 Signing Certificate:** `CN=Lirune Reader Release, OU=Android`, RSA 4096, cert SHA-256 `ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1` (verified identical to `android-v5.1.0`).

---

## E. Local Automated Verification Results

### Windows Desktop (`6.1.1`)
- `npm run lint` (`60` scripts, `17` modules): **PASS**
- `npm run check:types`: **PASS**
- `npm run check:modernization`: **PASS** (`0` acknowledged findings)
- `npm run validate:formats`: **PASS** (`50` Primary, `7` Extended, `5` Partial, `3` Container, `100%` parity)
- `node scripts/audit-prod.js`: **PASS** (`0` production high/critical)
- `npm audit --omit=dev`: **PASS** (`found 0 vulnerabilities`)
- `npm test` (unit/integration): **PASS**
- `node --test test/unit/auto-scroll.test.js`: **PASS**
- `npm run test:e2e`: **PASS**
- `node test/e2e/format-e2e.mjs`: **PASS** (`13/13`)
- `node test/perf/benchmark.mjs`: **PASS** (Startup `871.4ms`, 10k-line median `226.1ms`, Detect `2.0ms`, Delta `0.00MB`)
- `npm run pack && npm run dist:win && npm run validate:release`: **PASS** (`app.asar`: `6,724` entries, `65` legal entries, `0` `pst` entries)
- `scripts/test-real-launcher.ps1`: **PASS** (`6/6`)

### Android (`5.1.1`, `versionCode 15`)
- `npm --prefix mobile run check:notices`: **PASS** (`61,057` chars)
- `npm --prefix mobile run check:pdfjs`: **PASS**
- `npm --prefix mobile run lint`: **PASS** (`0` errors, `15` warnings)
- `npm --prefix mobile run typecheck`: **PASS** (`0` errors)
- `npm --prefix mobile test`: **PASS** (`453/453` tests) + `autoScroll.test.ts` **PASS**
- `npm --prefix mobile audit --omit=dev --audit-level=high`: **PASS** (`found 0 vulnerabilities`)
- Gradle Release Build + `aapt dump badging`: **PASS** (`versionCode='15'`, `versionName='5.1.1'`, `sdkVersion='24'`, `targetSdkVersion='36'`, `1,257` APK entries, `19` `assets/legal/*`, `0` `pst` entries)
- `node scripts/check-apk-offline.js` & `apksigner` V2 verification: **PASS** (`android.permission.INTERNET` absent)
- **Physical Android hardware:** **`NOT TESTED`** (validated via local & CI Android emulators).

---

## F. Live Interactive Release Testing Summary

1. **Live Installed Windows `6.1.1` Lifecycle & UI QA (`scratch/win_live_phase10.mjs`):**
   - Silent-installed `Lirune Reader-6.1.1-Setup.exe`, launched installed app, verified About shows `6.1.1`, opened offline Legal Notices modal (`hasGpl: true`, `hasPst: false`), imported sample EPUB + TXT, filtered Library search (`visibleCards: 2`), ran real Auto-Scroll (`afterTop: 279.2`, `pausedTop: 279.2`, `stoppedStatus: inactive`, `hasReadAloud: true`), verified responsive viewports (`1920x1080`, `1440x900`, `1366x768`, `800x600`, `0` overflow), cold-relaunched installed EXE and verified full persistence (`theme: dark`, `fontSize: 22`, `progress: 3`, `ver: 6.1.1`, `annCount: 2`), visually inspected screenshots, and verified silent uninstallation (`existsAfterUninstall = false`).
2. **Live Android `5.1.0 -> 5.1.1` Upgrade & Emulator Lifecycle (`scratch/android_phase11_upgrade_and_qa.mjs` & `mobile/scripts/test_android_e2e_lifecycle.ps1`):**
   - Installed published GitHub `v5.1.0` (`versionCode 14`) APK on `lirune_test_avd`, ingested `qa_sample.epub`, ran **in-place upgrade (`adb install -r`)** to `5.1.1` (`versionCode 15`), verified preserved `Android QA Sample`, inspected `About -> Version 5.1.1 (Android)` and `Third-Party Legal Notices` (`0` `pst-parser`), verified Phone Landscape and Tablet (`1600x2560`) Landscape Reader views via screenshots with `0` `FATAL EXCEPTION` in `logcat`, and passed `12/12` `test_android_e2e_lifecycle.ps1` lifecycle tests (fresh install, launch, navigation, background/resume, `-r` upgrade, uninstall, clean reinstall).

---

## G. GitHub CI/CD Verification Status

All workflows verified on release commit `a8b032fac148f0e26ab634feeafde594c79c3bf7` (PR `#46`) and post-merge `main`:
- **`Mandatory Release Gate & Validation Pipeline` (`47661088905`):** **`success`**
  - `Stage 1-3 — Source, Modernization & Security Gate`: `success` (`1m4s`)
  - `Stage 4-7, 9-11 — Windows Tests, Build, BAT & Install Lifecycle`: `success` (`3m37s`)
  - `Stage 4-5, 8 — Android Automated Suite & Release Build`: `success` (`13m23s`)
  - `Stage 12 — Mandatory Release Acceptance Gate`: `success` (`14s`) — SLSA attestation https://github.com/vasanthgajavelly5-sys/Lirune/attestations/77117494
- **`Security, Lint & CI Gate` (`47661088986`):** **`success`** (`Mobile Validation`, `Desktop Validation`, `Android Debug APK Build`)
- **`CodeQL Analysis`:** `47661088810` (PR `#46`) & `47663300726` (`main`): **`success`**
- **`Gitleaks Secret Scan`:** `47661088882` (PR `#46`) & `47663300720` (`main`): **`success`**
- **`Dependency Review` (`47661088820`):** **`success`**
- **`Release Integrity & Checksums`:** `47663484691` (`v6.1.1`) & `47663428907` (`android-v5.1.1`): **`success`**
- **`Notify Website of Stable Release`:** `47663484623` (`v6.1.1`) & `47663428913` (`android-v5.1.1`): **`success`**

---

## H. GitHub Security / Bot Alerts Final Status

Full audit in [`FINAL_GITHUB_SECURITY_STATUS.md`](./FINAL_GITHUB_SECURITY_STATUS.md):
- **Secret Scanning (Open on `main`):** **`0`**
- **CodeQL Scanning (Open on `main`):** **`0`** (`#93` and `#94` automatically resolved upon merging PR `#46`)
- **Dependabot Alerts (Open on `main`):** **`1` dev-only exception (`#72`)**:
  - `#71` & `#73` (`minimatch@11.0.10`): **CLOSED / FIXED** on `main`; Dependabot PRs `#43` & `#44` auto-closed.
  - `#72` (`glob@7.2.3`, medium, development): Dev-only `electron-builder -> @electron/asar@3.4.1 / rimraf@2.6.3` packaging dependency; zero runtime/shipped presence; `npm audit --omit=dev` = `0` vulnerabilities.

---

## I. Compliance & Licensing Readiness

Full audit in [`RELEASE_COMPLIANCE_MANIFEST.md`](./RELEASE_COMPLIANCE_MANIFEST.md):
- `pst-parser` completely removed in favor of pure-JS offline support (`0` `pst` entries verified in `app.asar` and `app-release.apk`).
- Offline `THIRD_PARTY_NOTICES.md` bundled and rendered cleanly in both Windows (`65` legal entries) and Android (`19` `assets/legal/*` entries) UIs.
- All SPDX 2.3 SBOMs (`lirune-windows-sbom.spdx.json`, `lirune-android-sbom.spdx.json`, `lirune-ios-sbom.spdx.json`, `lirune-sbom.spdx.json`) verified with **`NOASSERTION=0`**.
- GPL-3.0 Corresponding Source archives built cleanly and attached to both `v6.1.1` and `android-v5.1.1` GitHub Releases.

---

## J. Published GitHub Releases & Website Synchronization Evidence

1. **Published GitHub Releases:**
   - **Windows `v6.1.1` (Latest):** https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1 (`5` assets attached + `SHA256SUMS.txt`).
   - **Android `android-v5.1.1`:** https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1 (`6` assets attached + `SHA256SUMS.txt`).
2. **Website Synchronization & Firebase Hosting Deployment (`vasanthgajavelly5-sys/Lirune-Website`):**
   - Updated `scripts/sync-releases.mjs` (computes live asset `fileSize` in MB and clears stale `.appx` references when absent), `src/pages/downloads.astro` (adds explicit unsigned Windows `.exe` SmartScreen + SHA-256 verification notice), and `src/data/releases.json` highlights.
   - Executed local website validation: `9/9` `test:release-sync`, Astro build + `generate:sitemap`, `263/263` `test:site` route/SEO/sitemap checks.
   - Executed GitHub workflow `Synchronize Lirune Releases & Deploy` (`47663615334` = **`success`**) and direct authenticated Firebase Hosting deploy (`npx firebase-tools deploy --only hosting --non-interactive --project lirune-reader-1aa95` -> **`Deploy complete!`**) because `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` secret was not configured on the website repository (`continue-on-error: true` step skipped in CI).
3. **Post-Deployment Live Verification (https://lirune-reader.web.app):**
   - `verify-live.mjs`: HTTP `200` across all 15 static routes/assets (`/`, `/downloads`, `/changelog`, `/getting-started`, `/robots.txt`, `/sitemap.xml`, etc.) and `404` for unknown path, with `x-content-type-options: nosniff` and `x-frame-options: SAMEORIGIN`.
   - Live HTML check on `/` and `/downloads`: confirmed `6.1.1`, `5.1.1`, `121.8 MB`, `66.5 MB`, unsigned Windows notice, zero stale `6.1.0` / `5.1.0` installer links, and no new iOS release claim; visually inspected live desktop screenshots (`1440x900`).
   - **End-to-End Live Asset Re-Download Check:** Downloaded `Lirune.Reader-6.1.1-Setup.exe` (`127,705,082` bytes -> SHA-256 `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1`) and `Lirune-Reader-v5.1.1-release.apk` (`69,679,872` bytes -> SHA-256 `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a`) directly from live GitHub Release URLs displayed on `/downloads`; both matched `SHA256SUMS.txt` byte-for-byte.

---

## K. Residual Risks & Operational Notes

1. **Windows Authenticode Certificate (`NotSigned`):** Users running `Lirune.Reader-6.1.1-Setup.exe` from the web may encounter Microsoft Defender SmartScreen until an OV/EV code-signing certificate is provisioned. Disclosed on both GitHub Release notes and `https://lirune-reader.web.app/downloads`.
2. **GitHub Actions Secret for Future Automatic Website Deploys:** `vasanthgajavelly5-sys/Lirune-Website` lacks the `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` (and `LIRUNE_WEBSITE_DISPATCH_TOKEN` on `Lirune`) secret, so `Synchronize Lirune Releases & Deploy` updates git `releases.json` automatically but skips its Firebase step unless a service account secret is configured or Firebase CLI deploy is run manually (as completed in this release).
3. **Dependabot `#72` (`glob@7.2.3` dev-only):** Carried under `DEPENDENCY_POLICY.md` as an accepted build-tool exception inside `@electron/asar` until upstream `@electron/asar` migrates off `glob@7`.
4. **Mobile Headless Browser Window Min-Width Note:** Desktop Chrome `--headless --window-size=390,844` clips at Windows Chromium's ~500px minimum browser shell width; `/downloads` mobile CSS layout uses single-column `1fr` below `900px` with `word-break: break-all` and was verified in static route tests (`263/263`), though interactive phone-browser touch scrolling of the live site itself remains `NOT TESTED` beyond visual inspection of `live-home-desktop-1x.png` & `live-downloads-desktop.png`.
5. **iOS Remains Paused (`5.1.0`):** Re-enabling iOS device releases in a future cycle requires configuring Apple Distribution certificates and provisioning profiles and re-validating XCUITest flows on a macOS host.
