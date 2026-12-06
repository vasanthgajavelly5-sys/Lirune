# Third-Party Open-Source Software & Dependency License Audit — Lirune Reader

**Date:** 2026-12-06  
**Project License:** `GPL-3.0-only` ([`LICENSE`](file:///c:/lirune/LICENSE))  
**Validated SPDX 2.3 SBOMs:**
- Windows Desktop: [`release/compliance/lirune-windows-sbom.spdx.json`](file:///c:/lirune/release/compliance/lirune-windows-sbom.spdx.json) (`307` entries: `59` runtime, `247` build-time + root, **`0` `NOASSERTION`**)
- Android: [`release/compliance/lirune-android-sbom.spdx.json`](file:///c:/lirune/release/compliance/lirune-android-sbom.spdx.json) (`801` entries: `418` runtime, `382` build-time + root, **`0` `NOASSERTION`**)
- iOS: [`release/compliance/lirune-ios-sbom.spdx.json`](file:///c:/lirune/release/compliance/lirune-ios-sbom.spdx.json) (`906` entries: `523` runtime incl. CocoaPods from [`ios-Podfile.lock`](file:///c:/lirune/release/compliance/ios-Podfile.lock), `382` build-time + root, **`0` `NOASSERTION`**)
- Combined: [`release/compliance/lirune-sbom.spdx.json`](file:///c:/lirune/release/compliance/lirune-sbom.spdx.json) (`1,219` entries, **`0` `NOASSERTION`**)

---

## 1. Distributed Runtime Dependencies (Desktop & Mobile)

| Component | Version | Verified License | Distributed On | Notice File / UI | GPL-3.0-only Compatibility |
|---|---|---|---|---|---|
| `electron` | `45.5.0` | MIT (+ Chromium/Node notices) | Windows | `licenses/MIT-electron.txt` + `LICENSES.chromium.html` | **COMPATIBLE** |
| `epubjs` | `0.3.93` | BSD-2-Clause | Windows | `licenses/BSD-2-Clause-epubjs.txt` | **COMPATIBLE** |
| `jszip` | `3.10.2` | **MIT** (elected from `MIT OR GPL-3.0-or-later`) | Windows, Android, iOS | `licenses/MIT-or-GPL-3.0-jszip.md` + Mobile/Desktop UI | **COMPATIBLE** |
| `pdfjs-dist` | `4.10.38` | Apache-2.0 (+ Foxit, Liberation, Adobe CMaps) | Windows, Android, iOS | `licenses/Apache-2.0-pdfjs-dist.txt`, `pdfjs-*`, `BSD-3-Clause-pdfjs-cmaps.txt`, UI + `pdfjsAssets.ts` header | **COMPATIBLE** |
| `libheif-js` | `1.23.5` | **LGPL-3.0** | Windows | `licenses/LGPL-3.0-libheif-js.txt`, `LGPL-3.0-libheif-full.txt` | **COMPATIBLE** (LGPL-3.0 §3 combined GPL-3.0 work; see `CORRESPONDING_SOURCE_AND_RECIPROCAL_LICENSE_REPORT.md`) |
| `libarchive-wasm` | `1.2.0` | MIT (`ofk/libarchive-wasm` `LICENSE`) | Windows (optional Mobile ref) | `licenses/MIT-libarchive-wasm.txt` | **COMPATIBLE** |
| `msg-parser` / `compound-binary-file-js` / `pure-uuid` | `1.0.10` / `1.0.12` / `1.8.1` | ISC / ISC / MIT | Windows | `licenses/MIT-pure-uuid.txt` + `node_modules/*/package.json` | **COMPATIBLE** |
| `utif` / `xlsb-parser` / `cfb` | `3.1.0` / `1.0.0-rc.2` / `1.2.2` | MIT / MIT / Apache-2.0 | Windows (+ `xlsb-parser` Mobile) | `licenses/MIT-utif.txt`, `MIT-xlsb-parser.txt`, `Apache-2.0-cfb.txt` | **COMPATIBLE** |
| `@xmldom/xmldom` / `localforage` | `0.8.15` / `1.10.0` | MIT / Apache-2.0 (`epubjs` transitive) | Windows | `licenses/MIT-xmldom.txt`, `Apache-2.0-localforage.txt` | **COMPATIBLE** |
| React, RN, Expo SDK, `@expo/vector-icons`, WebView, Reanimated, Screens, SafeArea, Worklets, GestureHandler, Zustand | Per `mobile/package-lock.json` | MIT | Android & iOS | Bundled in JS notices UI + APK/iOS resources | **COMPATIBLE** |
| AndroidX / Kotlin / OkHttp AARs | Per Android Gradle build | Apache-2.0 | Android | `META-INF/androidx/...`, `okhttp3/internal/publicsuffix/NOTICE`, `assets/legal/` | **COMPATIBLE** |
| iOS Native CocoaPods | Per `ios-Podfile.lock` | BSL-1.0 / BSD-3-Clause / Apache-2.0 / MIT | iOS | In-app Legal Notices + `LiruneReader/legal/` | **COMPATIBLE** |
| ~~`pst-parser`~~ | ~~`0.0.7`~~ | ~~NOASSERTION~~ | **None (Removed in Phase 2)** | — | **RESOLVED (Eliminated)** |

---

## 2. Build-Time Tooling (Excluded From Distributed Binaries)

- `lightningcss` (`1.33.0`, MPL-2.0), `caniuse-lite` (`CC-BY-4.0`), `node-forge` (`BSD-3-Clause OR GPL-2.0`), `eslint`, `typescript`, `@expo/cli`, and `electron-builder` / `glob@7.2.3` (`ISC`) operate exclusively at bundle/build time and are not shipped in final end-user binaries.
