# Lirune — GitHub Security & Dependency Alert Status (Phase 15 Final)

**Repository:** `vasanthgajavelly5-sys/Lirune`  
**Post-Merge Verified Branch:** `main` at `e403b70` (PR `#46` merged from `feature/ios-support` `a8b032f`)  
**Scope:** Windows (`6.1.1`) & Android (`5.1.1`, `versionCode 15`) Release Gate (`iOS` paused at `5.1.0`)

---

## 1. Executive Security Summary (Post-Merge `main` Snapshot)

| Security Category | Open Count on `main` | Resolution / Verification Status | Shipped Runtime Exposure (`6.1.1` / `5.1.1`) |
|---|---:|---|---|
| **Secret Scanning (Open)** | **`0`** | Verified via live GitHub API & `Gitleaks Secret Scan` (`47663300720` on `main`, `47661088882` on PR `#46`) | **None** |
| **CodeQL Code Scanning (Open)** | **`0`** | `#93` and `#94` (`js/incomplete-html-attribute-sanitization`) automatically closed upon merging PR `#46` (`47663300726` pass on `main`) | **None** |
| **Dependabot Alerts (Open)** | **`1` (`#72`, dev-only)** | `#71` and `#73` (`minimatch@11.0.10`) automatically closed upon merging PR `#46`; `#72` (`glob@7.2.3`) verified dev-only `@electron/asar` build transitive | **None** (`0` runtime/shipped vulnerabilities) |
| **`npm audit --omit=dev` (Root & Mobile)** | **`0` vulnerabilities** | Verified on both root desktop (`package-lock.json`) and `mobile/package-lock.json` + `node scripts/audit-prod.js` (`0` prod high/critical) | **`0` vulnerabilities** |

**Release Security Determination:** **CLEAR FOR RELEASE** — zero open CodeQL alerts on `main`, zero open secret-scanning alerts, zero production vulnerabilities across Windows & Android, and one documented dev-only build-tool exception (`#72`).

---

## 2. Live GitHub Alert Disposition

### 2.1 Dependabot Alerts

| Alert ID | Package | Severity | Scope / Manifest | GHSA | Final Disposition (Post-Merge `main`) |
|---:|---|---|---|---|---|
| **`#71`** | `minimatch` | Low | `runtime` (`mobile/package-lock.json`) | `GHSA-3924-r96c-gp9w` | **CLOSED / FIXED** on `main` (`mobile/package-lock.json` resolves `minimatch@11.0.10`; Dependabot PR `#44` auto-closed). |
| **`#73`** | `minimatch` | Low | `development` (`package-lock.json`) | `GHSA-3924-r96c-gp9w` | **CLOSED / FIXED** on `main` (`package-lock.json` resolves `minimatch@11.0.10`; Dependabot PR `#43` auto-closed). |
| **`#72`** | `glob` (`7.2.3`) | Medium | `development` (`package-lock.json`) | `GHSA-c6wh-w8c3-cv3g` | **OPEN — ACCEPTED DEV-ONLY BUILD-TOOL EXCEPTION:** `npm explain glob` confirms `glob@7.2.3` is `dev`-only via `electron-builder@26.18.1 -> app-builder-lib@26.18.1 -> @electron/asar@3.4.1` and `electron-winstaller@5.4.0 -> temp@0.9.4 -> rimraf@2.6.3`. `npm audit --omit=dev` returns `found 0 vulnerabilities`. Not shipped in `Lirune.Reader-6.1.1-Setup.exe` (`app.asar`) or `Lirune-Reader-v5.1.1-release.apk`. |

### 2.2 CodeQL & Secret Scanning Alerts

- **CodeQL Open Alerts:** **`0`** (alerts `#93` and `#94` in `js/reader/expansionAdapters.js` closed automatically upon merging PR `#46`; `CodeQL Analysis` `47663300726` on `main` = `success`).
- **Secret Scanning Open Alerts:** **`0`** (`Gitleaks Secret Scan` `47663300720` on `main` = `success`).

### 2.3 Pull Request State

- **PR `#46`** (`feature/ios-support -> main`): **MERGED** at `e403b70`.
- **PR `#43` & `#44`** (Dependabot `minimatch@11.0.10`): **AUTO-CLOSED** after `main` sync.
- **PR `#45`** (`security/phase4-security-remediation -> main`): **SUPERSEDED** (all constituent fixes already integrated via PR `#46`).

---

## 3. Production & Binary Security Posture

- Windows NSIS installer (`Lirune.Reader-6.1.1-Setup.exe`, SHA-256 `bd70425a47e15879f41d2a6084a3296da5d60a87ed2c7c97e21b6ac7cb5fffc1`): Authenticode **`NotSigned`** (explicitly documented on release notes and website Downloads page with SHA-256 verification instructions).
- Android release APK (`Lirune-Reader-v5.1.1-release.apk`, SHA-256 `6ca2fa3624cee8dacbbd40c987d98845c5151cde3c42abe685d8c405cc6a413a`): V2 signed (`CN=Lirune Reader Release, OU=Android`, cert SHA-256 `ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`), **`android.permission.INTERNET` verified absent** (`check-apk-offline.js` pass).
