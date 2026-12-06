# Release Compliance Manifest — Lirune Reader (Phase 15 Final)

**Date:** 2026-12-06  
**Branch / Release Baseline:** `main` at `e403b70` (`v6.1.1` Windows & `android-v5.1.1` Android; **iOS PAUSED at `5.1.0`**)  
**Distributable Artifacts Verified:**
- **Windows (`6.1.1`):** `Lirune.Reader-6.1.1-Setup.exe` (`127,705,082` B, SHA-256 `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1`), `app.asar` (`6,724` entries, `65` legal entries, `0` `pst` entries)
- **Android (`5.1.1`, `versionCode 15`):** `Lirune-Reader-v5.1.1-release.apk` (`69,679,872` B, SHA-256 `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a`, `1,257` APK entries, `19` `assets/legal/*` notice files, `0` `pst` entries, `INTERNET` stripped)
- **iOS (`5.1.0` — Paused):** Source & Podfile configuration preserved cleanly; `lirune-ios-sbom.spdx.json` (`906` packages, `0 NOASSERTION`); **PAUSED** (no Apple Distribution signing certificate / provisioning profile; no new iOS release published).

---

## 1. Platform Compliance Matrix (Phase 15 Verified)

| Compliance Area | Windows (`6.1.1`) | Android (`5.1.1`) | iOS (`5.1.0` — Paused) |
|---|---|---|---|
| **Original source provenance** | **PASS** | **PASS** | **PASS (Preserved)** |
| **Dependency inventory (SPDX 2.3)** | **PASS** (`lirune-windows-sbom.spdx.json`: `307` pkgs, `0 NOASSERTION`) | **PASS** (`lirune-android-sbom.spdx.json`: `801` pkgs, `0 NOASSERTION`) | **PASS** (`lirune-ios-sbom.spdx.json`: `906` pkgs, `0 NOASSERTION`) |
| **License compatibility** | **PASS** (`pst-parser` removed in `612a279`; pure-JS parser compliant with GPL-3.0) | **PASS** (`pst-parser` removed in `612a279`; pure-JS parser compliant with GPL-3.0) | **PASS** (JS dependency clean; paused for signing) |
| **Asset redistribution rights** | **PASS** (100% original artwork + Public Domain 1913 Webster + verified PDF.js fonts) | **PASS** | **PASS (Preserved)** |
| **Native binary licensing** | **PASS** (Electron MIT/Chromium + WASM/Node deps audited) | **PASS** (RN/Hermes/Reanimated/Expo MIT/BSD `.so`s audited) | **PAUSED** (No signed `.ipa` built without Apple credentials) |
| **Required offline notices** | **PASS** (`LICENSE`, `THIRD_PARTY_NOTICES.md`, `licenses/**/*` bundled; live Desktop Legal modal verified) | **PASS** (`19` `assets/legal/*` bundled, `check:notices` PASS; live Android Legal Notices screen verified) | **PAUSED** (Bundled in shared `mobile/` notice registry) |
| **GPL-3.0 §6 Corresponding Source** | **PASS** (`Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` published on `v6.1.1`) | **PASS** (`Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` published on `android-v5.1.1`) | **N/A (Paused, no release)** |
| **Confidentiality & Privacy review** | **PASS** (`0` secrets, strict local CSP, zero telemetry) | **PASS** (`INTERNET` stripped & verified; `0` leaks) | **PASS (Preserved)** |
| **Release package integrity** | **PASS** (`validate:release`, live install/uninstall verified; Authenticode `NotSigned` explicitly disclosed) | **PASS** (V2 signed matching `v5.1.0`; live upgrade `5.1.0 -> 5.1.1` verified) | **PAUSED** |

---

## 2. Phase 15 Distribution Compliance Determination

- **Windows (`v6.1.1` Direct GitHub Release & Website):** **COMPLIANT & PUBLISHED.** Previous blockers (`pst-parser` `NOASSERTION`, GPL-3.0 Corresponding Source hosting) are resolved. Unsigned Authenticode status (`NotSigned`) is explicitly documented on GitHub Release notes and `https://lirune-reader.web.app/downloads` with SHA-256 verification steps. No Microsoft Store submission of unsigned artifacts was performed.
- **Android (`android-v5.1.1` Direct GitHub Release & Website):** **COMPLIANT & PUBLISHED.** Signed V2 with `CN=Lirune Reader Release`, zero internet permissions verified, offline legal notices (`19` bundled files) verified on emulator, `0 NOASSERTION` SBOM and Corresponding Source ZIP attached to GitHub Release `android-v5.1.1`. Distributed via GitHub only; no Google Play submission.
- **iOS (`5.1.0`):** **PAUSED.** Device-distribution signing credentials unavailable; existing implementation preserved without version bump, fake IPA generation, or store submission.
