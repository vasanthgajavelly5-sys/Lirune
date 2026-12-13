# Lirune Reader — Final Windows & Android Release Report

**Report Date:** 2026-12-13  
**Reader Repository:** `vasanthgajavelly5-sys/Lirune` (`C:\lirune`)  
**Website Repository:** `vasanthgajavelly5-sys/Lirune-Website` (`master` @ `fa2225a`, Live URL: https://lirune-reader.web.app)

## A. Resumed Features & Quality Verification

- **Desktop (`6.1.1`):**
  - Static & security gates: `check:modernization` (0 findings), `lint` (61 scripts, 17 modules), `check:types` (0 errors), `validate:formats` (50/7/5, 100% parity), `npm audit` (0 vulnerabilities), `audit:prod` (0 prod vulnerabilities), `validate:release` & `validate:release:store` (PASS, including mandatory ASAR `LICENSE` / `THIRD_PARTY_NOTICES.md` / `MIT-pdf-lib.txt` verification).
  - Unit/Integration & E2E: `157/157` PASS, `9/9` real Electron CDP E2E PASS, `6/6` NSIS install/BAT/upgrade/uninstall lifecycle PASS.
  - Installed Live GUI CDP Verification (`Lirune Reader.exe`): Verified welcome screen without empty search box across `1920x1080` / `1440x900` / `1366x768` / `800x600`, streamlined About screen (`03-about-desktop.png`), Direct Open (`43ms` cold / `8ms` warm JSON open, `0` DB records after restart), minimal `#reader-loading` (`Opening book...`), fixed flexbox `#pdf-sign-modal` (`05-pdf-sign-modal.png`, separate `pdf-lib` signed output preserving original hash), Import Queue `.btn-secondary` outline border & `Successfully Imported` filter (`06-import-queue-cancel.png`), and sanitized JSON rendering (`rawScriptTags: 0`).
- **Android (`5.1.1`, `versionCode 16`):**
  - Static & unit checks: `eslint` (0 errors, 14 warnings), `tsc --noEmit` (0 errors), `check:pdfjs` (PASS), `check:notices` (PASS, includes `pdf-lib@1.17.1`), `461/461` mobile unit/integration tests PASS.
  - Native Windows Build Fix & Signed Release APK: `mobile/plugins/withWindowsShortCxxPath.js` (`-DCMAKE_OBJECT_PATH_MAX=230` + `C:/.lcx`) resolves Ninja CMake 260-char failure (max path `228` chars); Gradle `:app:testDebugUnitTest :app:assembleRelease` succeeded cleanly (`app-release.apk`, `70,289,059` B, V2 signed with continuity cert `ef68ec8a...dee516d1`, `INTERNET`-free, `20` `assets/legal/*` entries).
  - Emulator Live & Lifecycle QA (`emulator-5554`): Verified upgrade install over installed app, About page (`04-about-page.png`), `PdfSigningModal` touch draw + page stepper + drag (`08-pdf-sign-drawn.png`), Folders Direct Open persistence isolation (`All, 2` unchanged after force-stop), tablet landscape rail (`10-tablet-landscape.png`), and `12/12` `test_android_e2e_lifecycle.ps1` PASS. Physical hardware: `NOT TESTED`.
- **iOS (`5.1.0`):** `iOS: PAUSED` — device-distribution signing credentials unavailable. Existing implementation preserved. No new iOS release in this cycle.

## B. Website, GitHub Security & External Publication Gates

- **Website (`https://lirune-reader.web.app`):** Published `/legal`, `/legal/third-party-notices`, `/legal/licenses`, `/legal/privacy`, `/features`, `/faq`, `/getting-started`, `/licenses`, and `/privacy` from `fa2225a`; `9/9` sync tests and `358/358` static route/asset checks PASS; Firebase CLI deploy to `lirune-reader-1aa95` verified live (19/19 HTTP 200). Automated CI deploy remains **BLOCKED** pending `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`.
- **GitHub Security Alerts:** `0` open Dependabot alerts, `0` open CodeQL alerts, `0` open secret-scanning alerts (`gh api` verified).
- **CI Hardening & Signing Gate:** `.github/workflows/release-gate.yml` now fails closed if `LIRUNE_ANDROID_KEYSTORE_BASE64` is absent on release runs and segregates `lirune-ci` builds as `android-ci-test-apk`. Published GitHub Releases (`v6.1.1`, `android-v5.1.1`) were **NOT** replaced because Windows `Setup.exe` / `Setup.appx` remain `NotSigned` (`LIRUNE_CODE_SIGNING_AUDIT.md`) and GitHub secrets are currently empty (`gh secret list` = `[]`).
