# Consolidated Third-Party Notices — Lirune Reader

This directory stores verbatim upstream license texts copied from installed `node_modules` dependencies shipped with Lirune Reader Desktop (`6.1.1`) and referenced by Android (`5.1.1`) and paused iOS (`5.1.0`), along with this consolidated notice index.

## Copied Upstream License Texts

| File | Dependency | License | Copyright / Upstream |
|---|---|---|---|
| `MIT-electron.txt` | `electron@45.5.0` | MIT | Electron contributors (Chromium & Node.js notices ship in `dist/win-unpacked/LICENSES.chromium.html`) |
| `BSD-2-Clause-epubjs.txt` | `epubjs@0.3.93` | BSD-2-Clause | Copyright (c) 2013, FuturePress |
| `MIT-or-GPL-3.0-jszip.md` | `jszip@3.10.2` | **MIT** (elected from `MIT OR GPL-3.0-or-later`) | Copyright (c) 2009-2016 Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso |
| `Apache-2.0-pdfjs-dist.txt` | `pdfjs-dist@4.10.38` | Apache-2.0 | Mozilla and individual contributors |
| `pdfjs-FOXIT-LICENSE.txt` | `pdfjs-dist/standard_fonts/Foxit*.pfb` | Foxit Notice | Foxit Software Inc. |
| `pdfjs-LIBERATION-LICENSE.txt` | `pdfjs-dist/standard_fonts/LiberationSans*.ttf` | SIL OFL 1.1 / Liberation License | Red Hat / Liberation Font Authors |
| `BSD-3-Clause-pdfjs-cmaps.txt` | `pdfjs-dist/cmaps/` | BSD-3-Clause (Adobe CMaps) | Copyright 1990-2009 Adobe Systems Incorporated |
| `LGPL-3.0-libheif-js.txt` | `libheif-js@1.23.5` (root wrapper) | LGPL-3.0 | libheif-js contributors |
| `LGPL-3.0-libheif-full.txt` | `libheif-js@1.23.5/libheif/LICENSE` | LGPL-3.0 | libheif contributors (`COPYING` + codec notices, also inside `app.asar`) |
| `MIT-libarchive-wasm.txt` | `libarchive-wasm@1.2.0` | MIT | Copyright (c) 2021 ofk (`github.com/ofk/libarchive-wasm`) |
| `MIT-pure-uuid.txt` | `pure-uuid@1.8.1` | MIT | Copyright (c) 2004-2023 Dr. Ralf S. Engelschall |
| `MIT-utif.txt` | `utif@3.1.0` | MIT | Copyright (c) 2017 Photopea |
| `MIT-xlsb-parser.txt` | `xlsb-parser@1.0.0-rc.2` | MIT | Copyright (c) 2026 xlsb-parser contributors |
| `Apache-2.0-cfb.txt` | `cfb@1.2.2` | Apache-2.0 | SheetJS LLC (`js-cfb`) |
| `MIT-xmldom.txt` | `@xmldom/xmldom@0.8.15` | MIT | xmldom contributors |
| `Apache-2.0-localforage.txt` | `localforage@1.10.0` | Apache-2.0 | Mozilla / localForage contributors |

## Declared Metadata Without Standalone Upstream `LICENSE` File

- **`msg-parser@1.0.10`** & **`compound-binary-file-js@1.0.12`**: Declared `ISC` in installed `node_modules/*/package.json`.

## LGPL-3.0 Combined Work & Source Correspondence (`libheif-js@1.23.5`)

Lirune Desktop (`GPL-3.0-only`) packages unmodified `libheif-js@1.23.5` (`LGPL-3.0`) inside Electron `app.asar` (`node_modules/libheif-js/`) alongside verbatim `LGPL-3.0-libheif-js.txt` and `LGPL-3.0-libheif-full.txt`. Because Lirune Reader itself is released under `GPL-3.0-only`, LGPL-3.0 §3 combined-work redistribution is satisfied with matching GPL-3.0/LGPL-3.0 notices and corresponding source availability via `scripts/build-corresponding-source.js` and upstream `catdad-experiments/libheif-js` (`1.23.5`) / `strukturag/libheif`.
