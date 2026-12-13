# Lirune Reader — UI Engineering Baseline

**Baseline Date:** 2026-12-13  
**Workspace:** `C:\lirune` (`vasanthgajavelly5-sys/Lirune`)  
**Current Branch:** `feat/resume-pdf-signing-legal-parity`  
**Current Commit HEAD:** `e713d8f3dc1fb1dcff8fa49323d49f48104d23a6` (`e713d8f`)  
**PR Status:** `#50` -> `main` (`OPEN`, `mergeStateStatus: CLEAN`, all 10 PR checks passing on `e713d8f`)  
**Ponytail Mode:** `ultra` (`C:\Users\vasanth\AppData\Roaming\ponytail\config.json` + `.agents/rules/ponytail.md`)

---

## 1. Preserved Uncommitted Local Work
- `M Launch-Lirune.bat` (CRLF notice only, no functional delta)
- `M ENGINEERING_TOOLING_INVENTORY.md` (updated after user skipped SonarQube CLI/container install)
- `M PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md` (expanded manifest to 62 entries)
- `?? FINAL_GITHUB_CI_AND_SECURITY_REPORT.md` (records CI run IDs on `e713d8f`)
- Generated local deliverables: `Lirune-Reader-Primary-Deliverables.zip` (`62` entries, `345,572` B)

---

## 2. Installed Plugins, Skills & UI Tooling at Start
- **Antigravity Plugins (`C:\Users\vasanth\.gemini\config\plugins\`):** `android-cli-plugin`, `chrome-devtools-plugin`, `figma`, `firebase`, `ponytail`, `qodo`, `sonarqube`.
  - Figma MCP `whoami`: authenticated (`Vasanth Gajavelly`, `vasanth.gajavelly5@gmail.com`, `View` / `starter` tier). No external Lirune Figma file supplied.
  - `maestro` CLI: installed at `C:\maestro\maestro\bin\maestro.bat` (`2.11.0`).
  - `qodo` & `android` CLIs: plugin skills installed; native CLIs not on `PATH` (`NOT FOUND`).
  - `sonar` CLI & Docker/Podman/Nerdctl: not installed (skipped per user confirmation on 8 GB PC).
- **Local Skills Discovered:**
  - Repo (`c:\lirune\.agents\skills\`): `acquire-codebase-knowledge`, `poka-yoke`, `quality-playbook`, `security-review`, `test-gap-audit`, `threat-model-analyst`.
  - Global (`C:\Users\vasanth\.gemini\config\skills\`): `ponytail`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`, `ponytail-review`, `ponytail-update`.
- **UI/UX Skills Yet to Install:** Impeccable, UI/UX Pro Max, Vercel `web-design-guidelines`, Antigravity Kit (`mobile-design`), Web Quality / Accessibility skills, Google Stitch skills.

---

## 3. Historical Baselines Requiring Re-Verification After Fixes
- Desktop tests (`157/157`), Electron E2E (`9/9`), Android mobile unit tests (`461/461`), Android emulator E2E (`12/12`), Website release-sync (`9/9`) & route checks (`358/358`), Workflow YAML (`11/11`), `dependency-cruiser` (`0` circular deps).

---

## 4. Confirmed Known Issues at Baseline
1. `TypeDoc 0.28.20` crashes under root `minimatch@11.0.10` override (`TypeError: mini.matchOne is not a function`; `typedoc` requires `minimatch@^10.2.5`, `BlueOak-1.0.0`).
2. Mobile ESLint has `14` warnings (`mobile/app/(tabs)/search.tsx`, `folders/index.tsx`, `LiruneBottomTabBar.tsx`, `CbzReaderView.tsx`, `DocReaderView.tsx`, `DocxReaderView.tsx`, `ImageReaderView.tsx`, `TxtReaderView.tsx`, `useStableInsets.ts`, `RarExtractor.ts`).
3. Historical PR `#50` CodeQL review threads (`#4903132155`, `#4903132159`, `#4903132163`, `#4903132166` citing alerts `#101–#104`) already switched to `new URL(...)` in `305c134`; verify remaining PR threads & add explicit deceptive/malformed URL regression cases.
4. `iOS (5.1.0)` remains **FROZEN** per explicit user instruction; all UI changes and live runs target **Windows (`6.1.1`)** and **Android (`5.1.1`, `versionCode 16`)**.
