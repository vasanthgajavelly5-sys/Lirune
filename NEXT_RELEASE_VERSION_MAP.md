# Lirune Reader — Next Release Version Consistency Map

**Date:** 2026-12-13  
**Branch:** `feat/resume-pdf-signing-legal-parity` (PR [#50](https://github.com/vasanthgajavelly5-sys/Lirune/pull/50) -> `main`)  
**Release Scope:** Windows `6.1.1` & Android `5.1.1` (`versionCode 16` candidate vs `15` live on GitHub); **iOS PAUSED at `5.1.0`**

| Target Platform | Published Live Version | Current Candidate Version | Release Tag | Status |
|---|---|---|---|---|
| **Windows Desktop** | `6.1.1` (`Lirune.Reader-6.1.1-Setup.exe`) | **`6.1.1`** | `v6.1.1` | Candidate validated locally; `NotSigned` (awaiting Authenticode / Partner Center credentials) |
| **Android** | `5.1.1` (`versionCode 15`) | **`5.1.1`** (`versionCode 16`) | `android-v5.1.1` | Signed V2 with continuity key `EF:68:EC:8A...16:D1` (`manifest`/`app.json`/`build.gradle` @ `16`) |
| **iOS / iPadOS** | Unreleased | **`5.1.0` (unchanged)** | `—` | **PAUSED / FROZEN** — device signing unavailable; zero iOS builds/tests executed |

## Authoritative Version Locations

| File / Artifact | Field / Reference | Published Live | Current Candidate |
|---|---|---|---|
| `package.json` & `package-lock.json` | `.version` | `6.1.1` | `6.1.1` |
| `dist/Lirune Reader-6.1.1-Setup.exe` & `Lirune Reader.exe` | Electron `app.getVersion()` / NSIS installer | `6.1.1` | `6.1.1` (`FileVersion: 6.1.1`, `NotSigned`) |
| `dist/Lirune Reader-6.1.1-Setup.appx` | Store package identity (`Lirune.LiruneReader`) | `—` | `6.1.1.0` (`NotSigned`) |
| `js/settingsUI.js` (`renderAbout`) | Runtime `app.getVersion()` | `6.1.1` | `6.1.1` |
| `Launch-Lirune.bat` | Window title & CLI banners | `v6.1.1` | `v6.1.1` |
| `mobile/package.json` & `mobile/package-lock.json` | `.version` | `5.1.1` | `5.1.1` |
| `mobile/app.json` | `expo.version`, `expo.android.versionCode` | `5.1.1` / `15` | `5.1.1` / `16` |
| `mobile/android/app/build.gradle` | `versionName`, `versionCode` | `5.1.1` / `15` | `5.1.1` / `16` |
| `release/compliance/lirune-windows-sbom.spdx.json` | `versionInfo` / namespace | `6.1.1` | `6.1.1` |
| `release/compliance/lirune-android-sbom.spdx.json` | `versionInfo` / namespace | `5.1.1` | `5.1.1` (`versionCode 16` tree) |
| `release/compliance/lirune-ios-sbom.spdx.json` | `versionInfo` / namespace | `5.1.0` | `5.1.0` (frozen) |
| Website (`vasanthgajavelly5-sys/Lirune-Website`) | `src/data/releases.json` | Synced to `v6.1.1` & `android-v5.1.1` | Syncs automatically upon GitHub release replacement |
