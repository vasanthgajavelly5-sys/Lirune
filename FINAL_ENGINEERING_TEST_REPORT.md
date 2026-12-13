# Lirune Reader — Final Engineering Test Report

**Campaign Date:** 2026-12-13  
**Workspace:** `C:\lirune` (`feat/resume-pdf-signing-legal-parity`) + `C:\Users\vasanth\Lirune-Website` (`master` @ `fa2225a`)  
**Frozen Scope:** iOS (`5.1.0`) paused per user instruction — zero iOS builds or tests executed (`NOT TESTED (FROZEN)`).

---

## 1. Automated Verification Summary

| Platform / Layer | Check / Command | Outcome | Verified Details |
|---|---|---|---|
| **Desktop Syntax** | `npm run lint` | **PASS** | `61` scripts, `18` modules (`node --check`) |
| **Desktop ESLint** | `npx eslint --quiet main.js preload.js js scripts` | **PASS** | `0` errors (`eslint-plugin-perfectionist` active; `pdfjs-loader.js` ESM override applied) |
| **Desktop Types** | `npm run check:types` | **PASS** | `0` errors via `tsconfig.desktop.json` |
| **Modernization Gate** | `npm run check:modernization` | **PASS** | `0` findings (`AGENTS.md` mandatory gate) |
| **API Docs Generation** | `npm run docs:api` (`scripts/gen-api-docs.mjs`) | **PASS** | Generated `83` public exports across `10` entrypoints -> `dist/docs-api/README.md` |
| **Format Catalogue Parity** | `npm run validate:formats` | **PASS** | `50` primary / `7` extended / `5` partial / `3` containers; Windows `71` / Android `71` / Kotlin `75` parity 100% |
| **Desktop Unit & Integration** | `npm test` | **PASS** | `157 / 157` tests passed (`0` failed, `0` skipped) including hardened `isAllowedLiruneUrl` assertions |
| **Desktop Electron E2E (CDP)** | `npm run test:e2e` | **PASS** | `9 / 9` real Electron CDP E2E tests passed (bootstrap, themes, settings, EPUB ingestion, reader nav, Auto-Scroll, corrupt rejection, UI containment, progress persistence) |
| **Desktop Live UI & WCAG A11y (CDP)** | `win-ui-audit.mjs` (`1920x1080`..`800x600`) | **PASS** | `0` console errors; Light/Dark/OLED `--text-*` contrast >= `5.31:1`; `0` unlabeled controls; `12/12` Tab stops trap-free; `#pdf-sign-close-btn` `×` & Sort menu bounds verified |
| **Desktop Release Audits** | `npm audit` + `npm run audit:prod` | **PASS** | `0` vulnerabilities total (`0` prod high/critical) |
| **Desktop Packaging Validation** | `npm run validate:release` & `validate:release:store` | **PASS** | Verified existing `6.1.1` Setup EXE (`NotSigned`), `win-unpacked`, and `Setup.appx` (`NotSigned`, `Lirune.LiruneReader`) |
| **Mobile ESLint** | `npm --prefix mobile run lint` | **PASS** | **`0` errors, `0` warnings** |
| **Mobile TypeScript** | `npm --prefix mobile run typecheck` | **PASS** | `0` errors after removing `as any` casts, fixing `NavigationContext.tsx`, and adding `hitSlop`/labels |
| **Mobile Asset & Notice Checks** | `check:pdfjs` & `check:notices` | **PASS** | PDF.js `524,958` B + worker `1,445,485` B exact match; third-party notices verified |
| **Mobile Unit & Integration** | `npm --prefix mobile test` | **PASS** | `461 / 461` tests across `11` suites passed (`0` failed, `0` skipped) including `Colors.light.textMuted: #666660` & `isAllowedLiruneUrl` |
| **Architecture Boundaries** | `npx depcruise --config .dependency-cruiser.cjs ...` | **PASS (`0` errors, `0` warnings)** | `0` circular dependencies & `0` boundary errors (`202` modules / `1,026` deps); shared logic extracted to `shared/{autoScrollState,greeting}.js` |
| **SBOM Generation** | `node scripts/generate-sboms.js` | **PASS** | `461` Windows / `805` Android / `910` iOS / `1,377` Root; `NOASSERTION=0` |
| **Website Tests & Live Site** | `npm test` (`Lirune-Website`) & `verify-live.mjs` | **PASS** | `9 / 9` release-sync tests PASS; `358 / 358` static route/asset checks PASS; `21` live URLs HTTP `200` (`404` expected `404`) |
| **Workflow YAML Validation** | YAML parse across `.github/workflows/*.yml` | **PASS** | `11 / 11` workflow files parsed validly (`9` Lirune + `2` Website) |
| **Android Native Release Build** | `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 1m 51s`; `app-release.apk` (`70,289,159` B, SHA-256 `F2C3D37CA9AE61650F22BC7E7708F0DBCEDB76CE541920EEB55C76F3C25624E3`, `0` `INTERNET` permission) |
| **Android Emulator + Maestro Live QA** | `lirune_test_avd` (`app-release.apk` `versionCode 16`) | **PASS (Partial flow end)** | Upgrade/clean install, Welcome Guide, Storage decline, Empty Library, Folders, Collections, Light/Dark Settings, About Dark, JSON interactive cards, PDF import, Tablet `1280x800` `LiruneSideRail` (`logcatFatals: []`). Maestro tail scroll-up `"App Theme|Appearance|General"` failed cleanly; physical hardware & TalkBack: `NOT TESTED` |
| **Windows Installed Binary** | `%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe` | **OBSERVED** | Previously installed `6.1.1` build (`SHA-256 E8A83A94...`, `NotSigned`) preserved untouched; predates latest local UI/CSS fixes |
| **iOS Build & XCUITest** | Frozen (`ios-build.yml`) | **NOT TESTED (PAUSED)** | Explicitly frozen per user directive |
