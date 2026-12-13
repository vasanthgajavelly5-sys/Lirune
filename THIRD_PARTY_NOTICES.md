# Third-Party Notices

Lirune Reader (Desktop v6.1.1, Android v5.1.1, iOS v5.1.0 paused) is distributed under the GNU General Public License v3.0 (`GPL-3.0-only`, see [`LICENSE`](LICENSE)).

Complete verbatim license texts copied from upstream packages are stored in [`licenses/`](licenses/THIRD_PARTY_NOTICES.md), packaged inside the Windows Desktop distribution (`app.asar` + installed application folder), compiled into Mobile offline UI resources ([`mobile/services/compliance/thirdPartyNotices.ts`](mobile/services/compliance/thirdPartyNotices.ts)), and bundled into Android APK assets and iOS app resources.

## 1. Windows Desktop Distributed Runtime Components (`6.1.1`)

| Component | Version | Declared License | Notice / License Text |
|---|---|---|---|
| Electron (`electron`) | `45.5.0` | MIT (+ Chromium / Node.js third-party notices in `LICENSES.chromium.html`) | [`licenses/MIT-electron.txt`](licenses/MIT-electron.txt) |
| EPUB.js (`epubjs`) | `0.3.93` | BSD-2-Clause | [`licenses/BSD-2-Clause-epubjs.txt`](licenses/BSD-2-Clause-epubjs.txt) |
| JSZip (`jszip`) | `3.10.2` | **MIT** (elected from dual `MIT OR GPL-3.0-or-later`) | [`licenses/MIT-or-GPL-3.0-jszip.md`](licenses/MIT-or-GPL-3.0-jszip.md) |
| PDF.js (`pdfjs-dist`) | `4.10.38` | Apache-2.0 (+ Foxit, Liberation Sans & Adobe CMap notices) | [`licenses/Apache-2.0-pdfjs-dist.txt`](licenses/Apache-2.0-pdfjs-dist.txt), [`licenses/pdfjs-FOXIT-LICENSE.txt`](licenses/pdfjs-FOXIT-LICENSE.txt), [`licenses/pdfjs-LIBERATION-LICENSE.txt`](licenses/pdfjs-LIBERATION-LICENSE.txt), [`licenses/BSD-3-Clause-pdfjs-cmaps.txt`](licenses/BSD-3-Clause-pdfjs-cmaps.txt) |
| PDF-Lib (`pdf-lib`) | `1.17.1` | MIT | [`licenses/MIT-pdf-lib.txt`](licenses/MIT-pdf-lib.txt) |
| `libheif-js` | `1.23.5` | **LGPL-3.0** (wrappers/samples MIT) | [`licenses/LGPL-3.0-libheif-js.txt`](licenses/LGPL-3.0-libheif-js.txt), [`licenses/LGPL-3.0-libheif-full.txt`](licenses/LGPL-3.0-libheif-full.txt) |
| `libarchive-wasm` | `1.2.0` | MIT (`github.com/ofk/libarchive-wasm`, wraps BSD-2-Clause `libarchive`) | [`licenses/MIT-libarchive-wasm.txt`](licenses/MIT-libarchive-wasm.txt) |
| `msg-parser` | `1.0.10` | ISC (declared in `package.json`) | `node_modules/msg-parser/package.json` |
| `compound-binary-file-js` | `1.0.12` | ISC (transitive runtime dep of `msg-parser`) | `node_modules/compound-binary-file-js/package.json` |
| `pure-uuid` | `1.8.1` | MIT (transitive runtime dep of `msg-parser`) | [`licenses/MIT-pure-uuid.txt`](licenses/MIT-pure-uuid.txt) |
| `utif` | `3.1.0` | MIT | [`licenses/MIT-utif.txt`](licenses/MIT-utif.txt) |
| `xlsb-parser` | `1.0.0-rc.2` | MIT | [`licenses/MIT-xlsb-parser.txt`](licenses/MIT-xlsb-parser.txt) |
| `cfb` | `1.2.2` | Apache-2.0 | [`licenses/Apache-2.0-cfb.txt`](licenses/Apache-2.0-cfb.txt) |
| `@xmldom/xmldom` | `0.8.15` | MIT (transitive runtime dep of `epubjs`) | [`licenses/MIT-xmldom.txt`](licenses/MIT-xmldom.txt) |
| `localforage` | `1.10.0` | Apache-2.0 (transitive runtime dep of `epubjs`) | [`licenses/Apache-2.0-localforage.txt`](licenses/Apache-2.0-localforage.txt) |

