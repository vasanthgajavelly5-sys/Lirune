# Corresponding Source & Reciprocal / Special License Report — Lirune Reader

**Date:** 2026-12-13  
**Project License:** `GPL-3.0-only` (`LICENSE`)

## 1. GPL-3.0 Corresponding Source Correspondence (`scripts/build-corresponding-source.js`)

| Platform Target | Version | Source Archive Filename | Verified Size & SHA-256 (Local Candidate) | Secrets Excluded? |
|---|---|---|---|---|
| **Windows Desktop** | **`6.1.1`** | `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,330,202` B (`147` files) / `E426E7EB2343B2C91D9E18BAE7882870A8C5B52F8E98BDA170CBD33A03F10ECA` | **Yes** |
| **Android** | **`5.1.1`** (`versionCode 16`) | `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,570,284` B (`250` files) / `4B33617A82E53A7D501031120838AE7F0ECFA71DC4F494A181E0CE5B6D03019E` | **Yes** |
| **iOS / iPadOS** | **`5.1.0`** (`PAUSED`) | `Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` | `2,573,645` B (`253` files) / `6B40531CE5204CF93A90D820D225DA24B9EC9B3541E9D74039D8C0D8A86A392A` | **Yes** |

*Published GitHub Releases `v6.1.1` and `android-v5.1.1` retain their corresponding-source bundles matching those published binaries (`db0b5a1b...` and `0f026939...`).*

## 2. Key Package License Selections & Reciprocal Obligations

- **`pdf-lib@1.17.1` (MIT):** Included in Desktop & Mobile `pdfSigning` modules; MIT notice preserved in `licenses/MIT-pdf-lib.txt`, Desktop `app.asar`, Android `assets/legal/licenses/MIT-pdf-lib.txt`, `mobile/services/compliance/thirdPartyNotices.ts`, and `https://lirune-reader.web.app/legal/third-party-notices`.
- **`jszip@3.10.2` (`MIT OR GPL-3.0-or-later`):** Elects the **MIT** prong across Windows, Android, and iOS; full upstream notice preserved in `licenses/MIT-or-GPL-3.0-jszip.md`.
- **`libheif-js@1.23.5` (LGPL-3.0, Windows Desktop only):** Unmodified upstream package inside `app.asar`; LGPL-3.0 §3 combined work notice + unmodified `LGPL-3.0-libheif-js.txt` & `LGPL-3.0-libheif-full.txt` preserved inside `app.asar` and published at `/legal/licenses`.
