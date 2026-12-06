# Confidentiality & Code Provenance Review — Lirune Reader

**Date:** 2026-12-06  
**Scope Inspected:** Full Git history back to `8ddd57c`, working tree on `feature/ios-support`, Windows `dist/win-unpacked/resources/app.asar` & `Setup.exe`, Android `app-release.apk`, macOS CI `LiruneReader.app`, and generated Corresponding Source archives.

---

## 1. Secret Scanning, Keys & Credentials

- **GitHub Secret Scanning Alerts:** `0` open (`[]`).
- **Gitleaks CI (`gitleaks.yml`):** Executed cleanly on push and PR `#46` (`0` leaks).
- **Signing Material Separation:**
  - `.gitignore` excludes `*.pem`, `*.key`, `*.pfx`, `*.p12`, `*.jks`, `*.keystore`, `*.p8`, `*.mobileprovision`, `.env`, `.env.*`.
  - Android release signing keystore & passwords remain strictly outside Git in local `~/.gradle/gradle.properties` (and ephemeral generated `ci-release.keystore` in GitHub Actions, never archived or logged).
  - Corresponding source generator [`scripts/build-corresponding-source.js`](file:///c:/lirune/scripts/build-corresponding-source.js) explicitly filters out keystore, certificate, key, and `.env` patterns and reads tracked `git ls-files` only.

---

## 2. Proprietary / Personal / Test Data Screening

- **Employer/Client Code:** Zero proprietary corporate SDKs, internal API keys, employer copyright headers, or restricted files across `main.js`, `js/`, `mobile/`, or `plugins/`.
- **`pst-parser@0.0.7` Sample JSON Payloads Eliminated:** The 4 third-party sample email `.json` files (`message_2028A4.json`, `message_2097188.json`, `msg-2097188.json`, `out.json`) that previously entered Windows `app.asar` were permanently removed by uninstalling `pst-parser` in Phase 2.
- **Workspace Scratch & Artifact Hygiene:** Untracked local developer scratch files (`LIRUNE_ANDROID_ALL_CODE.md`, `Lirune-Reader-*.zip`, `dist/`, session scratch) are untracked and excluded from source archives and production builds (`validate-release.js` & binary inspection confirm `0` corpus books or secret files shipped).

**Verdict:** **PASS.** No confidential material, signing secrets, or unpermitted upstream test fixtures remain in source control or generated binaries.
