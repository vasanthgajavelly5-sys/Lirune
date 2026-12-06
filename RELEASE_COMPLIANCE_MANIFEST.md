# Release Compliance Manifest — Lirune Reader

**Date:** 2026-12-06  
**Branch / Scope:** `feature/ios-support`  
**Distributable Artifacts Inspected:**
- **Windows:** `dist/Lirune Reader-6.1.0-Setup.exe` (`127,830,886` B, SHA-256 `31357367DDA0490B1BA6B0106713148CE00D15DD59DC4E89FC21EB236A1B36AE`), `dist/win-unpacked/Lirune Reader.exe` (`250,417,152` B, SHA-256 `84F3284C6AA348A05C1DADB01063EF2861150E275A0A06185D969164788C74B0`), `dist/win-unpacked/resources/app.asar` (`6,776` entries)
- **Android:** `mobile/android/app/build/outputs/apk/release/app-release.apk` (`69,783,036` B, SHA-256 `72713A86D50A35E3B389CBA0D0A4CF318B20D97E19B4F1368F8814574229FFA4`, `1,238` APK entries, `25` `.so` libs per ABI `arm64-v8a` & `x86_64`)
- **iOS:** Expo CNG target (`com.lirune.reader`, v`5.1.0`, `supportsTablet: true`) built on `macos-26` (`Xcode 26.6`, Swift `6.3.3`) via `ios-build.yml` (`47635845121`: Simulator Debug + Release `LiruneReader.app` [`97,777,597` B, `192` files] + generic `iphoneos` build + `iPhone 16e` / `iPad Air 11-inch (M3)` Simulator launch screenshots) — device IPA not built due to unavailable Apple Distribution signing credentials

---

## 1. Platform Compliance Matrix (Phase 13.10)

| Compliance Area | Windows (`6.1.0`) | Android (`5.1.0`) | iOS (`5.1.0`) |
|---|---|---|---|
| **Original source provenance** | **PASS** | **PASS** | **PASS** |
| **Dependency inventory** | **PASS** (`release/compliance/lirune-sbom.spdx.json`) | **PASS** (`release/compliance/lirune-sbom.spdx.json`) | **PASS** (`release/compliance/lirune-sbom.spdx.json`) |
| **License compatibility** | **PARTIAL** (`pst-parser@0.0.7` lacks declared license; all other runtime deps GPL-3.0-compatible) | **PARTIAL** (`pst-parser@0.0.7` lacks declared license; all other runtime deps GPL-3.0-compatible) | **PARTIAL** (`pst-parser@0.0.7` lacks declared license; Gradle/CocoaPods native transitive trees only verified via Expo/CocoaPods on macOS) |
| **Asset redistribution rights** | **PASS** (100% original artwork + Public Domain 1913 Webster + verified PDF.js fonts; excludes upstream `pst-parser/*.json` fixture note) | **PASS** | **PASS** |
| **Native binary licensing** | **PASS** (Electron MIT/Chromium + WASM/Node deps accounted for) | **PASS** (RN/Hermes/Reanimated/Expo MIT/BSD `.so`s verified) | **PARTIAL** (Xcode/CocoaPods native binary archive only built on macOS runner; device IPA not signed/inspected) |
| **Required notices** | **PASS** (`LICENSE`, `THIRD_PARTY_NOTICES.md`, `licenses/**/*` packaged in `build.files`) | **PARTIAL** (`META-INF/androidx` + `okhttp3/NOTICE` + inline `pdfjs-dist` header present, but consolidated `THIRD_PARTY_NOTICES.md` file/screen is not yet surfaced inside APK runtime) | **UNVERIFIED** (consolidated `THIRD_PARTY_NOTICES.md` not yet wired into iOS app bundle resources / UI) |
| **Confidentiality review** | **PASS** (Note upstream `pst-parser/*.json` sample fixture presence in `app.asar` documented) | **PASS** (`app-release.apk` scan = 0 leaks) | **PASS** (Source scan clean) |
| **Privacy review** | **PASS** (Strict local CSP, zero telemetry) | **PASS** (`INTERNET` stripped & verified; minor `PRIVACY.md` typography phrasing note) | **PASS** (Hardened WebView policy, `ITSAppUsesNonExemptEncryption: false`) |
| **Release package audit** | **PASS** (`validate-release.js` + ASAR check) | **PASS** (`app-release.apk` ZIP & native `.so` audit clean) | **UNVERIFIED** (Device IPA not generated without signing identity; macOS Simulator `.app` CI artifact configured) |

---

## 2. Mandatory Gate Answer (Phase 13 Final Question)

> **"Can Lirune's current Windows, Android and iOS release artifacts be distributed through their intended channels without any known unresolved third-party code, asset, confidentiality or licensing issue?"**

- **Windows (`dist/Lirune Reader-6.1.0-Setup.exe`):** **NO / CONDITIONAL.** Technically clean, unsigned (SmartScreen prompt expected on Windows), and passes all functional & packaging checks with `licenses/**/*` included; **however, one known licensing/hygiene issue remains open**: bundled npm package `pst-parser@0.0.7` (`github.com/IJMacD/pst-parser`) has no declared open-source license (`NOASSERTION`) and ships upstream sample `.json` message files inside `app.asar`. Removing/replacing `pst-parser` (or obtaining explicit license confirmation from the upstream author) and hosting the tagged `GPL-3.0` Corresponding Source commit resolves the known technical compliance blockers, leaving only code-signing and formal trademark/legal review (`Lirune` brand clearance).
- **Android (`mobile/android/app/build/outputs/apk/release/app-release.apk`):** **NO / CONDITIONAL (GitHub direct distribution only).** Signed APK builds cleanly, removes `android.permission.INTERNET`, leaks zero test fixtures/secrets, and retains `MANAGE_EXTERNAL_STORAGE` intentionally for direct GitHub APK phone-folder browsing; **however, two items remain open**: (1) `mobile/package.json` includes the same unlicensed `pst-parser@0.0.7` dependency at runtime, and (2) while Apache-2.0 (`pdfjs-dist`, AndroidX) and OkHttp notices exist inside the APK, the consolidated `THIRD_PARTY_NOTICES.md` document should also be surfaced inside the Android APK assets / About screen before wide distribution, along with tagged GPL-3.0 Corresponding Source.
- **iOS (GitHub Release Launch Candidate):** **NO / BLOCKED for end-user device install, CONDITIONAL for developer Simulator `.app` preview.** iOS Simulator `.app` compiles and smoke-launches cleanly on Apple macOS CI, **but**: (1) end-user device distribution requires a valid Apple Distribution certificate, Ad Hoc / Enterprise / TestFlight provisioning profile, and signed `.ipa` (impossible on GitHub hosting alone without Apple Developer credentials), (2) shares `pst-parser@0.0.7` (`NOASSERTION`), and (3) consolidated `THIRD_PARTY_NOTICES.md` should be bundled into iOS app resources alongside Corresponding Source publication.

**Summary Overall Compliance:** Original code ownership **VERIFIED**; Third-party compliance **PARTIAL** (`pst-parser` + APK/IPA notice bundling); Asset licensing **PASS**; Native binary provenance **PASS**; Confidentiality **PASS**; Trademark/Branding **UNVERIFIED (Legal clearance required)**; Privacy **PASS**; Overall Distribution Compliance: **CONDITIONAL** (`pst-parser` resolution + Apple signing for iOS device + GPL-3.0 §5 tagged source correspondence required for clean release).
