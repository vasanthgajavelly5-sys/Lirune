# Lirune Reader — Final Release Artifact Manifest (Phase 16 Verified)

**Release Date:** 2026-12-06  
**Published Release Baseline:** `main` at `e403b70` (`v6.1.1` Windows & `android-v5.1.1` Android — **preserved unchanged in Phase 16**)  
**SLSA Build Provenance Attestation (Release Gate `47661088905`):** https://github.com/vasanthgajavelly5-sys/Lirune/attestations/77117494

---

## 1. Windows Desktop `v6.1.1` Published Release Assets (Revalidated Live in Phase 16)

- **GitHub Release:** https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1 (`Latest`)
- **Release Integrity Workflow:** [`47663484691`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47663484691) (`success`)
- **Authenticode Signing Status:** `NotSigned` (re-verified live via `Get-AuthenticodeSignature` on Phase 16 downloaded binary)
- **Live Website Download Link Match (`https://lirune-reader.web.app/downloads`):** Verified exact URL & SHA-256 match (`HTTP 200`)

| Asset | Exact Filename | Size (Bytes) | Live Downloaded SHA-256 Checksum | Phase 16 Revalidation |
|---|---|---:|---|---|
| **NSIS Installer** | `Lirune.Reader-6.1.1-Setup.exe` | `127,705,082` (`121.8 MB`) | `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1` | **EXACT MATCH** (`NotSigned`) |
| **Corresponding Source** | `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,326,245` (`146` files) | `db0b5a1b5d9101badab49f27757414f366149252dd99b6f0ccc2c15c2727fae7` | **EXACT MATCH** |
| **SPDX 2.3 SBOM (at release `v6.1.1`)** | `lirune-windows-sbom.spdx.json` | `253,747` (`307` pkgs / `0 NOASSERTION`) | `ea05e7089371bac388a8a809d91d1e4be4d445c1fc92d4d8637f72d3a5b50b3a` | Published at release (post-release `main` SBOM updated to `310` pkgs for `@electron/asar@4.3.4`, `0 NOASSERTION`) |
| **Legal Notices** | `THIRD_PARTY_NOTICES.md` | `5,826` | `03bc33d112105757f781591541330ab72b5eba1c0572fa89f37254a4bb545d35` | Published |
| **Checksums File** | `SHA256SUMS.txt` | `400` | `d96bbe3c1083c846402d643005683e9ee9eee86b6608560be6e5048c5a25d028` | Published |

---

## 2. Android `android-v5.1.1` (`versionCode 15`) Published Release Assets (Revalidated Live in Phase 16)

- **GitHub Release:** https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1 (**GitHub Direct Only — No Google Play submission**)
- **Release Integrity Workflow:** [`47663428907`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47663428907) (`success`)
- **Signing & Permissions (Re-verified on Live Downloaded APK):** V2 signed (`CN=Lirune Reader Release, OU=Android`, cert SHA-256 `ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`); `android.permission.INTERNET` verified absent (`check-apk-offline.js` pass); `aapt dump badging` reports `package='com.lirune.reader'`, `versionCode='15'`, `versionName='5.1.1'`, `sdkVersion='24'`, `targetSdkVersion='36'`.
- **Live Website Download Link Match (`https://lirune-reader.web.app/downloads`):** Verified exact URL & SHA-256 match (`HTTP 200`).

| Asset | Exact Filename | Size (Bytes) | Live Downloaded SHA-256 Checksum | Phase 16 Revalidation |
|---|---|---:|---|---|
| **Release APK (Primary)** | `Lirune-Reader-v5.1.1-release.apk` | `69,679,872` (`66.5 MB`) | `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a` | **EXACT MATCH** (`vCode 15`, V2 signed, offline) |
| **Release APK (Alias)** | `app-release.apk` | `69,679,872` (`66.5 MB`) | `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a` | Published |
| **Corresponding Source** | `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,565,791` (`250` files) | `0f0269391bd68b1d71913f87fc07a2c3682972b43585b667d29beb1e4ab29d05` | **EXACT MATCH** |
| **SPDX 2.3 SBOM** | `lirune-android-sbom.spdx.json` | `685,357` (`801` pkgs / `0 NOASSERTION`) | `a794a4c990a311e0280e73bebdf4cf76433b5c4c2ea7b63f17664ec68a6ca428` | Published |
| **Legal Notices** | `THIRD_PARTY_NOTICES.md` | `5,826` | `03bc33d112105757f781591541330ab72b5eba1c0572fa89f37254a4bb545d35` | Published |
| **Checksums File** | `SHA256SUMS.txt` | `485` | `8213958fbe41f2455071cf966124091be7b1a1be1587db80e155ec213f1ee019` | Published |

---

## 3. iOS / iPadOS (`5.1.0` — Paused)

- **Status:** **`iOS: PAUSED` — device-distribution signing credentials unavailable. Existing implementation preserved. No new iOS release or store submission in this cycle.**
- **Reference Artifacts:** `release/compliance/lirune-ios-sbom.spdx.json` (`906` packages, `0 NOASSERTION`); local source bundle `Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` (`2,569,152` bytes, SHA-256 `954a6b6a90494295df9b91781dbc60a2ac00e216c8b57b98f2277aeb5c6eb34a`).

---

## 4. Official Website & Primary Deliverables Archive

- **Live Website (https://lirune-reader.web.app):** Deployed manually via Firebase CLI to `lirune-reader-1aa95`; automated GitHub deployment at `58f04a35cc7f3585a711758a69f8922a2e44db20` is **BLOCKED** pending `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` (see [`WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md`](./WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md)).
- **Primary Deliverables Archive:** Tracked & validated in [`PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md`](./PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md).
