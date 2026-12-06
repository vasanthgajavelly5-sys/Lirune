# Third-Party Open-Source Software & Dependency License Audit — Lirune Reader

**Date:** 2026-12-06  
**Project license:** `GPL-3.0-only` (`LICENSE`, `package.json`)  
**Machine-readable SBOM:** [`release/compliance/lirune-sbom.spdx.json`](release/compliance/lirune-sbom.spdx.json) (`SPDX-2.3`, 1,143 entries covering Desktop root + Mobile workspaces)

---

## 1. Aggregate License Distribution (From Lockfiles)

| Scope | Total Packages | Runtime (`dev: false`) | Permissive (MIT/Apache-2.0/BSD/ISC/0BSD/BlueOak/Unlicense/WTFPL) | Weak Copyleft / Dual / Other | Missing (`NOASSERTION`) |
|---|---|---|---|---|---|
| **Desktop (`package-lock.json`)** | 307 (`313` entries incl. dedup paths) | 60 | 304 (`MIT` 230, `ISC` 39, `BSD-3-Clause` 9, `BSD-2-Clause` 7, `Apache-2.0` 12, `BlueOak-1.0.0` 6, `Python-2.0` 1, `0BSD` 1, `WTFPL`/`MIT+` 4) | `libheif-js` (`LGPL-3.0`), `jszip` (`MIT OR GPL-3.0-or-later`) | `pst-parser@0.0.7` (`NOASSERTION`) |
| **Mobile (`mobile/package-lock.json`)** | 794 (`828` entries incl. nested) | 558 (incl. Expo/Metro CLI build tools in `dependencies`) | 812 (`MIT` 734, `ISC` 32, `Apache-2.0` 21, `BSD-2-Clause` 8, `BSD-3-Clause` 5, `BlueOak-1.0.0` 4, `Unlicense` 2, `Python-2.0` 1, `0BSD` 1, dual permissive 3) | `lightningcss*` (`MPL-2.0` 12, build-time Metro CSS tool), `jszip` (`MIT OR GPL-3.0-or-later`), `caniuse-lite` (`CC-BY-4.0`, Babel/Browserslist build-time), `node-forge` (`BSD-3-Clause OR GPL-2.0`, `@expo/cli` build-time) | `pst-parser@0.0.7` (`NOASSERTION`) |

---

## 2. Distributed & Direct Dependency Register

