# Release Compliance Manifest — Lirune Reader (Phase 16 Verified)

**Date:** 2026-12-06  
**Published Release Baseline:** `main` at `e403b70` (`v6.1.1` Windows & `android-v5.1.1` Android; **iOS PAUSED at `5.1.0`**)  
**Post-Release Hardening Baseline (`main`):** `@electron/asar` upgraded to `^4.3.4` (`glob@14.0.7`); published `v6.1.1` and `android-v5.1.1` binaries preserved intact.

**Distributable & Validated Artifacts:**
- **Published Windows (`6.1.1`):** `Lirune.Reader-6.1.1-Setup.exe` (`127,705,082` B, SHA-256 `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1`, `NotSigned`) + validation build verified cleanly with `@electron/asar@4.3.4` (`6,724` `app.asar` entries, `6.1.1`).
- **Published Android (`5.1.1`, `versionCode 15`):** `Lirune-Reader-v5.1.1-release.apk` (`69,679,872` B, SHA-256 `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a`, V2 signed `CN=Lirune Reader Release`, `android.permission.INTERNET` absent, `19` `assets/legal/*` notice files).
- **iOS (`5.1.0` — Paused):** Source & Podfile lockfile preserved cleanly; `lirune-ios-sbom.spdx.json` (`906` packages, `0 NOASSERTION`); **PAUSED** (Apple Distribution credentials unavailable; no new iOS release published).

---

## 1. Platform Compliance Matrix

| Compliance Area | Windows (`6.1.1`) | Android (`5.1.1`) | iOS (`5.1.0` — Paused) |
|---|---|---|---|
| **Original source provenance** | **PASS** | **PASS** | **PASS (Preserved)** |
| **Dependency inventory (SPDX 2.3)** | **PASS** (`lirune-windows-sbom.spdx.json`: `310` pkgs on `main`, `0 NOASSERTION`; `307` at `v6.1.1`) | **PASS** (`lirune-android-sbom.spdx.json`: `801` pkgs, `0 NOASSERTION`) | **PASS** (`lirune-ios-sbom.spdx.json`: `906` pkgs, `0 NOASSERTION`) |
| **License compatibility** | **PASS** (`pst-parser` removed; pure-JS parser compliant with GPL-3.0; `libheif-js` LGPL-3.0 §3 combined under GPL-3.0) | **PASS** (`pst-parser` removed; `jszip` MIT selected) | **PASS** (JS dependencies clean; paused for signing) |
| **Asset redistribution rights** | **PASS** (100% original artwork + Public Domain 1913 Webster + Foxit/Liberation/Adobe CMap notices) | **PASS** | **PASS (Preserved)** |
| **Native binary / build tooling security** | **PASS Runtime / PARTIAL Dev** (`0` runtime vulns; active `@electron/asar@4.3.4` fixed to `glob@14.0.7`; dormant optional `rimraf@2.6.3` / `glob@7.2.3` #72 open upstream) | **PASS** (`0` runtime vulns; `0` secrets) | **PAUSED** (No signed `.ipa` built without Apple credentials) |
| **Required offline notices** | **PASS** (`LICENSE`, `THIRD_PARTY_NOTICES.md`, `licenses/**/*` bundled; live Legal modal verified) | **PASS** (`19` `assets/legal/*` bundled, `check:notices` PASS; live Legal Notices screen verified) | **PAUSED** (Bundled in shared `mobile/` notice registry) |
| **GPL-3.0 §6 Corresponding Source** | **PASS** (`Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` published on `v6.1.1`, `db0b5a1b...`) | **PASS** (`Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` published on `android-v5.1.1`, `0f026939...`) | **N/A (Paused, no release)** |
| **Confidentiality & Privacy review** | **PASS** (`0` secrets, strict local CSP, zero telemetry) | **PASS** (`INTERNET` stripped & verified; `0` leaks) | **PASS (Preserved)** |
| **Branding / Trademark Clearance** | **UNVERIFIED (Formal legal review outside engineering scope)** | **UNVERIFIED (Formal legal review outside engineering scope)** | **PAUSED** |

---

## 2. Phase 16 Compliance Determination

- **Windows (`v6.1.1`) & Android (`android-v5.1.1`):** **COMPLIANT & PUBLISHED.** Live downloaded installers and corresponding source bundles match their published SHA-256 digests cleanly, offline notices and `0 NOASSERTION` SPDX SBOMs are intact, Windows `NotSigned` Authenticode status is prominently disclosed on GitHub Releases and https://lirune-reader.web.app/downloads, and `0` runtime/shipped dependency vulnerabilities exist.
- **Residual Open Engineering / Legal Items:** (1) Dependabot `#72` dormant `temp@0.9.4 -> rimraf@2.6.3 -> glob@7.2.3` remains open upstream in `electron-builder@26.18.1`; (2) Website automated GitHub Actions deployment awaits `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`; (3) Formal trademark legal review remains external; (4) `iOS` remains paused at `5.1.0`.
