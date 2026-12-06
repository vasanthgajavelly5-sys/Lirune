# Lirune Reader — Final Release Artifact Manifest (Phase 15)

**Release Date:** 2026-12-06  
**Merged Release Baseline:** `main` at `e403b70` (PR `#46` merge of `feature/ios-support` `a8b032f`)  
**SLSA Build Provenance Attestation (Release Gate `47661088905`):** https://github.com/vasanthgajavelly5-sys/Lirune/attestations/77117494

---

## 1. Windows Desktop `v6.1.1` Release Assets

- **GitHub Release:** https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1 (`Latest`)
- **Release Integrity Workflow:** `47663484691` (`success`)
- **Authenticode Signing Status:** `NotSigned` (unsigned direct NSIS installer; SmartScreen warning expected, mitigated with SHA-256 verification documentation)
- **ASAR Inspection (`dist/win-unpacked/resources/app.asar`):** `6,724` entries, `package.json` version `6.1.1`, `legal` files `65`, `pst` entries `0`

| Asset | Exact Filename | Size (Bytes) | SHA-256 Checksum | Download Verification |
|---|---|---:|---|---|
| **NSIS Installer** | `Lirune.Reader-6.1.1-Setup.exe` | `127,705,082` (`121.8 MB`) | `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1` | Live downloaded & verified |
| **Corresponding Source** | `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,326,245` (`146` files) | `db0b5a1b5d9101badab49f27757414f366149252dd99b6f0ccc2c15c2727fae7` | Uploaded to `v6.1.1` |
| **SPDX 2.3 SBOM** | `lirune-windows-sbom.spdx.json` | `253,747` (`307` pkgs / `0 NOASSERTION`) | `ea05e7089371bac388a8a809d91d1e4be4d445c1fc92d4d8637f72d3a5b50b3a` | Uploaded to `v6.1.1` |
| **Legal Notices** | `THIRD_PARTY_NOTICES.md` | `5,826` | `03bc33d112105757f781591541330ab72b5eba1c0572fa89f37254a4bb545d35` | Uploaded to `v6.1.1` |
| **Checksums File** | `SHA256SUMS.txt` | `400` | `d96bbe3c1083c846402d643005683e9ee9eee86b6608560be6e5048c5a25d028` | Live verified |

---

## 2. Android `android-v5.1.1` (`versionCode 15`) Release Assets

- **GitHub Release:** https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1 (**GitHub Only — No Google Play submission**)
- **Release Integrity Workflow:** `47663428907` (`success`)
- **Signing & Permissions:** V2 signed (`CN=Lirune Reader Release, OU=Android`, cert SHA-256 `ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`, matching `android-v5.1.0` for in-place upgrades); `android.permission.INTERNET` verified absent
- **APK Metadata & Inspection (`aapt`):** `package='com.lirune.reader'`, `versionCode='15'`, `versionName='5.1.1'`, `sdkVersion='24'`, `targetSdkVersion='36'`, `1,257` APK entries, `19` `assets/legal/*` files, `0` `pst` entries

| Asset | Exact Filename | Size (Bytes) | SHA-256 Checksum | Download Verification |
|---|---|---:|---|---|
| **Release APK (Primary)** | `Lirune-Reader-v5.1.1-release.apk` | `69,679,872` (`66.5 MB`) | `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a` | Live downloaded & verified |
| **Release APK (Alias)** | `app-release.apk` | `69,679,872` (`66.5 MB`) | `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a` | Uploaded to `android-v5.1.1` |
| **Corresponding Source** | `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,565,791` (`250` files) | `0f0269391bd68b1d71913f87fc07a2c3682972b43585b667d29beb1e4ab29d05` | Uploaded to `android-v5.1.1` |
| **SPDX 2.3 SBOM** | `lirune-android-sbom.spdx.json` | `685,357` (`801` pkgs / `0 NOASSERTION`) | `a794a4c990a311e0280e73bebdf4cf76433b5c4c2ea7b63f17664ec68a6ca428` | Uploaded to `android-v5.1.1` |
| **Legal Notices** | `THIRD_PARTY_NOTICES.md` | `5,826` | `03bc33d112105757f781591541330ab72b5eba1c0572fa89f37254a4bb545d35` | Uploaded to `android-v5.1.1` |
| **Checksums File** | `SHA256SUMS.txt` | `485` | `8213958fbe41f2455071cf966124091be7b1a1be1587db80e155ec213f1ee019` | Live verified |

---

## 3. iOS / iPadOS (`5.1.0` — Paused)

- **Status:** **`iOS: PAUSED` — device-distribution signing credentials unavailable. Existing implementation preserved. No new iOS release or store submission in this cycle.**
- **Preserved Historical Reference Artifacts:**
  - Local Corresponding Source bundle: `dist/corresponding-source/Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` (`2,569,152` bytes, `253` files, SHA-256 `954a6b6a90494295df9b91781dbc60a2ac00e216c8b57b98f2277aeb5c6eb34a`)
  - Preserved SPDX SBOM: `release/compliance/lirune-ios-sbom.spdx.json` (`906` packages, `0 NOASSERTION`)

---

## 4. Official Website Manifest & Live Deployment (`vasanthgajavelly5-sys/Lirune-Website`)

- **Website Repo Commit:** `master` synced at `f8855c1` (`244e422` + automated release-sync commit)
- **Live Hosting URL:** https://lirune-reader.web.app (Firebase Hosting project `lirune-reader-1aa95`, target `lirune`)
- **Live Verified Links:**
  - `/downloads` Windows Installer URL -> `https://github.com/vasanthgajavelly5-sys/Lirune/releases/download/v6.1.1/Lirune.Reader-6.1.1-Setup.exe` (`121.8 MB`)
  - `/downloads` Android APK URL -> `https://github.com/vasanthgajavelly5-sys/Lirune/releases/download/android-v5.1.1/Lirune-Reader-v5.1.1-release.apk` (`66.5 MB`)