| Dependency | Version | License | Direct / Transitive | Distributed in Package? | Obligations | GPL-3.0-only Compatibility |
|---|---|---|---|---|---|---|
| `electron` | 45.5.0 | MIT (+ Chromium third-party) | Direct (dev -> runtime shell binary) | **Yes** (Windows EXE/NSIS/APPX) | Preserve MIT copyright & `LICENSES.chromium.html` | **COMPATIBLE** |
| `epubjs` | 0.3.93 | BSD-2-Clause | Direct | **Yes** (Windows ASAR) | Preserve BSD-2-Clause copyright/disclaimer (`licenses/BSD-2-Clause-epubjs.txt`) | **COMPATIBLE** |
| `jszip` | 3.10.2 | `(MIT OR GPL-3.0-or-later)` | Direct (Desktop & Mobile) | **Yes** (Windows, Android, iOS) | Preserve copyright notice (`licenses/MIT-or-GPL-3.0-jszip.md`) | **COMPATIBLE** (both MIT & GPLv3+ prongs compatible) |
| `pdfjs-dist` | 4.10.38 | Apache-2.0 | Direct (Desktop & Mobile) | **Yes** (Desktop ASAR + Mobile vendored TS) | Preserve Apache-2.0 notice + `LICENSE_FOXIT` & `LICENSE_LIBERATION` (`licenses/Apache-2.0-pdfjs-dist.txt`) | **COMPATIBLE** (GPLv3 §7 explicit compatibility with Apache-2.0) |
| `libheif-js` | 1.23.5 | `LGPL-3.0` | Direct | **Yes** (Windows ASAR) | Preserve LGPL-3.0 & libheif/libheif-wasm `LICENSE` files; corresponding source offer under GPLv3/LGPLv3 | **COMPATIBLE** (GPL-3.0-only combined work allowed; notices added to `licenses/LGPL-3.0-libheif-js.txt`) |
| `libarchive-wasm` | 1.2.0 | MIT (`README.md`, npm, GitHub) | Direct (Desktop & Mobile) | **Yes** (Windows ASAR; Mobile optional WASM require) | Preserve MIT notice | **COMPATIBLE** |
| `msg-parser` | 1.0.10 | ISC (`package.json`) | Direct (Desktop) | **Yes** (Windows ASAR) | Preserve ISC notice (`node_modules/msg-parser/package.json`) | **COMPATIBLE** |
| `pst-parser` | 0.0.7 | **UNKNOWN (`NOASSERTION`)** | Direct (Desktop & Mobile) | **Yes** (Windows ASAR + Mobile TS import) | Cannot establish redistribution license permission from npm or GitHub (`license: null`) | **UNVERIFIED / BLOCKER FOR UNRESTRICTED DISTRIBUTION** |
| `utif` | 3.1.0 | MIT | Direct | **Yes** (Windows ASAR) | Preserve MIT notice (`licenses/MIT-utif.txt`) | **COMPATIBLE** |
| `xlsb-parser` | 1.0.0-rc.2 | MIT | Direct (Desktop & Mobile) | **Yes** (Windows ASAR + Mobile JS bundle) | Preserve MIT notice (`licenses/MIT-xlsb-parser.txt`) | **COMPATIBLE** |
| `cfb` | 1.2.2 | Apache-2.0 | Direct (Desktop) | **Yes** (Windows ASAR) | Preserve Apache-2.0 license (`licenses/Apache-2.0-cfb.txt`) | **COMPATIBLE** |
| `@xmldom/xmldom` | 0.8.15 | MIT | Transitive (`epubjs`) | **Yes** (Windows ASAR) | Preserve MIT notice (`licenses/MIT-xmldom.txt`) | **COMPATIBLE** |
| `localforage` | 1.10.0 | Apache-2.0 | Transitive (`epubjs`) | **Yes** (Windows ASAR) | Upstream `LICENSE` bundled in `node_modules/localforage` | **COMPATIBLE** |
| `expo` / `@expo/*` / `react` / `react-native` / `zustand` | 58.1.1 / 19.3.0 / 0.88.1 / 5.1.0 | MIT | Direct | **Yes** (Mobile JS & native AARs) | Preserve MIT notices in app distribution | **COMPATIBLE** |
| `lightningcss` (+ 11 native subpackages) | 1.33.0 | MPL-2.0 | Transitive (`@expo/metro-config`) | **No** (Build/Metro CLI only) | Not bundled in APK/IPA runtime | **SAFE (Build-time only)** |
| `caniuse-lite` | 1.0.30001829 | CC-BY-4.0 | Transitive (`browserslist` via `@babel/core`) | **No** (Babel build-time only) | Not bundled in APK/IPA runtime | **SAFE (Build-time only)** |
| `node-forge` | 1.4.4 | `(BSD-3-Clause OR GPL-2.0)` | Transitive (`@expo/cli`) | **No** (Expo CLI dev/signing tooling only) | Select BSD-3-Clause prong; not bundled in runtime APK/IPA | **SAFE (Build-time only)** |
| `glob` / `@electron/asar` / `electron-builder` | 7.2.3 / 3.4.1 / 26.18.1 | ISC / MIT | Direct `devDependency` | **No** (Windows packaging build-time only) | Zero runtime distribution (`audit-prod` 0 prod vulns) | **SAFE (Dev-only)** |

---

## 3. Compliance Escalations & Action Items

1. **`pst-parser@0.0.7` (CRITICAL COMPLIANCE GAP):** Lacks any machine-readable or human-readable license declaration in npm, `package.json`, `README.md`, or `github.com/IJMacD/pst-parser`, and embeds personal sample email `.json` payloads (`message_2028A4.json`, `message_2097188.json`, `msg-2097188.json`) inside the package root. Until replaced by an explicitly licensed parser or cleared in writing with the author, Lirune should **either exclude/remove `pst-parser` from production bundles or disclose `.pst` as requiring legal clearance** before public release.
2. **GPL-3.0 §5 Corresponding Source & Mobile/Desktop Notice Bundling:** For every published binary release (Windows NSIS EXE, Android APK, iOS artifact), publish matching tagged source code commit covering the exact lockfiles and scripts (`scripts/gen-pdfjs.js`, `mobile/plugins/*`), and verify third-party notices remain bundled (`licenses/**/*` added to Windows `package.json` `build.files`; Android/iOS JS runtime notices noted as a partial item in `RELEASE_COMPLIANCE_MANIFEST.md`).
