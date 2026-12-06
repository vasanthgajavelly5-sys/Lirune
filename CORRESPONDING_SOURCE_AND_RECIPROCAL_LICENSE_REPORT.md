# Corresponding Source & Reciprocal / Special License Report — Lirune Reader

**Date:** 2026-12-06  
**Project License:** `GPL-3.0-only` (`LICENSE`)  
**Platforms Covered:** Windows Desktop (`6.1.1` published at [`v6.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1)), Android (`5.1.1` / `versionCode 15` published at [`android-v5.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1)), iOS (`5.1.0` — **PAUSED**, not published)

---

## 1. GPL-3.0 Corresponding Source Correspondence (`scripts/build-corresponding-source.js`)

Under GPL-3.0 §1 and §6, distributing binary builds requires providing exact **Corresponding Source** matching the producing commit—including application code, native Kotlin plugins, Expo config plugins, lockfiles, Gradle/prebuild definitions, and generation scripts (`scripts/gen-pdfjs.js`, `mobile/scripts/gen-notices.js`, `scripts/gen-desktop-notices.js`, `scripts/generate-format-catalogue.js`), while strictly excluding signing keystores, certificates, `.env`, and tokens.

Reproducible archive generator [`scripts/build-corresponding-source.js`](file:///c:/lirune/scripts/build-corresponding-source.js) produces deterministic per-platform archives inside gitignored `dist/corresponding-source/` from `git ls-files` cleanly:

| Platform Target | Published Version | Source Archive Filename | Verified Asset Size & SHA-256 | Publication Status & Contents | Secrets Excluded? |
|---|---|---|---|---|---|
| **Windows Desktop** | **`6.1.1`** | `Lirune-Reader-6.1.1-Windows-Corresponding-Source.zip` | `2,326,245` B / `db0b5a1b5d9101badab49f27757414f366149252dd99b6f0ccc2c15c2727fae7` | **Published** on [`v6.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/v6.1.1) (`e403b70` / `a8b032f`); includes `LICENSE`, `THIRD_PARTY_NOTICES.md`, `licenses/`, `package.json`, `package-lock.json`, `main.js`, `preload.js`, `index.html`, `Launch-Lirune.bat`, `css/`, `js/`, `assets/`, `scripts/`, `shared/`, `release/compliance/` | **Yes** (`*.pem/*.key/*.pfx/.env` filtered) |
| **Android** | **`5.1.1`** (`versionCode 15`) | `Lirune-Reader-5.1.1-Android-Corresponding-Source.zip` | `2,565,791` B / `0f0269391bd68b1d71913f87fc07a2c3682972b43585b667d29beb1e4ab29d05` | **Published** on [`android-v5.1.1`](https://github.com/vasanthgajavelly5-sys/Lirune/releases/tag/android-v5.1.1) (`e403b70` / `a8b032f`); includes `LICENSE`, `THIRD_PARTY_NOTICES.md`, `licenses/`, `mobile/` TS/TSX source, `package.json`, `mobile/package-lock.json`, `mobile/app.json`, `mobile/plugins/`, `mobile/scripts/`, `scripts/*format*`, `scripts/check-apk-offline.js`, `shared/`, `release/compliance/` | **Yes** (`~/.gradle/gradle.properties`, `*.keystore`, `*.jks` never tracked or included) |
| **iOS / iPadOS** | **`5.1.0`** (`PAUSED`) | `Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip` | `2,569,152` B / `954a6b6a90494295df9b91781dbc60a2ac00e216c8b57b98f2277aeb5c6eb34a` | **Paused / Not Published** (local reference bundle only; no iOS release in this cycle); includes Mobile shared source + `.github/workflows/ios-build.yml`, `scripts/ios-build.sh`, `scripts/ios-doctor.sh`, `release/compliance/ios-Podfile.lock` | **Yes** (`*.p8`, `*.p12`, `*.mobileprovision` filtered) |

*Historical note:* Prior baseline `6.1.0` / `5.1.0` source archives (`40FE59A5...`, `7B356259...`) correspond to the earlier `6.1.0`/`5.1.0` releases; current published `v6.1.1` & `android-v5.1.1` GitHub Releases host exact `6.1.1` and `5.1.1` corresponding-source archives verified via direct live download in [`FINAL_RELEASE_ARTIFACT_MANIFEST.md`](file:///c:/lirune/FINAL_RELEASE_ARTIFACT_MANIFEST.md).

---

## 2. JSZip (`jszip@3.10.2`) Dual-License Selection

- **Declared Expression:** `MIT OR GPL-3.0-or-later` (`node_modules/jszip/LICENSE.markdown`, lines 1–25 MIT vs lines 28+ GPLv3).
- **Selected Option:** **MIT License** consistently across Desktop (`6.1.1`), Android (`5.1.1`), and iOS (`5.1.0` paused).
- **Reasoning & Obligations Satisfied:** Electing the MIT prong satisfies compatibility with Lirune (`GPL-3.0-only`) without stacking separate license options simultaneously, while preserving Stuart Knightley, David Duponchel, Franz Buchinger, and António Afonso's MIT copyright & permission notice in `licenses/MIT-or-GPL-3.0-jszip.md`, Android/iOS in-app Legal Notices, `assets/legal/` (APK), and `LiruneReader/legal/` (iOS `.app`).

---

## 3. LGPL-3.0 Assessment — `libheif-js@1.23.5` (Windows Desktop Only)

- **Observed Usage:** Direct dependency in Desktop root `package.json` (`main.js:870` `require('libheif-js')` and fallback `js/reader/imageAdapter.js:37` `node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs`). Absent from Mobile (`mobile/package.json`).
- **Inspected Package Files:** Unmodified upstream package inside `node_modules/libheif-js/`:
  - Wrapper `LICENSE` (`7,652` bytes -> `licenses/LGPL-3.0-libheif-js.txt`)
  - Full `libheif/LICENSE` & `libheif-wasm/LICENSE` (`44,366` bytes -> `licenses/LGPL-3.0-libheif-full.txt`), declaring `libheif` under **LGPL-3.0** and sample/wrapper scripts under MIT.
  - Prebuilt WASM + Emscripten JS (`libheif.wasm` `1,463,506` B, `libheif-bundle.mjs` `2,043,959` B, `libheif/libheif.js` `3,189,493` B).
- **Modifications:** **None** — installed directly via npm (`1.23.5`) with zero local source modifications.
- **Compliance Analysis (LGPL-3.0 §3 & §4):**
  1. Because Lirune Reader itself is distributed under **`GPL-3.0-only`**, **LGPL-3.0 Section 3** explicitly permits conveying a Combined Work under the terms of GNU GPL v3 (`LICENSE`) provided unmodified LGPL-3.0 notices (`LGPL-3.0-libheif-js.txt`, `LGPL-3.0-libheif-full.txt`) and `libheif-js` copyright notices are preserved — already packaged cleanly in both `app.asar` and `licenses/`.
  2. Furthermore, Electron distributes `node_modules/libheif-js/` as an isolated file tree within `app.asar` loaded dynamically at runtime via `require` / `import()`, preserving practical user inspectability alongside upstream source reference (`https://github.com/catdad-experiments/libheif-js` v`1.23.5` / `https://github.com/strukturag/libheif`).

---

## 4. Reciprocal & Special Licenses (Runtime vs Build-Time Evaluation)

| Component | Version | License | Ships in Binary? | Exact Usage & Obligation Result |
|---|---|---|---|---|
| `pdfjs-dist` | `4.10.38` | `Apache-2.0` + `Foxit` + `Liberation` (SIL OFL 1.1) + `Adobe CMaps` (`BSD-3-Clause`) | **Yes** (Desktop ASAR + Mobile `pdfjsAssets.ts`) | Preserved verbatim Apache-2.0 header in `pdfjsAssets.ts`, plus `Apache-2.0-pdfjs-dist.txt`, `pdfjs-FOXIT-LICENSE.txt`, `pdfjs-LIBERATION-LICENSE.txt`, and `BSD-3-Clause-pdfjs-cmaps.txt` in `licenses/`, APK assets, iOS `.app`, and Legal Notices UI. Apache-2.0 is compatible with GPL-3.0 §7. |
| `libarchive-wasm` | `1.2.0` | `MIT` (wrapping BSD-2-Clause `libarchive` WASM) | **Yes** (Desktop ASAR; optional WASM fallback reference in Mobile) | Upstream `LICENSE` verified on `ofk/libarchive-wasm` and preserved in `licenses/MIT-libarchive-wasm.txt` + Legal Notices UI. |
| `msg-parser` & `compound-binary-file-js` | `1.0.10` / `1.0.12` | `ISC` (`package.json`) | **Yes** (Desktop ASAR) | `pure-uuid@1.8.1` MIT notice preserved in `licenses/MIT-pure-uuid.txt`; `ISC` attributions preserved in `THIRD_PARTY_NOTICES.md` and UI Legal Notices modal. |
| `lightningcss` (+ 11 native binaries) | `1.33.0` | `MPL-2.0` | **No (Build-time only)** | Explained via `npm --prefix mobile explain lightningcss`: pulled strictly by `@expo/metro-config@58.0.25`. Executes only during JS/CSS bundling; absent from `app-release.apk` and `LiruneReader.app`. Zero runtime MPL-2.0 distribution obligations. |
| `caniuse-lite` | `1.0.30001829` | `CC-BY-4.0` | **No (Build-time only)** | Pulled strictly by `browserslist` -> `@babel/core` / `@expo/metro-config`. Absent from runtime bundles (`app-release.apk`, `LiruneReader.app`). Zero runtime attribution triggers. |
| `node-forge` | `1.4.4` | `(BSD-3-Clause OR GPL-2.0)` | **No (Build-time only)** | Pulled strictly by `@expo/cli@58.1.23` -> `@expo/code-signing-certificates@0.0.7`. Absent from runtime APK/IPA. BSD-3-Clause prong compatible if tooling inspected separately. |
| `@electron/asar` / `glob` | `4.3.4` (`glob@14.0.7`) + dormant `rimraf@2.6.3` (`glob@7.2.3`) | `MIT` / `ISC` | **No (Build-time only)** | `@electron/asar` upgraded to `4.3.4` (`glob@14.0.7`) on `main` post-release; dormant optional Squirrel path (`temp@0.9.4 -> rimraf@2.6.3 -> glob@7.2.3`) unused during NSIS/APPX packaging; `0` shipped runtime exposure. |
| **Apple iOS CocoaPods** (`boost` `1.84.0`, `DoubleConversion` `1.1.6`, `fast_float` `8.0.0`, `fmt` `12.1.0`, `glog` `0.3.5`, `RCT-Folly` `2024.11.18.00`, `SocketRocket` `0.7.1`, `Yoga`, `hermes-engine`) | Per `ios-Podfile.lock` | `BSL-1.0`, `BSD-3-Clause`, `MIT`, `Apache-2.0` | **Yes (iOS `.app` only)** | All permissive OSS compatible with `GPL-3.0-only`; documented in `lirune-ios-sbom.spdx.json` and iOS Legal Notices UI. |
| `pst-parser` | `0.0.7` | Unlicensed (`NOASSERTION`) | **NO (Removed in Phase 2)** | Uninstalled from Desktop and Mobile `package.json` & lockfiles; verified absent from bundles. |
