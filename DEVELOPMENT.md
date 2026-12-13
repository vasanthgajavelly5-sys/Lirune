# Lirune Reader — Development Guide

## 1. Prerequisites

- **Node.js:** `>=22` recommended (CI runs Node 22; verified locally on Node `26.7.0`).
- **Desktop Packaging:** Windows 10/11 (`electron@45.5.0`, `electron-builder@26.15.3` via NSIS/APPX; `legacy-peer-deps=true` in `.npmrc` keeps deprecated Squirrel excluded).
- **Android Build:** JDK 17, Android SDK/NDK, `ANDROID_HOME` configured; release signing keystore stored outside Git (`C:\Users\vasanth\.gradle\gradle.properties`).
- **Website:** Workspace at `C:\Users\vasanth\Lirune-Website` (Astro `7.x` + Firebase Hosting CLI).
- **iOS Status:** Paused (`ios-build.yml` manually gated); do not execute iOS builds or tests unless explicitly resumed.

---

## 2. Workspace Setup

```powershell
# Desktop & root tooling
npm ci

# Mobile (Android / TypeScript)
npm --prefix mobile ci --ignore-scripts
npm --prefix mobile run gen:pdfjs
npm --prefix mobile run gen:notices
```

---

## 3. Daily Verification Commands

| Scope | Command | Purpose |
|---|---|---|
| **Modernization Gate** | `npm run check:modernization` | Mandatory API & deprecation check (`AGENTS.md`) |
| **Desktop Syntax & Lint** | `npm run lint` / `npx eslint main.js preload.js js scripts` | Syntax validation + ESLint (`eslint-plugin-perfectionist`) |
| **Desktop Typecheck** | `npm run check:types` | JSDoc/TS check via `tsconfig.desktop.json` |
| **Desktop Unit & Integration** | `npm test` | `node --test` unit + IPC/storage/archive integration suites |
| **Desktop Electron E2E** | `npm run test:e2e` | Real Electron window automation via Chrome DevTools Protocol |
| **Mobile Lint & Typecheck** | `npm --prefix mobile run lint` & `npm --prefix mobile run typecheck` | Expo ESLint + strict TypeScript |
| **Mobile Tests & Parity** | `npm --prefix mobile test` | Unit & UI regression tests |
| **Format Parity & Security** | `npm run validate:formats` & `npm run audit:prod` | Catalogue parity + zero production high/critical CVEs |
| **Architecture & Dead Code** | `npx depcruise --config .dependency-cruiser.cjs ...` / `npx knip` | Module cycle, boundary, and orphan analysis |
| **Formatting Check** | `npx prettier --check <file>` | Style validation via `.prettierrc.json` |

---

## 4. Windows Build & Android APK Build

```powershell
# Windows unpacked directory & NSIS installer + validation
npm run pack
npm run dist:win
npm run validate:release
npm run dist:store
npm run validate:release:store

# Android native release build (short C++ path plugin enabled automatically)
cd mobile\android
.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease
cd ..\..
node scripts/check-apk-offline.js mobile/android/app/build/outputs/apk/release/app-release.apk
```
