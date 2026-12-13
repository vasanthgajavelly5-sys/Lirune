# Lirune Reader — Final Engineering Test Report

**Campaign Date:** 2026-12-13  
**Workspace:** `C:\lirune` (`feat/resume-pdf-signing-legal-parity`) + `C:\Users\vasanth\Lirune-Website` (`master` @ `fa2225a`)  
**Frozen Scope:** iOS (`5.1.0`) paused per user instruction — zero iOS builds or tests executed (`NOT TESTED (FROZEN)`).

---

## 1. Automated Verification Summary

| Platform / Layer | Check / Command | Outcome | Verified Details |
|---|---|---|---|
| **Desktop Syntax** | `npm run lint` | **PASS** | `61` scripts, `17` modules (`node --check`) |
| **Desktop ESLint** | `npx eslint --quiet main.js preload.js js scripts` | **PASS** | `0` errors after adding ESM module override for `js/reader/pdfjs-loader.js` (`eslint-plugin-perfectionist` active) |
| **Desktop Types** | `npm run check:types` | **PASS** | `0` errors via `tsconfig.desktop.json` |
| **Modernization Gate** | `npm run check:modernization` | **PASS** | `0` findings (`AGENTS.md` mandatory gate) |
| **Format Catalogue Parity** | `npm run validate:formats` | **PASS** | `50` primary / `7` extended / `5` partial / `3` containers; Windows `71` / Android `71` / Kotlin `75` parity 100% |
| **Desktop Unit & Integration** | `npm test` | **PASS** | `157 / 157` tests passed (`0` failed, `0` skipped) |
| **Desktop Electron E2E (CDP)** | `npm run test:e2e` | **PASS** | `9 / 9` real Electron CDP E2E tests passed (bootstrap, themes, settings, EPUB ingestion, reader nav, Auto-Scroll, corrupt rejection, UI containment, progress persistence) |
| **Desktop Release Audits** | `npm audit` + `npm run audit:prod` | **PASS** | `0` vulnerabilities total (`0` prod high/critical) |
| **Desktop Packaging Validation** | `npm run validate:release` & `validate:release:store` | **PASS** | Verified existing `6.1.1` Setup EXE (`NotSigned`), `win-unpacked`, and `Setup.appx` (`NotSigned`, `Lirune.LiruneReader`) |
| **Mobile ESLint** | `npm --prefix mobile run lint` | **PASS** | `0` errors (`14` existing hook/unused-var warnings) |
| **Mobile TypeScript** | `npm --prefix mobile run typecheck` | **PASS** | `0` errors after removing `21` `as any` casts in `settingsStore.ts` & `libraryStore.ts` and extracting `NavigationContext.tsx` |
| **Mobile Asset & Notice Checks** | `check:pdfjs` & `check:notices` | **PASS** | PDF.js `524,958` B + worker `1,445,485` B exact match; third-party notices verified |
| **Mobile Unit & Integration** | `npm --prefix mobile test` | **PASS** | `461 / 461` tests across `11` suites passed (`0` failed, `0` skipped) |
| **Architecture Boundaries** | `npx depcruise --config .dependency-cruiser.cjs ...` | **IMPROVED** | `0` circular dependencies (`no-circular` fixed); `2` documented shared-module imports (`autoScroll.ts` -> `js/autoScrollState.js`, `greetingService.ts` -> `js/greeting.js`) |
| **Website Tests & Live Site** | `npm test` (`Lirune-Website`) & `verify-live.mjs` | **PASS** | `9 / 9` release-sync tests PASS; `358 / 358` static route/asset checks PASS; `21` live URLs HTTP `200` (`404` test expected `404`) |
| **Workflow YAML Validation** | YAML parse across `.github/workflows/*.yml` | **PASS** | `11 / 11` workflow files parsed validly (`9` Lirune + `2` Website) |
| **Android Native Release Build** | `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 2m 19s`; `app-release.apk` (`70,288,859` B, SHA-256 `E0B12132...72D65E`, V2 signed cert `ef68ec8a...16:D1`, `0` `INTERNET` permission, `20` legal assets) |
| **Android Emulator Live QA** | `lirune_test_avd` (`app-release.apk` `versionCode 16`) | **PASS** | Upgrade install (`adb install -r`), onboarding navigation, Library + bottom tabs (`Library`/`Folders`/`Collections`/`Settings`), Settings screen render, uninstall + clean reinstall launch (`FatalCrashes=0`). Physical hardware: `NOT TESTED` |
| **Windows Installed Binary Parity** | `%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe` vs `dist\win-unpacked` | **PASS** | Exact SHA-256 match (`E8A83A94AE11EE629B72276DC926A59225F44D55849CDBCC2CFD93DBEFDB64CE`, `FileVersion: 6.1.1`); both EXE & APPX remain `NotSigned` |
| **iOS Build & XCUITest** | Frozen (`ios-build.yml`) | **NOT TESTED (PAUSED)** | Explicitly frozen per user directive |
