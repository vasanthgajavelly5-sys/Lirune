# Lirune Reader — Engineering Tooling Inventory

**Inventory Date:** 2026-12-13  
**Host Environment:** Windows (`8.3 GB` RAM, `Node v26.7.0`, `npm 11.19.0`)

---

## A. Antigravity Marketplace Plugins & System Integrations

| Tool / Plugin | Identifier / CLI | Scope | Installation & Auth Status | Capabilities Verified | Limitations / Action Required |
|---|---|---|---|---|---|
| **Chrome DevTools Plugin** | `chrome-devtools-plugin` | Global Plugin | **Installed** (`C:\Users\vasanth\.gemini\config\plugins\chrome-devtools-plugin`), no plugin sign-in declared | Browser / CDP inspection & web page verification (`https://lirune-reader.web.app`) | Active |
| **Firebase Plugin** | `firebase` | Global Plugin | **Installed** (`C:\Users\vasanth\.gemini\config\plugins\firebase`), authenticated CLI session confirmed earlier for `lirune-reader-1aa95` | Website Hosting & Firebase deployment rules | GitHub CI secret `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` requires manual user upload |
| **Ponytail (`ultra`)** | `ponytail` | Global Plugin & Skills | **Installed** (`C:\Users\vasanth\.gemini\config\plugins\ponytail` + `skills\ponytail*`, `defaultMode: ultra`) | Minimal-diff discipline, `ponytail-audit`, `ponytail-debt` | Active |
| **GitHub CLI (`gh`)** | `gh` (system CLI) | System Global | **Installed & Authenticated** (`vasanthgajavelly5-sys`) | PRs, Workflows, Releases, Secret management, Security Alert APIs | Marketplace has no separate GitHub plugin; `gh` covers all GitHub operations natively |
| **Android CLI / ADB** | `adb` (Android SDK) | System Global | **Installed** (`emulator` / `lirune_test_avd` + `adb`) | APK installation, logcat, live emulator lifecycle testing | Marketplace plugin `antigravity-plugins-official/plugin/android-cli-plugin` not installed (user must click `<plugin-card>` if desired) |
| **SonarQube** | `antigravity-plugins-partners/plugin/sonarqube` | Marketplace Plugin | **Installed** (skills active; `sonarqube-cli` & Docker/Podman/Nerdctl absent) | Skipped per user confirmation (2026-12-13) | Relies on CodeQL, ESLint, Dependency Cruiser & Knip instead of heavy container MCP on `8.3 GB` RAM |
| **Qodo** | `antigravity-plugins-partners/plugin/qodo` | Marketplace Plugin | **Not Installed** (requires user install via Marketplace card) | Pending user Marketplace install & account auth | Project-level ESLint + Dependency Cruiser + Knip + Ponytail audits cover local static review |
| **Figma** | `antigravity-plugins-partners/plugin/figma` | Marketplace Plugin | **Not Installed** (requires user install via Marketplace card & Figma OAuth) | Pending user Marketplace install & Figma design file URL/auth | No Figma file supplied for Lirune; live UI checked via CDP & screenshots |
| **Android CLI Plugin** | `antigravity-plugins-official/plugin/android-cli-plugin` | Marketplace Plugin | **Not Installed** (requires user install via Marketplace card) | Pending user Marketplace install | Native `adb` & Android SDK tools cover local emulator E2E cleanly |

---

## B. Project-Level Analysis Tools (Root `devDependencies`)

| Tool | Exact Version | License | Scope | Verification Status | Security & SBOM Check |
|---|---|---|---|---|---|
| `eslint` | `10.17.0` (Desktop root) / `9.39.5` (`mobile/`) | `MIT` | Desktop (`eslint.config.mjs`) & Mobile (`mobile/eslint.config.js`) | Configured & ready to execute | `0` vulnerabilities; SBOM `NOASSERTION=0` |
| `eslint-plugin-perfectionist` | `5.14.0` | `MIT` | Root `devDependencies` (applied in `eslint.config.mjs`) | Configured & verified | `0` vulnerabilities |
| `prettier` | `3.10.2` | `MIT` | Root `devDependencies` (`.prettierrc.json`, `.prettierignore`) | Configured & verified (`check` mode without mass whitespace reformatting) | `0` vulnerabilities |
| `dependency-cruiser` | `18.9.1` | `MIT` | Root `devDependencies` (`.dependency-cruiser.cjs`) | Configured & verified (`node >=22` compatible with CI Node 22 & Node 26.7) | `0` vulnerabilities |
| `knip` | `6.55.0` | `ISC` | Root `devDependencies` (`knip.json` covering Desktop + `mobile` workspace) | Configured & verified | `0` vulnerabilities |
| `typedoc` | `0.28.20` | `Apache-2.0` | Root `devDependencies` (`typedoc.json`) | Verified (`TypeDoc 0.28.20` + TypeScript `6.0.3`) | `0` vulnerabilities; outputs excluded to `dist/docs-api` |
| `typescript` | `6.0.3` | `Apache-2.0` | Root `devDependencies` + `mobile/devDependencies` | Verified (`TypeScript 6.0.3`) | Eliminates root `check:types` dependency on `mobile/node_modules` |

---

## C. Formatter & Integrity Guarantees

- **Single Formatter Rule:** Established **Prettier (`3.10.2`)** as the sole formatter config (`.prettierrc.json`) matching existing 2-space single-quote style; **Biome was intentionally NOT installed** to avoid competing formatters. No blanket reformatting was performed.
- **Zero Production Footprint:** All 7 added root packages are strictly in `devDependencies`; `package.json` `build.files` allowlist excludes all tooling configs from `app.asar`, `node scripts/audit-prod.js` reports `0` production vulns, and `node scripts/generate-sboms.js` reports `NOASSERTION=0` across all 4 SPDX 2.3 SBOMs.
