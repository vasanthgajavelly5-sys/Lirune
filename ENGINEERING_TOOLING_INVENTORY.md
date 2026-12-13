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
| **Android CLI / ADB** | `android-cli-plugin` + SDK `adb` | Global Plugin + System | **Plugin Installed** (`plugins\android-cli-plugin`); `android` CLI not on PATH; native SDK `adb` & `emulator` active | APK installation, `logcat`, `uiautomator`, `lirune_test_avd` + Maestro `2.11.0` | Native SDK `adb` + Maestro cover live emulator E2E cleanly |
| **SonarQube** | `antigravity-plugins-partners/plugin/sonarqube` | Marketplace Plugin | **Installed** (skills active; `sonar` CLI & Docker/Podman absent, no account connected) | Skipped per user confirmation on `8.3 GB` RAM host | CodeQL, ESLint, Dependency Cruiser & Knip cover static security/quality |
| **Qodo** | `antigravity-plugins-partners/plugin/qodo` | Marketplace Plugin | **Installed** (`plugins\qodo`), `qodo` CLI not installed & no plugin sign-in declared | Independent Qodo CLI/PR review unavailable without CLI login | ESLint + Dependency Cruiser + Knip + CodeQL + Ponytail review active |
| **Figma** | `figma_figma` MCP Server | Marketplace Plugin | **Installed & Authenticated** (`whoami`: `Vasanth Gajavelly`, `View` seat / `starter` tier) | Verified MCP session (`whoami`) | No Figma design file URL supplied for Lirune; live UI verified via Electron CDP & Android screenshots |

---

## B. Project-Level Analysis Tools (Root `devDependencies`)

| Tool | Exact Version | License | Scope | Verification Status | Security & SBOM Check |
|---|---|---|---|---|---|
| `eslint` | `10.17.0` (Desktop root) / `9.39.5` (`mobile/`) | `MIT` | Desktop (`eslint.config.mjs`) & Mobile (`mobile/eslint.config.js`) | `0` errors (`0` warnings on Mobile) | `0` vulnerabilities; SBOM `NOASSERTION=0` |
| `eslint-plugin-perfectionist` | `5.14.0` | `MIT` | Root `devDependencies` (applied in `eslint.config.mjs`) | Configured & verified | `0` vulnerabilities |
| `prettier` | `3.10.2` | `MIT` | Root `devDependencies` (`.prettierrc.json`, `.prettierignore`) | Configured & verified (`check` mode without mass whitespace reformatting) | `0` vulnerabilities |
| `dependency-cruiser` | `18.9.1` | `MIT` | Root `devDependencies` (`.dependency-cruiser.cjs`) | **`0` errors, `0` warnings** (`202` modules, `1,026` deps) | `0` vulnerabilities |
| `knip` | `6.55.0` | `ISC` | Root `devDependencies` (`knip.json` covering Desktop + `mobile` workspace) | Configured & verified | `0` vulnerabilities |
| `scripts/gen-api-docs.mjs` | Zero-dep local script (`typescript@6.0.3`) | `GPL-3.0-only` | Replaces incompatible `typedoc@0.28.20` (`minimatch` conflict) | Verified (`npm run docs:api` -> `83` exports from `10` entrypoints) | `0` vulnerabilities; excludes private internals & secrets |
| `typescript` | `6.0.3` | `Apache-2.0` | Root `devDependencies` + `mobile/devDependencies` | Verified (`npm run check:types` & `mobile run typecheck`: `0` errors) | Eliminates root `check:types` dependency on `mobile/node_modules` |

---

## C. Formatter & Integrity Guarantees

- **Single Formatter Rule:** Established **Prettier (`3.10.2`)** as the sole formatter config (`.prettierrc.json`) matching existing 2-space single-quote style; **Biome was intentionally NOT installed** to avoid competing formatters. No blanket reformatting was performed.
- **Zero Production Footprint:** All 7 added root packages are strictly in `devDependencies`; `package.json` `build.files` allowlist excludes all tooling configs from `app.asar`, `node scripts/audit-prod.js` reports `0` production vulns, and `node scripts/generate-sboms.js` reports `NOASSERTION=0` across all 4 SPDX 2.3 SBOMs.
