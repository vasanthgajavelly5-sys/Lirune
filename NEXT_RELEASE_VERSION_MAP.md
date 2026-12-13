# Lirune Reader — Next Release Version Consistency Map

**Date:** 2026-12-13  
**Branch:** `feat/resume-pdf-signing-legal-parity` (PR [#50](https://github.com/vasanthgajavelly5-sys/Lirune/pull/50) -> `main`)  
**Release Scope:** Windows `6.1.1` & Android `5.1.2` (`versionCode 17`, advancing past verified live `android-v5.1.1` APK `versionCode 16`); **iOS PAUSED at `5.1.0`**

| Target Platform | Published Live Version | Current Candidate Version | Release Tag | Status |
|---|---|---|---|---|
| **Windows Desktop** | `6.1.1` (`Lirune.Reader-6.1.1-Setup.exe`) | **`6.1.1`** | `v6.1.1` | Fresh local build candidate; `NotSigned` (awaiting Authenticode / Partner Center credentials) |
| **Android** | `5.1.1` (`versionCode 16`, verified on `app-release.apk`) | **`5.1.2` (`versionCode 17`)** | `android-v5.1.2` (planned GitHub-only) | Signed V2 with continuity key `EF:68:EC:8A...16:D1` (`app.json` + `build.gradle` + `package.json` @ `5.1.2`/`17`) |
| **iOS / iPadOS** | Unreleased | **`5.1.0` (frozen/paused)** | `—` | **PAUSED / FROZEN** — device signing unavailable; zero iOS builds/tests executed |

## Authoritative Version Locations

| File / Artifact | Field / Reference | Published Live | Current Candidate |
|---|---|---|---|
| `package.json` & `package-lock.json` | `.version` | `6.1.1` | `6.1.1` |
| `dist/Lirune Reader-6.1.1-Setup.exe` & `Lirune Reader.exe` | Electron `app.getVersion()` / NSIS installer | `6.1.1` | `6.1.1` (`FileVersion: 6.1.1.0`, `NotSigned`) |
| `dist/Lirune Reader-6.1.1-Setup.appx` | Store package identity (`Lirune.LiruneReader`) | `—` | `6.1.1.0` (`NotSigned`) |
| `js/settingsUI.js` (`renderAbout`) | Runtime `app.getVersion()` | `6.1.1` | `6.1.1` |
| `Launch-Lirune.bat` | Window title & CLI banners | `v6.1.1` | `v6.1.1` |
| `mobile/package.json` & `mobile/package-lock.json` | `.version` | `5.1.1` | `5.1.2` |
| `mobile/app.json` | `expo.version`, `expo.android.versionCode` | `5.1.1` / `15` (tag) | `5.1.2` / `17` |
| `mobile/android/app/build.gradle` | `versionName`, `versionCode` | `5.1.1` / `16` (published APK) | `5.1.2` / `17` |
| `release/compliance/lirune-windows-sbom.spdx.json` | `versionInfo` / namespace | `6.1.1` | `6.1.1` |
| `release/compliance/lirune-android-sbom.spdx.json` | `versionInfo` / namespace | `5.1.1` | `5.1.2` (`versionCode 17` tree) |
| `release/compliance/lirune-ios-sbom.spdx.json` | `versionInfo` / namespace | `5.1.0` | `5.1.0` (frozen) |
| Website (`vasanthgajavelly5-sys/Lirune-Website`) | `src/data/releases.json` | Synced to `v6.1.1` & `android-v5.1.1` | Syncs when new GitHub Release is published |
