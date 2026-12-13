# Release Compliance Manifest — Lirune Reader

**Date:** 2026-12-13  
**Current Versions:** Windows `6.1.1` | Android `5.1.1` (`versionCode 16` local / `15` published) | iOS `5.1.0` (**PAUSED**)

## 1. Platform Compliance Matrix

| Compliance Area | Windows (`6.1.1`) | Android (`5.1.1`) | iOS (`5.1.0` — Paused) |
|---|---|---|---|
| **Original Source Provenance** | **PASS** | **PASS** | **PASS (Preserved)** |
| **SPDX 2.3 Dependency Inventory** | **PASS** (`lirune-windows-sbom.spdx.json`: `300` pkgs, `0 NOASSERTION`) | **PASS** (`lirune-android-sbom.spdx.json`: `805` pkgs, `0 NOASSERTION`) | **PASS** (`lirune-ios-sbom.spdx.json`: `910` pkgs, `0 NOASSERTION`) |
| **License Compatibility** | **PASS** (`pst-parser` absent, `pdf-lib@1.17.1` MIT noticed, `jszip@3.10.2` MIT selected, `libheif-js@1.23.5` LGPL-3.0 §3 combined under GPL-3.0) | **PASS** (`pst-parser` absent, `pdf-lib@1.17.1` MIT added to `gen-notices.js`, `jszip` MIT selected) | **PASS (Preserved)** |
| **Packaged Legal Assets** | **PASS** (`LICENSE`, `THIRD_PARTY_NOTICES.md`, `licenses/*` verified in `app.asar` & enforced in `validate-release.js`) | **PASS** (`20` `assets/legal/*` entries verified inside signed APK + `check:notices` PASS) | **PAUSED** |
| **GPL-3.0 §6 Corresponding Source** | **PASS** (`E426E7EB2343B2C91D9E18BAE7882870A8C5B52F8E98BDA170CBD33A03F10ECA`, `147` files) | **PASS** (`4B33617A82E53A7D501031120838AE7F0ECFA71DC4F494A181E0CE5B6D03019E`, `250` files) | **PAUSED** (`6B40531C...`, `253` files, unreleased) |
| **Security & Zero Telemetry** | **PASS** (`0` open Dependabot/CodeQL/Secret alerts, `0` npm vulns) | **PASS** (`INTERNET` stripped & verified on APK, `0` prod vulns) | **PASS (Preserved)** |
| **Public Website Legal Centralization** | **PASS Live** (`/legal`, `/legal/third-party-notices`, `/legal/licenses`, `/legal/privacy` HTTP 200 on `https://lirune-reader.web.app`) | **PASS Live** (About screen links cleanly to `/legal` & `/privacy`) | **PAUSED** |
| **Binary Code Signing** | **BLOCKED (`NotSigned` EXE/APPX)** — Pending external Authenticode cert / SignPath / Partner Center | **PASS Local V2 Signed (`ef68ec8a...`) / BLOCKED CI Secret** | **PAUSED** (Apple credentials unavailable) |
