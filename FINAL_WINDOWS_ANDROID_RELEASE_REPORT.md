# Lirune Reader — Final Windows & Android Release Report (Phase 16 Verified)

**Report Date:** 2026-12-06  
**Reader Repository:** `vasanthgajavelly5-sys/Lirune` (`C:\lirune`)  
**Published Release Merge Baseline:** `main` at `e403b70` (`v6.1.1` & `android-v5.1.1` preserved intact)  
**Post-Release Hardening Verified Commit (`main`):** `dc181db16011161821436fa9fe1f3531183e9c23`  
**Website Repository:** `vasanthgajavelly5-sys/Lirune-Website` (`master` HEAD `58f04a35cc7f3585a711758a69f8922a2e44db20`, Live URL: https://lirune-reader.web.app)

---

## A. Security & Dependabot `#72` Remediation

Full breakdown recorded in [`FINAL_GITHUB_SECURITY_STATUS.md`](./FINAL_GITHUB_SECURITY_STATUS.md) and [`DEPENDENCY_POLICY.md`](./DEPENDENCY_POLICY.md):

| Security Check | Current Live State | Technical Disposition |
|---|---:|---|
| **Open CodeQL Alerts** | **`0`** | Alerts `#93` and `#94` closed on `main`; CodeQL (`47673712461` on `dc181db`) = **success** |
| **Open Secret Scanning Alerts** | **`0`** | Live API returns `[]`; Gitleaks (`47673712506` on `dc181db`) = **success** |
| **Dependabot `#71` & `#73` (`minimatch`)** | **CLOSED** | Patched to `minimatch@11.0.10`; PRs `#43` and `#44` auto-closed |
| **Dependabot `#72` (`glob <= 14.0.5`, `GHSA-c6wh-w8c3-cv3g`, Medium)** | **`1` OPEN (Dev-only, Upstream Blocked)** | **Partial Fix + Honest Upstream Block:** Added scoped override `"@electron/asar": "^4.3.4"` in `package.json`, moving active ASAR packaging off `glob@7.2.3` onto patched **`glob@14.0.7`**. Remaining dormant optional Squirrel chain (`electron-builder@26.18.1 -> electron-builder-squirrel-windows@26.18.1 -> electron-winstaller@5.4.0 -> temp@0.9.4 -> rimraf@2.6.3 -> glob@7.2.3`) cannot be overridden without breaking incompatible major APIs (`rimraf.sync` / callback `glob`). GitHub Dependabot updater `#1761085079` (`47673730911`) on `dc181db` confirmed `@electron/asar` is gone and only `rimraf@2.6.3` remains (`electron-builder` downgrade to `26.0.2` rejected). Alert `#72` intentionally kept open and **not** dismissed. |
| **Production Dependency Audits (`--omit=dev`)** | **`0` vulnerabilities** | Verified on both root desktop (`npm audit --omit=dev`, `node scripts/audit-prod.js`) and `mobile/` (`npm --prefix mobile audit --omit=dev --audit-level=high`) |

**Relationship to Published `v6.1.1` Binary:** Because `glob` exists strictly inside dev build tooling (`@electron/asar` / `rimraf`) and `npm audit --omit=dev` reports `0` runtime vulnerabilities, `@electron/asar@^4.3.4` leaves the shipped runtime code untouched. Published `Lirune.Reader-6.1.1-Setup.exe` (`bd70425a...`) and `Lirune-Reader-v5.1.1-release.apk` (`6ca2fa36...`) were preserved intact.

---

## B. CI/CD Verification Summary

### Reader Repository (`vasanthgajavelly5-sys/Lirune`) on `main` Hardening Commit `dc181db`

| Workflow | Commit SHA | Run ID | Status | Notes |
|---|---|---|---|---|
| `Security, Lint & CI Gate` | `dc181db16011161821436fa9fe1f3531183e9c23` | [`47673712452`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47673712452) | **success** | Desktop Validation (`Node 22 / Windows`), Mobile Validation (`Node 22 / Ubuntu`), Android Debug APK Build |
| `Mandatory Release Gate & Validation Pipeline` | `dc181db16011161821436fa9fe1f3531183e9c23` | [`47673742715`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47673742715) | **success** | Stage 1–3 (`1m8s`), Stage 4–7/9–11 (`3m21s`), Stage 4–5/8 Android + KVM E2E (`18m41s`), Stage 12 (`16s`, SLSA [`77142637`](https://github.com/vasanthgajavelly5-sys/Lirune/attestations/77142637)) |
| `Windows Package Build & Release Verification` | `dc181db16011161821436fa9fe1f3531183e9c23` | [`47673713470`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47673713470) | **success** | Verifies Windows packaging (`NSIS EXE` & `APPX`) using `@electron/asar@4.3.4` on Node 22 |
| `CodeQL Analysis` | `dc181db16011161821436fa9fe1f3531183e9c23` | [`47673712461`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47673712461) | **success** | `0` open CodeQL alerts |
| `Gitleaks Secret Scan` | `dc181db16011161821436fa9fe1f3531183e9c23` | [`47673712506`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47673712506) | **success** | `0` leaked credentials |
| `Dependency Review` | `a8b032f` (PR `#46` only) | [`47661088820`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47661088820) | **success** | PR-event-only workflow (`main` commits checked via Dependabot + `npm audit`) |
| `Release Integrity & Checksums` | `v6.1.1` / `android-v5.1.1` | [`47663484691`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47663484691) / [`47663428907`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47663428907) | **success** / **success** | Verified published GitHub Release artifacts |
| `iOS Build` (`iOS` **PAUSED**) | `dc181db16011161821436fa9fe1f3531183e9c23` | [`47673712510`](https://github.com/vasanthgajavelly5-sys/Lirune/actions/runs/47673712510) | `in_progress` at capture | Informational only; iOS paused at `5.1.0` |

*Note:* Following documentation additions (`FINAL_RELEASE_READINESS_REPORT.md`, `FINAL_WINDOWS_ANDROID_RELEASE_REPORT.md`, `PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md`) on the final `main` commit, the default-branch workflows execute cleanly without `[skip ci]` to ensure final `main` HEAD validation.

### Website Repository (`vasanthgajavelly5-sys/Lirune-Website`) & Firebase Hosting

- **Website `master` Commit:** `58f04a35cc7f3585a711758a69f8922a2e44db20`
- **Workflow Runs:** `Synchronize Lirune Releases & Deploy` ([`47673122291`](https://github.com/vasanthgajavelly5-sys/Lirune-Website/actions/runs/47673122291)) & `Deploy Lirune Website to Firebase Hosting` ([`47673122295`](https://github.com/vasanthgajavelly5-sys/Lirune-Website/actions/runs/47673122295))
  - `Run Release Synchronisation`, `9/9` sync tests, `astro build` + sitemap, and `263/263` static route checks: **success**.
  - `Fail if No Firebase Deployment Credential Was Available`: **BLOCKED / failure** (expected fail-closed gate until repository secret `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` is configured; see [`WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md`](./WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md)).
- **Live Website Production State (https://lirune-reader.web.app):** Current (`v6.1.1` & `v5.1.1`) from Firebase CLI deploy to `lirune-reader-1aa95` (`HTTP 200` re-verified live on `/downloads`).

---

## C. Release Integrity & Live Download Revalidation

All published GitHub Release assets were freshly downloaded and hashed in Phase 16:

- **Windows [`v6.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1):**
  - `Lirune.Reader-6.1.1-Setup.exe`: `127,705,082` B | SHA-256 `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1` | `NotSigned` (EXACT MATCH)
  - `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip`: `2,326,245` B | SHA-256 `db0b5a1b5d9101badab49f27757414f366149252dd99b6f0ccc2c15c2727fae7` (EXACT MATCH)
- **Android [`android-v5.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1):**
  - `Lirune-Reader-v5.1.1-release.apk`: `69,679,872` B | SHA-256 `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a` | `versionCode='15'`, `versionName='5.1.1'`, `sdkVersion='24'`, `targetSdkVersion='36'`, V2 signed `CN=Lirune Reader Release, OU=Android` (`ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`), `android.permission.INTERNET` absent (EXACT MATCH)
  - `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip`: `2,565,791` B | SHA-256 `0f0269391bd68b1d71913f87fc07a2c3682972b43585b667d29beb1e4ab29d05` (EXACT MATCH)
- **Website Links (`https://lirune-reader.web.app/downloads`):** Live HTTP `200` response confirmed exact `v6.1.1` `.exe` URL + hash and `android-v5.1.1` `.apk` URL + hash.

---

## D. Post-Release Local Regression & Primary Deliverables Archive

- **Local Post-Remediation Regression (`@electron/asar@4.3.4`):**
  - Desktop: `lint` (`60` scripts, `17` modules), `check:types`, `check:modernization`, `validate:formats` (`50` Primary, `100%` parity), `audit-prod` (`0` prod high/crit), `auto-scroll.test.js` (`8/8`), `npm test` (unit/integration), `test:e2e` (`9/9`), `format-e2e.mjs` (`13/13`), `pack`, `dist:win` (validation build only), `validate:release` (`6,724` `app.asar` entries, `6.1.1`) — all **PASS**.
  - Mobile: `check:notices`, `check:pdfjs`, `lint` (`0` errors), `typecheck` (`0` errors), `audit --omit=dev --audit-level=high` (`0` vulns), `npm --prefix mobile test` (`453/453`), `autoScroll.test.ts` (`8/8`), `check-apk-offline.js` — all **PASS**.
  - Compliance Generators: `gen-desktop-notices.js` (`102,494` B), `mobile run gen:notices` (`61,153` chars), `generate-sboms.js` (`lirune-windows-sbom.spdx.json`: `310`/`59`/`250`/`0 NOASSERTION`; `lirune-android-sbom.spdx.json`: `801`/`418`/`382`/`0 NOASSERTION`; `lirune-ios-sbom.spdx.json`: `906`/`523`/`382`/`0 NOASSERTION`; `lirune-sbom.spdx.json`: `1222`/`589`/`632`/`0 NOASSERTION`).
- **Stale Documentation Fixed (Phase 5):** Corrected version headers, corresponding-source filenames/hashes, format matrix labels (preserving historical 6.1.0/5.1.0 test context), notices, dependency policy, and security reports.
- **Primary Deliverables Archive (`Lirune-Reader-Primary-Deliverables.zip`):** Rebuilt, extracted to isolated verification directory, JSON-parsed, secret-checked, and logged in [`PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md`](./PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md).

---

## E. Remaining Risks & External Actions

1. **Windows Code Signing (`NotSigned`):** Unsigned direct NSIS EXE triggers Windows Defender SmartScreen until an EV/OV signing certificate is configured; mitigated publicly via SHA-256 verification instructions.
2. **Trademark / Branding Legal Review:** Formal trademark clearance for `Lirune` remains outside engineering validation.
3. **iOS Distribution (`PAUSED` at `5.1.0`):** Apple Distribution certificates and provisioning profiles remain unavailable; no new iOS build/IPA/store upload in this cycle; physical iOS and physical Android devices remain `NOT TESTED` (Android validated via local API 30 and CI API 34 emulators).
4. **Automated Website Deployment (`BLOCKED` in GitHub Actions):** Add `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` (minimum `Firebase Hosting Admin` permission for `lirune-reader-1aa95`) under `vasanthgajavelly5-sys/Lirune-Website` repository secrets, plus optional `LIRUNE_WEBSITE_DISPATCH_TOKEN` on `vasanthgajavelly5-sys/Lirune`.
5. **Dependabot Alert `#72` (`glob@7.2.3`, Medium, Dev-only):** Remains open in dormant optional Squirrel tooling (`temp@0.9.4 -> rimraf@2.6.3`) under `electron-builder@26.18.1` until stable `electron-builder@27` releases cleanly. Active `@electron/asar` build path is mitigated at `glob@14.0.7`.
