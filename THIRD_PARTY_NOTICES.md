# Third-Party Notices

Lirune Reader (Desktop v6.1.0, Mobile v5.1.0) is licensed under the GNU General Public License v3.0 (`GPL-3.0-only`, see `LICENSE`).

This application distributes or incorporates third-party open-source software and public-domain reference data. Complete license texts copied from installed packages are stored in [`licenses/`](licenses/THIRD_PARTY_NOTICES.md) and packaged in the Windows Desktop distribution.

## Primary Distributed Components (Desktop & Mobile)

| Component | Version | Declared License | Platform Scope | Notice File |
|---|---|---|---|---|
| Electron (`electron`) | 45.5.0 | MIT (+ Chromium / Node.js notices in `LICENSES.chromium.html`) | Desktop runtime | [`licenses/MIT-electron.txt`](licenses/MIT-electron.txt) |
| EPUB.js (`epubjs`) | 0.3.93 | BSD-2-Clause | Desktop runtime | [`licenses/BSD-2-Clause-epubjs.txt`](licenses/BSD-2-Clause-epubjs.txt) |
| JSZip (`jszip`) | 3.10.2 | MIT OR GPL-3.0-or-later | Desktop & Mobile | [`licenses/MIT-or-GPL-3.0-jszip.md`](licenses/MIT-or-GPL-3.0-jszip.md) |
| PDF.js (`pdfjs-dist`) | 4.10.38 | Apache-2.0 (+ Foxit & Liberation standard font notices) | Desktop runtime & Mobile vendored JS (`mobile/services/pdf/pdfjsAssets.ts`) | [`licenses/Apache-2.0-pdfjs-dist.txt`](licenses/Apache-2.0-pdfjs-dist.txt) |
| `libheif-js` | 1.23.5 | LGPL-3.0 | Desktop runtime | [`licenses/LGPL-3.0-libheif-js.txt`](licenses/LGPL-3.0-libheif-js.txt) |
| `libarchive-wasm` | 1.2.0 | MIT (`README.md` / npm metadata) | Desktop & Mobile | Upstream MIT (`github.com/ofk/libarchive-wasm`) |
| `msg-parser` | 1.0.10 | ISC (`package.json`) | Desktop runtime | `node_modules/msg-parser/package.json` |
| `pst-parser` | 0.0.7 | **NOASSERTION (Unverified)** | Desktop & Mobile runtime | Escalated in [`THIRD_PARTY_LICENSE_AUDIT.md`](THIRD_PARTY_LICENSE_AUDIT.md) — no license declared in npm tarball or upstream repo |
| `utif` | 3.1.0 | MIT | Desktop runtime | [`licenses/MIT-utif.txt`](licenses/MIT-utif.txt) |
| `xlsb-parser` | 1.0.0-rc.2 | MIT | Desktop & Mobile | [`licenses/MIT-xlsb-parser.txt`](licenses/MIT-xlsb-parser.txt) |
| `cfb` | 1.2.2 | Apache-2.0 | Desktop runtime | [`licenses/Apache-2.0-cfb.txt`](licenses/Apache-2.0-cfb.txt) |
| `@xmldom/xmldom` | 0.8.15 | MIT | Desktop runtime | [`licenses/MIT-xmldom.txt`](licenses/MIT-xmldom.txt) |
| React / React Native / Expo SDK / `@expo/vector-icons` | RN 0.88.1 / Expo 58.1.1 / Icons 15.1.1 | MIT | Mobile runtime | Bundled in Android APK & iOS app bundle |

## Additional Notes

- Desktop and Mobile bundle the offline `dictionary.json` (Webster's 1913 Unabridged Dictionary text dataset; public domain).
- `pdfjs-dist/standard_fonts/` bundles Foxit (`LICENSE_FOXIT`) and Liberation Sans (`LICENSE_LIBERATION`) fallback fonts; both license files are preserved in `licenses/` and Desktop `app.asar`.
- On Android, `app-release.apk` carries upstream AndroidX/OkHttp notices (`META-INF/androidx/annotation/annotation/LICENSE.txt`, `okhttp3/internal/publicsuffix/NOTICE`) and the unmodified `pdfjs-dist` Apache-2.0 header inside `assets/index.android.bundle`.
- Full SBOM (`release/compliance/lirune-sbom.spdx.json`) and engineering compliance reviews are maintained alongside the repository source; these audits are engineering reviews, not legal opinions.