## 2. Mobile Distributed Runtime Components (Android `5.1.1` / iOS `5.1.0` paused)

| Component | Version | Declared License | Platform Scope |
|---|---|---|---|
| JSZip (`jszip`) | `3.10.2` | **MIT** (elected from dual `MIT OR GPL-3.0-or-later`) | Android & iOS |
| PDF.js (`pdfjs-dist` vendored engine) | `4.10.38` | Apache-2.0 (`mobile/services/pdf/pdfjsAssets.ts` preserves verbatim Apache-2.0 header) | Android & iOS |
| PDF-Lib (`pdf-lib`) | `1.17.1` | MIT | Android & iOS |
| `libarchive-wasm` | `1.2.0` | MIT (optional runtime WASM fallback) | Android & iOS |
| `xlsb-parser` | `1.0.0-rc.2` | MIT | Android & iOS |
| React / React Native / Hermes | `19.3.0` / `0.88.1` | MIT | Android & iOS |
| Expo SDK / Router / Font / SQLite / Speech / FileSystem / DocumentPicker | `~58.x` | MIT | Android & iOS |
| `@expo/vector-icons` | `15.1.1` | MIT (+ upstream Ionicons/MaterialIcons MIT/Apache-2.0 font packs) | Android & iOS |
| `react-native-webview` / `reanimated` / `gesture-handler` / `screens` / `safe-area-context` / `worklets` / `zustand` | `14.0.1` / `4.7.1` / `3.3.0` / `4.30.1` / `5.11.1` / `0.13.0` / `5.1.0` | MIT | Android & iOS |
| AndroidX / Kotlin / OkHttp AARs | Gradle build tree | Apache-2.0 (`META-INF/androidx/...`, `okhttp3/internal/publicsuffix/NOTICE`) | Android only (offline; `INTERNET` permission stripped) |
| iOS Native CocoaPods (`Podfile.lock` verified on `macos-26`) | `boost@1.84.0` (BSL-1.0), `DoubleConversion@1.1.6` (BSD-3-Clause), `fast_float@8.0.0` (Apache-2.0/MIT), `fmt@12.1.0` (MIT), `glog@0.3.5` (BSD-3-Clause), `RCT-Folly@2024.11.18.00` (Apache-2.0), `SocketRocket@0.7.1` (BSD-3-Clause), `Yoga` (MIT), `hermes-engine@260318099.0.5` (MIT), `Expo*`, `React*` | Permissive OSS (MIT / Apache-2.0 / BSD-3-Clause / BSL-1.0) | iOS only |

## 3. Public-Domain Assets, Notes & Build-Time Exclusions

- **Offline Dictionary (`dictionary.json`):** Formatted from pre-1929 U.S. public-domain Webster's 1913 Unabridged Dictionary text.
- **`pst-parser` Removed:** Unlicensed `pst-parser@0.0.7` and its bundled sample JSON fixtures were removed completely from Desktop and Mobile dependencies and artifacts; `.pst`/`.ost` files fail cleanly as unsupported.
- **Build-Time Tooling (Not Distributed in App Binaries):** Packages such as `electron-builder` / `@electron/asar@4.3.4` (`glob@14.0.7`), optional Squirrel packaging transitive `rimraf@2.6.3` (`glob@7.2.3`), `lightningcss@1.33.0` (`MPL-2.0`), `caniuse-lite@1.0.30001829` (`CC-BY-4.0`), and `node-forge@1.4.4` (`BSD-3-Clause OR GPL-2.0`) execute solely during bundling/transpilation and are absent from distributed binaries.
- **Corresponding Source & LGPL-3.0 Offer:** Complete corresponding source matching each distributed version is generated via `node scripts/build-corresponding-source.js` and hosted at <https://github.com/vasanthgajavelly5-sys/Lirune> alongside verbatim `LICENSE` and `libheif-js` LGPL-3.0 notices.
- **Machine-Readable SBOMs:** Platform-scoped SPDX 2.3 SBOMs live under `release/compliance/`.
