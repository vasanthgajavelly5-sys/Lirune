# Lirune — GitHub Security & Dependency Alert Status (Phase 16 Post-Release Hardening)

**Repository:** `vasanthgajavelly5-sys/Lirune`  
**Audit Date:** 2026-12-06  
**Scope:** Post-release security cleanup on `main` (published binaries `v6.1.1` and `android-v5.1.1` preserved intact; `iOS` paused at `5.1.0`)

---

## 1. Executive Security Summary

| Security Category | Dashboard Status | Technical & Runtime Verdict |
|---|---|---|
| **Secret Scanning (Open)** | **`0`** | Clean (`gh api secret-scanning/alerts` = `[]`) |
| **Gitleaks Secret Scan** | **PASS** | Clean on PR `#46` (`47661088882`), merge `main` (`47663300720`), and Phase 16 `main` CI |
| **CodeQL Code Scanning (Open)** | **`0`** | Alerts `#93` and `#94` fixed via PR `#46`; clean on `main` (`47663300726` & Phase 16 CI) |
| **Dependabot `#71` & `#73` (`minimatch`)** | **CLOSED / FIXED** | Patched to `minimatch@11.0.10` in both root and `mobile/package-lock.json`; Dependabot PRs `#43` and `#44` auto-closed |
| **Dependabot `#72` (`glob <= 14.0.5`)** | **OPEN — PARTIALLY MITIGATED / UPSTREAM BLOCKED** | Active `@electron/asar` build path fixed to `glob@14.0.7` (`@electron/asar@4.3.4` override); dormant optional Squirrel path (`temp@0.9.4 -> rimraf@2.6.3 -> glob@7.2.3`) remains **UNRESOLVED** in upstream `electron-builder@26.18.1` (`0` production/runtime exposure). Alert intentionally **not** dismissed. |
| **Production Dependency Audits (`--omit=dev`)** | **`0` vulnerabilities** | Verified on both root desktop (`npm audit --omit=dev`) and `mobile/` (`npm --prefix mobile audit --omit=dev --audit-level=high`) + `node scripts/audit-prod.js` |

---

## 2. Detailed Investigation & Remediation of Dependabot Alert `#72`

### 2.1 Live Advisory Metadata
- **Alert ID:** `#72` (`package-lock.json`, `development`, `transitive`)
- **Advisory:** `GHSA-c6wh-w8c3-cv3g` / `CVE-2026-144291` — *"Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces"*
- **Severity:** Medium (`<= 14.0.5`; first patched version: **`14.0.6`**)
- **Automated Dependabot Job Evidence:** GitHub Dependabot job `#1760921127` (workflow run `47663321718` on `e403b70`) failed with `security_update_not_possible` (`latest-resolvable-version: 7.2.3`).

### 2.2 Dependency Paths & Phase 16 Fix vs Upstream Block
Before Phase 16, `glob@7.2.3` entered `package-lock.json` via two chains under `devDependency` `electron-builder@26.18.1`:
1. **Active Packaging Path (FIXED in Phase 16):**
   `electron-builder@26.18.1 -> app-builder-lib@26.18.1 -> @electron/asar@3.4.1 -> glob@^7.1.6`
   - **Action Taken:** Added scoped override `"@electron/asar": "^4.3.4"` in `package.json` `overrides` and regenerated `package-lock.json`. `@electron/asar@4.3.4` (`engines.node: >=22.12.0`, matching CI `node-version: 22`) resolves `node_modules/@electron/asar/node_modules/glob` to patched **`glob@14.0.7`**.
   - **Validation Result:** `npm run lint`, `npm run check:types`, `npm run check:modernization`, all unit/integration tests, `9/9` desktop E2E, `npm run pack`, `npm run dist:win` (validation build only; published `v6.1.1` binary unchanged), and `npm run validate:release` (`6,724` ASAR entries, `6.1.1`) all **PASS**.
2. **Dormant Optional Squirrel Path (UNRESOLVED — Upstream Blocked in `electron-builder@26.x`):**
   `electron-builder@26.18.1 -> electron-builder-squirrel-windows@26.18.1 (optional) -> electron-winstaller@5.4.0 -> temp@0.9.4 -> rimraf@2.6.3 -> glob@^7.1.3`
   - **Why Unresolved Without Incompatible Override:**
     - `electron-builder@26.18.1` is the latest stable `26.x` release (`27.0.0-alpha.16` drops `electron-winstaller` from `electron-builder-squirrel-windows` and upgrades `@electron/asar@^4.3.2`, but is an `alpha` pre-release).
     - `electron-winstaller` latest (`5.4.4`) still requires `temp@^0.9.0`; `temp` latest (`0.9.4`) still requires `rimraf@~2.6.2` and directly calls `rimraf.sync` and callback `rimraf(dir, opts, cb)` (APIs removed in `rimraf@4+`).
     - `rimraf@2.6.3` (and `3.0.2`) directly calls `glob.hasMagic` and callback `glob(p, opts, cb)` (APIs removed in `glob@9+`).
     - `npm audit fix --force` proposes a breaking downgrade to `electron-builder@26.0.2`.
   - **Honest Classification:** **Accepted build-tool dormant risk / UPSTREAM UNRESOLVED** (`npm audit` still reports `glob <= 14.0.5` under `rimraf@2.6.3`). Lirune builds NSIS/APPX only and never invokes Squirrel/Winstaller; zero production/runtime code includes `glob` or `rimraf`.

### 2.3 Distinction: Fixed vs Accepted vs Blocked/Open
- **Fixed / Closed:** CodeQL `#93`, CodeQL `#94`, Dependabot `#71`, Dependabot `#73`, and active `@electron/asar -> glob` build dependency (`14.0.7`).
- **Blocked / Open (Not Dismissed):** Dependabot `#72` dormant `temp@0.9.4 -> rimraf@2.6.3 -> glob@7.2.3` chain (blocked upstream until stable `electron-builder@27` releases).
- **Superseded PR:** PR `#45` remains stale/superseded by merged PR `#46`; Dependabot PRs `#43` and `#44` were auto-closed.
