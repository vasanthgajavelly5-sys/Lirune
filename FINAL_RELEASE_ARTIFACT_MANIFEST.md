# Lirune Reader — Final Release Artifact Manifest

**Manifest Date:** 2026-12-13  
**Publication State:** Local Windows `6.1.1` and Android `5.1.1` (`versionCode 16`) release candidates built & live-verified. Existing GitHub Releases [`v6.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1) and [`android-v5.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1) remain **preserved / not replaced** pending external signing & CI secrets approval (`LIRUNE_CODE_SIGNING_AUDIT.md`).

## 1. Local Rebuilt & Verified Release Candidates (2026-12-13)

| Platform | Artifact | Size (Bytes) | Verified SHA-256 | Signing / Verification |
|---|---|---:|---|---|
| **Windows (`6.1.1`)** | `dist/Lirune Reader-6.1.1-Setup.exe` | `130,288,780` | `8B375BAC1081E707DC078BBDDA8564A072DD31BBCA46B6EC469ABD0F77CC48AF` | `NotSigned` (`validate:release` PASS, `6/6` lifecycle PASS, installed CDP GUI QA PASS) |
| **Windows Store (`6.1.1.0`)** | `dist/Lirune Reader-6.1.1-Setup.appx` | `176,920,264` | `E2EFE846E8C8561A7120919140BB339237C8D2EE6997E408F55BB51313C4B80A` | `NotSigned` (`validate:release:store` PASS, `Identity Name = Lirune.LiruneReader`, `Publisher = CN=65585C77-A179-46B9-B0CA-60D868923F03`) |
| **Windows Corresponding Source** | `dist/corresponding-source/Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,371,889` (`149` files) | `3CDB2D81ED866C89A740F4FDBFD8FB61556732ECC3511E25BF3855F4CC8630E9` | Secrets excluded |
| **Android (`5.1.1`, `versionCode 16`)** | `mobile/android/app/build/outputs/apk/release/app-release.apk` | `70,288,859` | `E0B12132A8D78041FE67DB17E8D3B315BB7774E391546B0F63E58E60C372D65E` | **V2 Signed** `CN=Lirune Reader Release, OU=Android` (`ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`), `INTERNET` absent, `20` `assets/legal/*` entries, emulator UI & lifecycle PASS (`0` fatal crashes) |
| **Android Corresponding Source** | `dist/corresponding-source/Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,596,118` (`254` files) | `08C20FA6C737CFD4463C16DCD3459C390495C6851CFCA49CC228AF932F1A0B0F` | Secrets & keystores excluded |
| **iOS (`5.1.0` — Paused)** | `dist/corresponding-source/Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` | `2,599,503` (`257` files) | `F7F54197E54E215484AC1EFDC5E9093C75ADE14F2F03643914EE2CD392D70346` | **`iOS: PAUSED`** — No IPA / App Store release |

## 2. Currently Published GitHub Releases (Verified Live via `gh release view`)

- **Windows (`v6.1.1`):** `Lirune.Reader-6.1.1-Setup.exe` (`127,716,530` B, SHA-256 `533268B0642A4E44B75648619E2E6A77D4B9FF64D6D9E9187A47199869115EBE`, `NotSigned`) + `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` (`2,328,227` B, `C537915E...`) + `lirune-windows-sbom.spdx.json` (`244,629` B, `843096DE...`)
- **Android (`android-v5.1.1`, `versionCode 15`):** `Lirune-Reader-v5.1.1-release.apk` & `app-release.apk` (`69,691,948` B, SHA-256 `55BBF877BF1DA1D882FD08DC3AE985C9360613B51E1102C5238EB13E93922484`, V2 cert `EF:68:EC:8A...E5:16:D1`) + `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` (`2,568,279` B, `3866BD35...`) + `lirune-android-sbom.spdx.json` (`685,357` B, `A794A4C9...`)
- **Live Website (`https://lirune-reader.web.app`):** Deployed via Firebase CLI from `vasanthgajavelly5-sys/Lirune-Website` @ `fa2225a` (`/legal*`, `/privacy`, `/features`, `/faq`, `/getting-started`). Automated CI deploy awaits `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`.
