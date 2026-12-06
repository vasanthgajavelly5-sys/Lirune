# Consolidated Third-Party Notices — Lirune Reader

This directory holds verbatim upstream license files copied from installed `node_modules` dependencies shipped with Lirune Reader Desktop (`6.1.0`) and referenced by Mobile (`5.1.0`), along with this consolidated notice register.

## Copied Upstream License Texts

| File | Dependency | License | Copyright / Upstream |
|---|---|---|---|
| `MIT-electron.txt` | `electron@45.5.0` | MIT | Electron contributors (Chromium & Node.js notices ship in `dist/win-unpacked/LICENSES.chromium.html`) |
| `BSD-2-Clause-epubjs.txt` | `epubjs@0.3.93` | BSD-2-Clause | Copyright (c) 2013, FuturePress |
| `MIT-or-GPL-3.0-jszip.md` | `jszip@3.10.2` | MIT OR GPL-3.0-or-later | Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso |
| `Apache-2.0-pdfjs-dist.txt` | `pdfjs-dist@4.10.38` | Apache-2.0 | Mozilla and individual contributors |
| `pdfjs-FOXIT-LICENSE.txt` | `pdfjs-dist/standard_fonts/Foxit*.pfb` | Permissive / Adobe/Foxit notice | Foxit Software Inc. |
| `pdfjs-LIBERATION-LICENSE.txt` | `pdfjs-dist/standard_fonts/LiberationSans*.ttf` | SIL OFL 1.1 / Liberation License | Red Hat / Liberation Font Authors |
| `LGPL-3.0-libheif-js.txt` | `libheif-js@1.23.5` | LGPL-3.0 | libheif-js & libheif contributors (`node_modules/libheif-js/libheif-wasm/LICENSE` & `libheif/LICENSE` also ship verbatim in `app.asar`) |
| `MIT-utif.txt` | `utif@3.1.0` | MIT | Copyright (c) 2017 Photopea |
| `MIT-xlsb-parser.txt` | `xlsb-parser@1.0.0-rc.2` | MIT | Copyright (c) 2026 xlsb-parser contributors |
| `Apache-2.0-cfb.txt` | `cfb@1.2.2` | Apache-2.0 | SheetJS LLC (`js-cfb`) |
| `MIT-xmldom.txt` | `@xmldom/xmldom@0.8.15` | MIT | xmldom contributors |

## Additional Shipped Components Without Standalone Text Files in Upstream Tarball

- **`libarchive-wasm@1.2.0`**: Declared `MIT` in `package.json`, `README.md` MIT badge, and GitHub `ofk/libarchive-wasm` (`spdx_id: MIT`); wraps `libarchive` WebAssembly port.
- **`msg-parser@1.0.10`**: Declared `ISC` in `node_modules/msg-parser/package.json`; GitHub API returned `license: null`.
- **`localforage@1.10.0`**: Declared `Apache-2.0`; upstream `LICENSE` ships inside `node_modules/localforage/` in `app.asar`.
- **`pst-parser@0.0.7` (`github.com/IJMacD/pst-parser`)**: **NOASSERTION / UNVERIFIED.** Neither `package.json`, npm tarball contents, `README.md`, nor upstream GitHub metadata specifies a license. See `THIRD_PARTY_LICENSE_AUDIT.md` and `RELEASE_COMPLIANCE_MANIFEST.md` for escalation prior to distributing PST support cleanly.

## LGPL-3.0 Relocation / Source Obligation Note (`libheif-js@1.23.5`)

Lirune Desktop (`GPL-3.0-only`) includes `libheif-js@1.23.5` (`LGPL-3.0`) inside Electron `app.asar` with unmodified `libheif-js/LICENSE`, `libheif-js/libheif/LICENSE`, and `libheif-js/libheif-wasm/LICENSE`. Lirune Reader itself is distributed under `GPL-3.0-only`, which is compatible with `LGPL-3.0` combined works provided corresponding source / unmodified LGPL notices accompany binary distributions.
