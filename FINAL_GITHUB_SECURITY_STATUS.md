# Lirune — GitHub Security & Dependency Alert Status (Phase 15)

**Repository:** `vasanthgajavelly5-sys/Lirune`  
**Audit Branch (Pre-Merge):** `feature/ios-support` (PR `#46` -> `main`)  
**Scope:** Windows (`6.1.1`) & Android (`5.1.1`, `versionCode 15`) Release Gate (`iOS` paused at `5.1.0`)

---

## 1. Executive Summary

| Security Category | `feature/ios-support` / PR `#46` | `main` (Pre-Merge Snapshot) | Shipped Runtime Exposure (`6.1.1` / `5.1.1`) |
|---|---:|---:|---|
| **Secret Scanning (Open)** | `0` | `0` | **None** |
| **CodeQL Scanning (Open)** | `0` | `2` (`#93`, `#94`) | **None** (`#93`/`#94` already fixed on `feature/ios-support`; resolve on `main` upon PR `#46` merge) |
| **Dependabot Alerts (Open)** | `1` dev-only build exception (`#72`) | `3` (`#71`, `#72`, `#73`) | **None** (`#71`/`#73` patched to `minimatch@11.0.10` in PR `#46`; `#72` is dev-only `electron-builder` packaging transitive) |
| **`npm audit --omit=dev` (Root & Mobile)** | `0` vulnerabilities | N/A | **`0` production high/critical/medium/low vulnerabilities** |

**Release Security Determination:** **CLEAR FOR RELEASE** — zero open secret-scanning alerts, zero open CodeQL alerts on PR `#46` / `feature/ios-support`, zero production vulnerabilities in `npm audit --omit=dev` (root and `mobile`), and one documented, non-shipped dev-only Dependabot exception (`#72`, `glob@7.2.3`).

---

## 2. Live GitHub Alert Disposition

### 2.1 Dependabot Alerts (Live API Snapshot)

| Alert ID | Package | Severity | Scope / Manifest | GHSA | Status & Technical Disposition |
|---:|---|---|---|---|---|
| **`#71`** | `minimatch` | Low | `runtime` (`mobile/package-lock.json`) | `GHSA-3924-r96c-gp9w` | **FIXED in PR `#46` (Pending merge to `main`):** `mobile/package-lock.json` resolves `node_modules/minimatch` to `11.0.10` via overrides (matching PR `#44`). Also `npm explain` traces `minimatch` in `mobile` through `eslint-config-expo` lint tooling, not runtime APK bundles. |
| **`#73`** | `minimatch` | Low | `development` (`package-lock.json`) | `GHSA-3924-r96c-gp9w` | **FIXED in PR `#46` (Pending merge to `main`):** `package-lock.json` resolves `node_modules/minimatch` to `11.0.10(dev)` via overrides (matching PR `#43`). Dev/packaging only. |
| **`#72`** | `glob` (`7.2.3`) | Medium | `development` (`package-lock.json`) | `GHSA-c6wh-w8c3-cv3g` | **ACCEPTED DEV-ONLY BUILD-TOOL EXCEPTION:** `npm explain glob` confirms `glob@7.2.3` is purely `dev`, brought in exclusively by `electron-builder@26.18.1 -> app-builder-lib@26.18.1 -> @electron/asar@3.4.1` and `electron-winstaller@5.4.0 -> temp@0.9.4 -> rimraf@2.6.3`. `npm audit --omit=dev` reports `found 0 vulnerabilities`. Not bundled in `app.asar` (`dist/Lirune Reader-6.1.1-Setup.exe`) or `app-release.apk`. |

### 2.2 CodeQL Code Scanning Alerts

Live query against `refs/pull/46/merge` and `refs/heads/feature/ios-support` returns **`[]` (0 open alerts)**.

The `2` alerts currently open on `refs/heads/main` resolve automatically when PR `#46` merges:

| Alert ID | Rule | Severity | Location (`main`) | Status |
|---:|---|---|---|---|
| **`#93`** | `js/incomplete-html-attribute-sanitization` | Medium | `js/reader/expansionAdapters.js:23` | **Fixed on `feature/ios-support` / PR `#46`**; waiting PR merge to close on `main` |
| **`#94`** | `js/incomplete-html-attribute-sanitization` | Medium | `js/reader/expansionAdapters.js:38` | **Fixed on `feature/ios-support` / PR `#46`**; waiting PR merge to close on `main` |

### 2.3 Secret Scanning Alerts

Live query returns `0` open alerts across the repository.

### 2.4 Open Pull Requests Audit

| PR | Branch | Relationship to Release | Action Plan |
|---:|---|---|---|
| **`#46`** | `feature/ios-support -> main` | Primary release PR (`6.1.1` / `5.1.1` + Phase 14/15 fixes & QA) | Run all CI/security gates on latest HEAD, then merge to `main` |
| **`#45`** | `security/phase4-security-remediation -> main` | Superseded (identical file patches already integrated on `feature/ios-support`) | Close/supersede once PR `#46` merges if not auto-superseded |
| **`#44`** | `dependabot/npm_and_yarn/mobile/minimatch-11.0.10 -> main` | Superseded (`mobile/package-lock.json` on `feature/ios-support` already has `minimatch@11.0.10`) | Close/supersede cleanly after PR `#46` merges |
| **`#43`** | `dependabot/npm_and_yarn/minimatch-11.0.10 -> main` | Superseded (`package-lock.json` on `feature/ios-support` already has `minimatch@11.0.10`) | Close/supersede cleanly after PR `#46` merges |

---

## 3. Production & Packaging Audit Verification

- Root production dependency audit (`npm audit --omit=dev`): **`found 0 vulnerabilities`**
- Mobile production dependency audit (`npm --prefix mobile audit --omit=dev --audit-level=high`): **`found 0 vulnerabilities`**
- Desktop production policy script (`node scripts/audit-prod.js`): **`0 production high/critical. OK`**
- Windows NSIS installer (`6.1.1`) Authenticode status: **`NotSigned`** (explicitly documented; no hardware/EV code-signing certificate configured in this cycle; smartscreen guidance documented for direct GitHub release users).
- Android release APK (`5.1.1`, `versionCode 15`): Signed **V2** (`CN=Lirune Reader Release, OU=Android`, cert SHA-256 `ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`), `INTERNET` permission absent (`check-apk-offline.js` pass).
