# Corresponding Source & Reciprocal / Special License Report — Lirune Reader

**Date:** 2026-12-13  
**Project License:** `GPL-3.0-only` (`LICENSE`)

## 1. GPL-3.0 Corresponding Source Correspondence (`scripts/build-corresponding-source.js`)

| Platform Target | Version | Source Archive Filename | Verified Size & SHA-256 (Local Candidate) | Secrets Excluded? |
|---|---|---|---|---|
| **Windows Desktop** | **`6.1.1`** | `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,371,889` B (`149` files) / `3CDB2D81ED866C89A740F4FDBFD8FB61556732ECC3511E25BF3855F4CC8630E9` | **Yes** |
| **Android** | **`5.1.1`** (`versionCode 16`) | `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,596,118` B (`254` files) / `08C20FA6C737CFD4463C16DCD3459C390495C6851CFCA49CC228AF932F1A0B0F` | **Yes** |
| **iOS / iPadOS** | **`5.1.0`** (`PAUSED`) | `Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` | `2,599,503` B (`257` files) / `F7F54197E54E215484AC1EFDC5E9093C75ADE14F2F03643914EE2CD392D70346` | **Yes** |

*Published GitHub Releases `v6.1.1` and `android-v5.1.1` currently carry `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` (`2,328,227` B, `C537915E...`) and `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` (`2,568,279` B, `3866BD35...`).*

## 2. Key Package License Selections & Reciprocal Obligations

- **`pdf-lib@1.17.1` (MIT):** Included in Desktop & Mobile `pdfSigning` modules; MIT notice preserved in `licenses/MIT-pdf-lib.txt`, Desktop `app.asar`, Android `assets/legal/licenses/MIT-pdf-lib.txt`, `mobile/services/compliance/thirdPartyNotices.ts`, and `https://lirune-reader.web.app/legal/third-party-notices`.
- **`jszip@3.10.2` (`MIT OR GPL-3.0-or-later`):** Elects the **MIT** prong across Windows, Android, and iOS; full upstream notice preserved in `licenses/MIT-or-GPL-3.0-jszip.md`.
- **`libheif-js@1.23.5` (LGPL-3.0, Windows Desktop only):** Unmodified upstream package inside `app.asar`; LGPL-3.0 §3 combined work notice + unmodified `LGPL-3.0-libheif-js.txt` & `LGPL-3.0-libheif-full.txt` preserved inside `app.asar` and published at `/legal/licenses`.
