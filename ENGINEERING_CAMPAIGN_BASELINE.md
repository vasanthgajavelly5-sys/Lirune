# Lirune Reader — Engineering Campaign Baseline

**Baseline Timestamp:** 2026-12-13  
**Active Workspace:** `C:\lirune`  
**Website Workspace:** `C:\Users\vasanth\Lirune-Website`  
**Ponytail Configuration:** `ultra` (`C:\Users\vasanth\AppData\Roaming\ponytail\config.json` + `C:\lirune\.agents\rules\ponytail.md`)

---

## 1. Repository & Branch State

| Repository | Branch | HEAD Commit | Working Tree State | PR / Upstream Target |
|---|---|---|---|---|
| `vasanthgajavelly5-sys/Lirune` | `feat/resume-pdf-signing-legal-parity` | `c5d7234725bde0804d571b6a72b019561711ce8a` (`c5d7234`) | Clean except CRLF conversion notice on `Launch-Lirune.bat` | Open **PR `#50`** -> `main` (`mergeStateStatus: UNSTABLE`, CI running `Stage 4-5, 8`) |
| `vasanthgajavelly5-sys/Lirune-Website` | `master` | `fa2225a` | 4 legal `.astro` files (`src/pages/legal/{index,licenses,privacy,third-party-notices}.astro`) with `+1` trailing newline | Tracking `origin/master` |

### Recent Commits (`C:\lirune`)
- `c5d7234` Include all audit, release, security, and manifest docs inside primary deliverables archive
- `cd9b1c5` Freeze automatic iOS CI builds and simulator tests until re-enabled
- `305c134` Fix CodeQL URL host assertions in tests and allowlist inert SHA-256 digest in `.gitleaksignore`
- `d60a56f` Complete PDF signing, Direct Open, Queue filters, About redesign, Android short Cxx fix, and release/legal parity audits
- `4492eee` Fix Squirrel/glob #72 chain, harden JSON viewer, bump Android `versionCode 16`

---

## 2. Application Versions & Scope Boundaries

| Platform | Local Candidate Version | Live Published Version | Scope Status |
|---|---|---|---|
| **Windows Desktop** | `6.1.1` (`package.json`) | `6.1.1` (`v6.1.1`) | Active remediation, analysis, packaging & validation |
| **Android Mobile** | `5.1.1` (`versionCode 16`, `app.json` / `build.gradle`) | `5.1.1` (`versionCode 15`, `android-v5.1.1`) | Active remediation, analysis, signing CI setup & emulator QA |
| **iOS Mobile** | `5.1.0` (source preserved) | Unreleased | **FROZEN / PAUSED** per explicit user directive — `.github/workflows/ios-build.yml` restricted to `workflow_dispatch:`; zero iOS builds or tests executed |

---

## 3. System, Runtime & Installed Device State

- **Host Hardware & Memory Constraint:** Windows PC with `8.3 GB` total RAM (`0.87 GB` free at baseline) — requires lightweight tool execution and prohibits heavyweight Docker/Java analysis daemons.
- **Toolchain:** `Node v26.7.0`, `npm 11.19.0`, `gh` CLI authenticated, `adb` available, AVD `lirune_test_avd` configured (emulator stopped at baseline), `agy` CLI not on `PATH`, `actionlint` not installed.
- **Installed Windows App:** `%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe` (`FileVersion: 6.1.1`, `ProductVersion: 6.1.1.0`). No Microsoft Store MSIX/APPX package installed (`Get-AppxPackage "*Lirune*"` empty).
- **Local Release Candidates on Disk:**
  - `dist\Lirune Reader-6.1.1-Setup.exe`: `130,288,780` B, SHA-256 `8B375BAC1081E707DC078BBDDA8564A072DD31BBCA46B6EC469ABD0F77CC48AF` (`NotSigned`)
  - `dist\Lirune Reader-6.1.1-Setup.appx`: `176,920,264` B, SHA-256 `E2EFE846E8C8561A7120919140BB339237C8D2EE6997E408F55BB51313C4B80A` (`NotSigned`)
  - `mobile\android\app\build\outputs\apk\release\app-release.apk`: `70,289,059` B, SHA-256 `7F1AA3C6FBAD8D9D49414A3D8A897D251598EBAE0AA2F63087BB76F648B2E390` (V2 signed with local keystore `C:\Users\vasanth\.android\keystores\lirune-release.jks`, alias `lirune-release`, cert SHA-256 `EF:68:EC:8A:21:82:A7:87:0D:EB:C0:EC:EB:28:31:1A:75:8D:44:92:19:B8:4E:7A:98:33:37:9C:DE:E5:16:D1`)

---

## 4. Live GitHub Releases & Security Alert State

### Live Published Releases
- **`v6.1.1` (Windows):** `Lirune.Reader-6.1.1-Setup.exe` (`127,716,530` B, `533268b0642a4e44b75648619e2e6a77d4b9ff64d6d9e9187a47199869115ebe`), `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` (`2,328,227` B, `c537915e...`), `lirune-windows-sbom.spdx.json` (`244,629` B, `843096de...`), `SHA256SUMS.txt`, `THIRD_PARTY_NOTICES.md`.
- **`android-v5.1.1` (Android):** `Lirune-Reader-v5.1.1-release.apk` & `app-release.apk` (`69,691,948` B, `55bbf877bf1da1d882fd08dc3ae985c9360613b51e1102c5238eb13e93922484`), `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` (`2,568,279` B, `3866bd35...`), `lirune-android-sbom.spdx.json` (`685,357` B, `a794a4c9...`).
- **Live Website:** `https://lirune-reader.web.app` deployed from `fa2225a`.

### Open GitHub Security Alerts (`vasanthgajavelly5-sys/Lirune`)
- **Dependabot Alerts:** `0` open (`#72` resolved).
- **CodeQL Alerts:** `0` open.
- **Secret Scanning Alerts:** `0` open.

### PR `#50` CI Status on `c5d7234` (at baseline capture)
- **Passing:** `Stage 1-3` (`47s`), `Stage 4-7, 9-11 — Windows Tests, Build, BAT & Install Lifecycle` (`2m22s`), `Android Debug APK Build` (`8m36s`), `Desktop Validation` (`2m3s`), `Mobile Validation` (`1m39s`), `CodeQL` (`3s`), `CodeQL (JS/TS)` (`1m32s`), `Dependency Review` (`9s`), `Scan Secrets & Credentials` (`13s`).
- **In Progress:** `Stage 4-5, 8 — Android Automated Suite & Release Build` (Run `49087578625`).
- **iOS CI:** `0` jobs triggered (workflow frozen).
