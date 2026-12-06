# Lirune Reader — Final Release Readiness Report (Phase 15 Updated)

**Report Date:** 2026-12-06  
**Repository:** `vasanthgajavelly5-sys/Lirune` (`C:\lirune`)  
**Published Release Merge Commit:** `main` at `e403b70` (PR `#46` merged from `feature/ios-support` `a8b032f`)  
**Stable Historical Baseline:** `main` at `8ddd57c` (`stable-baseline-2026-12-05`)  
**Release Versions Audited & Published:** Windows Desktop `6.1.1` (`v6.1.1`) | Android `5.1.1` (`android-v5.1.1`, `versionCode 15`) | iOS `5.1.0` (**PAUSED**)

---

## Section A — Executive Release Readiness Verdict

| Platform Target | Distribution Channel | Functional & CI QA | Security & Privacy | IP / License Compliance | Final Status |
|---|---|---|---|---|---|
| **Windows Desktop (`6.1.1`)** | GitHub Release (`v6.1.1`) & Official Website (`https://lirune-reader.web.app`) | **PASS** (CI `47661088905`, `13/13` format E2E, `9/9` desktop E2E, `6/6` real launcher, live NSIS install/uninstall QA) | **PASS** (`0` prod vulns, `0` CodeQL/Gitleaks alerts; `NotSigned` EXE disclosed with SHA-256) | **PASS** (`0 NOASSERTION` SPDX SBOM, offline Legal modal, `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` published) | **RELEASED & VERIFIED** |
| **Android (`5.1.1`, `versionCode 15`)** | GitHub Direct APK (`android-v5.1.1`) & Official Website (**NO Google Play Store**) | **PASS** (`453/453` tests, CI API 34 E2E `47661088905`, local `12/12` E2E lifecycle, live `5.1.0 -> 5.1.1` upgrade + tablet landscape QA) | **PASS** (`INTERNET` stripped & verified offline-only; V2 signed; `0` leaks) | **PASS** (`0 NOASSERTION` SPDX SBOM, `19` `assets/legal/*` verified live, Corresponding Source ZIP published) | **RELEASED & VERIFIED** |
| **iOS / iPadOS (`5.1.0`)** | **None / Paused** (**NO Apple App Store**, NO IPA release) | **PAUSED** (Historical `47653328836` on `15a47f8`: Simulator Debug/Release builds pass, XCUITest failed; physical device `NOT TESTED`) | **PASS** (Preserved source configuration) | **PAUSED** (Apple Distribution signing credentials & provisioning profiles unavailable) | **`iOS: PAUSED`** — No new release in this cycle |

**Campaign Summary:** Both **Windows `v6.1.1`** and **Android `android-v5.1.1`** passed every required local, CI/CD (`47661088905`, `47661088986`, `47661088810`, `47661088882`, `47661088820`), live installation/upgrade, legal compliance, and post-merge security check (`0` CodeQL, `0` secret scanning, `0` shipped Dependabot/npm vulns). PR `#46` merged cleanly into `main`, both GitHub Releases passed `Release Integrity & Checksums`, and `vasanthgajavelly5-sys/Lirune-Website` (`https://lirune-reader.web.app`) was deployed to Firebase Hosting (`lirune-reader-1aa95`) and verified live—including re-downloading the exact `v6.1.1` installer (`BD70425A...`) and `v5.1.1` APK (`6CA2FA36...`) from live download links.

See [`FINAL_WINDOWS_ANDROID_RELEASE_REPORT.md`](./FINAL_WINDOWS_ANDROID_RELEASE_REPORT.md) for the complete Phase 15 Sections A–K audit log, exact checksums, command outputs, and website verification evidence.
