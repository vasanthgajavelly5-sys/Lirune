# Lirune Reader — Final Release Artifact Manifest

**Manifest Date:** 2026-12-13  
**Publication State:** Local Windows `6.1.1` and Android `5.1.1` (`versionCode 16`) release candidates built & live-verified. Existing GitHub Releases [`v6.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1) and [`android-v5.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1) remain **preserved / not replaced** pending external signing & CI secrets approval (`LIRUNE_CODE_SIGNING_AUDIT.md`).

## 1. Local Rebuilt & Verified Release Candidates (2026-12-13)

| Platform | Artifact | Size (Bytes) | Verified SHA-256 | Signing / Verification |
|---|---|---:|---|---|
| **Windows (`6.1.1`)** | `dist/Lirune Reader-6.1.1-Setup.exe` | `130,288,780` | `8B375BAC1081E707DC078BBDDA8564A072DD31BBCA46B6EC469ABD0F77CC48AF` | `NotSigned` (`validate:release` PASS, `6/6` lifecycle PASS, installed CDP GUI QA PASS) |
| **Windows Store (`6.1.1.0`)** | `dist/Lirune Reader-6.1.1-Setup.appx` | `176,920,264` | `E2EFE846E8C8561A7120919140BB339237C8D2EE6997E408F55BB51313C4B80A` | `NotSigned` (`validate:release:store` PASS, `Identity Name = Lirune.LiruneReader`, `Publisher = CN=65585C77-A179-46B9-B0CA-60D868923F03`) |
| **Windows Corresponding Source** | `dist/corresponding-source/Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,330,202` (`147` files) | `E426E7EB2343B2C91D9E18BAE7882870A8C5B52F8E98BDA170CBD33A03F10ECA` | Secrets excluded |
| **Android (`5.1.1`, `versionCode 16`)** | `mobile/android/app/build/outputs/apk/release/app-release.apk` | `70,289,059` | `7F1AA3C6FBAD8D9D49414A3D8A897D251598EBAE0AA2F63087BB76F648B2E390` | **V2 Signed** `CN=Lirune Reader Release, OU=Android` (`ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`), `INTERNET` absent, `20` `assets/legal/*` entries, `12/12` emulator lifecycle PASS |
| **Android Corresponding Source** | `dist/corresponding-source/Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,570,284` (`250` files) | `4B33617A82E53A7D501031120838AE7F0ECFA71DC4F494A181E0CE5B6D03019E` | Secrets & keystores excluded |
| **iOS (`5.1.0` — Paused)** | `dist/corresponding-source/Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` | `2,573,645` (`253` files) | `6B40531CE5204CF93A90D820D225DA24B9EC9B3541E9D74039D8C0D8A86A392A` | **`iOS: PAUSED`** — No IPA / App Store release |

## 2. Currently Published GitHub Releases (Unchanged)

- **Windows (`v6.1.1`):** `Lirune.Reader-6.1.1-Setup.exe` (`127,705,082` B, SHA-256 `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1`, `NotSigned`) + `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` (`db0b5a1b...`)
- **Android (`android-v5.1.1`, `versionCode 15`):** `Lirune-Reader-v5.1.1-release.apk` (`69,679,872` B, SHA-256 `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a`, V2 cert `ef68ec8a...dee516d1`) + `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` (`0f026939...`)
- **Live Website (`https://lirune-reader.web.app`):** Deployed via Firebase CLI from `vasanthgajavelly5-sys/Lirune-Website` @ `fa2225a` (`/legal*`, `/privacy`, `/features`, `/faq`, `/getting-started`, 19/19 live routes HTTP 200). Automated CI deploy awaits `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`.
