# Confidentiality & Code Provenance Review — Lirune Reader

**Date:** 2026-12-06  
**Branches Inspected:** Working tree (`feature/ios-support` + uncommitted QA fixes), commit history back to `8ddd57c` and `stable-baseline-2026-12-05`, packaged outputs (`dist/win-unpacked/resources/app.asar`, `mobile/android/app/build/outputs/apk/release/app-release.apk`).

---

## 1. Secret Scanning & Credentials Check

- **GitHub Secret Scanning Alerts (`open`):** `0` (`[]`).
- **Gitleaks CI (`gitleaks.yml`):** Workflow present; extended in this campaign to explicitly trigger on `feature/ios-support` push and PRs.
- **Signing Material Hygiene:**
  - `.gitignore` excludes `*.pem`, `*.key`, `*.pfx`, `*.p12`, `*.jks`, `*.keystore`, `*.p8`, `*.mobileprovision`, `.env`, `.env.*`.
  - Android release keystore properties (`LIRUNE_RELEASE_STORE_FILE`, etc.) live strictly outside the repo in `~/.gradle/gradle.properties` and are never committed or printed.
  - Note: Android `debug.keystore` exists inside git-ignored generated `mobile/android/app/debug.keystore` only (standard RN debug key, excluded from release APK builds which fail closed without `LIRUNE_RELEASE_*`).
- **Forbidden Binary / Secret Leaks in Packages:**
  - `validate-release.js` verifies zero `.pem`, `.key`, `.pfx`, `.jks`, `.keystore`, `.env` files match packaging allowlists.
  - Direct APK inspection of `app-release.apk` (`1,238` entries) returned `0` leaks.
  - Direct ASAR inspection of `app.asar` (`6,776` entries) returned `0` test/corpus/credential leaks.

---

## 2. Proprietary, Client, or Unauthorized Material Screening

- **Employer / Client Code Check:** Zero corporate internal headers, proprietary SDK binaries, restricted internal API specs, or confidential datasets found across `main.js`, `js/`, `mobile/app/`, `mobile/services/`, or `mobile/plugins/`.
- **Legacy Scratch / Working-Tree Hygiene:**
  - Earlier workspace doc `LIRUNE_ANDROID_ALL_CODE.md` (`3.05 MB` untracked local snapshot) is **not** tracked (`git ls-files` empty) and **not** packaged into `app.asar` or `app-release.apk`.
  - Earlier scraping artifacts noted in historical `IP_LICENSE_AUDIT.md` remain **absent** from tracked git and working tree.
  - **Residual upstream package fixture exposure (`node_modules/pst-parser/*.json`):** Third-party npm package `pst-parser@0.0.7` bundles 4 sample email `.json` files in its published npm tarball (`message_2028A4.json`, `message_2097188.json`, `msg-2097188.json`, `out.json` containing the upstream package author's sample email headers) which enter Desktop `app.asar` alongside `pst-parser` (`package.json` dependency collector). Recommend excluding `*.json` sample fixtures or replacing `pst-parser` cleanly.
- **Unnecessary ASAR Node Module Docs:** ASAR inspection noted non-essential markdown doc trees inside transitive npm helper packages (`node_modules/{ext,type,ts-treemap}/docs/*.md`). Harmless MIT documentation files (zero confidential content), noted for packaging size hygiene.

---

## 3. Verdict

**Status:** **PASS (Conditional on `pst-parser` upstream sample JSON / license triage prior to wide binary redistribution).** No confidential employer/client code, secrets, or proprietary assets exist in Lirune's codebase or release packages.
