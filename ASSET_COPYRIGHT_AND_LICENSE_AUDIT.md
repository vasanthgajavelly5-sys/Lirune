# Asset Copyright & License Audit — Lirune Reader

**Date:** 2026-12-06  
**Scope:** Application icons, store logos, splash images, bundled JSON/data files, bundled fonts, icon fonts, and test fixtures across Windows Desktop, Android, and iOS.

---

## 1. Repository Asset Register

| Asset | Path | Type | Origin / Creator | License | Commercial Use | Redistribution | In Release Package? | Action / Status |
|---|---|---|---|---|---|---|---|---|
| Windows Icon | `assets/icon.ico`, `assets/icon.png` | ICO / PNG (`25,607` B / `4,227` B) | Project original brand artwork (Vasanth Gajavelly; see `TRADEMARK.md`) | Project copyright (see Trademark policy — GPL-3.0 covers code, brand assets reserved per `TRADEMARK.md`) | Permitted for official author release; restricted on forks | **Yes** (`app.asar` + NSIS icon) | **VERIFIED ORIGINAL** |
| Windows Store Logos | `assets/StoreLogo_1080x1080.png`, `assets/StoreLogo_2160x2160.png` | PNG (`10,884` B / `31,800` B) | Project original brand artwork | Project copyright (`TRADEMARK.md`) | Same as above | Store `.appx` only (excluded cleanly from core UI ASAR path except assets glob) | **VERIFIED ORIGINAL** |
| Mobile App Icons & Splash | `mobile/assets/icon.png`, `splash-icon.png`, `favicon.png`, `android-icon-{foreground,background,monochrome}.png` | PNG (`1.7` KB – `14.5` KB) | Project original brand artwork | Project copyright (`TRADEMARK.md`) | Same as above | **Yes** (`app-release.apk` / iOS bundle) | **VERIFIED ORIGINAL** |
| Dictionary Dataset | `assets/dictionary.json`, `mobile/assets/dictionary.json` (`4,652,194` B) | JSON | Webster's 1913 Unabridged Dictionary text | Public Domain (US pre-1929 publication; transformed to local lookup JSON) | Yes (Public Domain text) | **Yes** (Desktop `app.asar`; verified excluded/handled cleanly) | **VERIFIED (Public Domain underlying text)** |
| PDF.js Standard Fonts | `node_modules/pdfjs-dist/standard_fonts/{Foxit*.pfb,LiberationSans-*.ttf}` | PFB / TTF + `LICENSE_FOXIT` / `LICENSE_LIBERATION` | Upstream `pdfjs-dist@4.10.38` | Foxit & SIL OFL / Liberation License (`licenses/pdfjs-FOXIT-LICENSE.txt`, `licenses/pdfjs-LIBERATION-LICENSE.txt`) | Yes | **Yes** (`app.asar` with verbatim license files) | **VERIFIED UPSTREAM** |
| Expo Vector Icon Fonts | `mobile/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/*.ttf` | TTF icon sets (`Ionicons.ttf`, etc.) | `@expo/vector-icons@15.1.1` + upstream icon sets (Ionicons MIT, etc.) | MIT | Yes | **Yes** (compiled mobile bundle) | **VERIFIED UPSTREAM** |
| Desktop/Mobile Inline SVGs | Inline SVG controls inside `index.html` & `js/*.js` | Inline SVG paths | Project original UI iconography & lucide-style minimal stroke icons authored for Lirune UI | GPL-3.0-only (UI code) | Yes | **Yes** | **VERIFIED ORIGINAL** |
| Reader Typography Fonts | `css/*.css` & `mobile/theme/Typography.ts` | CSS font stacks (`Cormorant Garamond`, `Literata`, `OpenDyslexic`, `Georgia`, etc.) | OS system fallbacks & optional user-imported local `.ttf`/`.otf` files; **no third-party reading font binaries are bundled in `assets/` or `mobile/assets/`** | N/A (OS-provided or user-owned files) | N/A | **No third-party reading font binaries redistributed** | **VERIFIED CLEAN** (corrects `PRIVACY.md` phrasing — see `PRIVACY_AND_DATA_HANDLING_AUDIT.md`) |

---

## 2. Test Corpus & Sample Fixture Verification

- **Git-tracked repository:** `git ls-files` contains **zero** third-party `.epub`, `.pdf`, `.mobi`, `.cbz`, or copyrighted book binaries.
- **`Master_EPUB_Library_All/`:** Present locally? Verified **absent** on workspace (`validate:corpus` cleanly skipped); `.gitignore` explicitly blocks `Master_EPUB_Library_All/` and `*.epub`.
- **QA Fixtures (`test/`, `test/e2e/format-e2e.mjs`, `mobile/tests/`):** All E2E and adapter tests generate synthetic in-memory books cleanly (`createSyntheticEpub()`, in-memory TXT/DOCX/ODT/RTF/MD/CBZ buffers) and leave zero fixtures in release artifacts (`app-release.apk` leak scan = `[]`, `app.asar` leak scan = `0` book files).
- **`node_modules/pst-parser/*.json` anomaly:** Upstream npm package `pst-parser@0.0.7` contains four sample email metadata files (`message_2028A4.json`, `message_2097188.json`, `msg-2097188.json`, `out.json`) referencing `Iain MacDonald` / `website@crowdproperty.com`. Because `package.json` includes `node_modules/pst-parser/**/*` when collecting runtime dependencies, those upstream fixtures get swept into Desktop `app.asar` unless `pst-parser` is removed or excluded. Flagged in `RELEASE_COMPLIANCE_MANIFEST.md`.
