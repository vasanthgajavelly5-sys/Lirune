# Asset Copyright & License Audit — Lirune Reader

**Date:** 2026-12-06  
**Scope:** Application icons, logos, splash screens, bundled JSON/data files, bundled fonts, icon fonts, UI SVGs, and test fixtures across Windows, Android, and iOS.

---

## 1. Repository Asset Register

| Asset | Path | Origin & Basis | License / Policy | Redistribution Right | In Release Package? | Classification |
|---|---|---|---|---|---|---|
| Windows App Icon | `assets/icon.ico`, `assets/icon.png` (`25,607` / `4,227` B) | Author/creator project artwork (Vasanth Gajavelly; no external stock provenance recorded) | Project copyright; branding reserved under `TRADEMARK.md` | Author official releases; restricted for modified forks (`TRADEMARK.md`) | **Yes** (ASAR + NSIS) | **Creator-declared original** |
| Windows Store Artwork | `assets/StoreLogo_{1080x1080,2160x2160}.png` | Author/creator project artwork | Same as above | Same as above | Store `.appx` only | **Creator-declared original** |
| Mobile App Icons & Splash | `mobile/assets/{icon,splash-icon,favicon,android-icon-*}.png` | Author/creator project artwork | Same as above | Same as above | **Yes** (APK & iOS `.app`) | **Creator-declared original** |
| Dictionary Dataset | `assets/dictionary.json`, `mobile/assets/dictionary.json` (`4,652,194` B) | Pre-1929 U.S. Public Domain Webster's 1913 Unabridged Dictionary text formatted as JSON | Public Domain text | Permitted | **Yes** (ASAR, APK, `.app`) | **Public-domain source documented** |
| PDF.js Standard Fonts & CMaps | `node_modules/pdfjs-dist/standard_fonts/*`, `cmaps/*` | Upstream `pdfjs-dist@4.10.38` | Foxit notice (`LICENSE_FOXIT`), SIL OFL 1.1 (`LICENSE_LIBERATION`), Adobe BSD-3-Clause (`cmaps/LICENSE`) | Permitted with notices (`licenses/` + UI Legal Notices) | **Yes** (`app.asar` + Font notices in Mobile UI) | **Third-party licensed** |
| Expo Vector Icon Fonts | `mobile/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/*.ttf` | `@expo/vector-icons@15.1.1` (Ionicons/MaterialIcons) | MIT / Apache-2.0 upstream font packs | Permitted (`MIT`) | **Yes** (APK & iOS `.app`) | **Third-party licensed** |
| Inline UI SVGs | `index.html`, `js/*.js`, `mobile/` | Minimal stroke/UI SVG paths authored in project commits | GPL-3.0-only (UI code) | Permitted | **Yes** | **Creator-declared original** |
| Reading Typography Stacks | `css/*.css`, `mobile/theme/Typography.ts` | CSS font family stacks + user-imported local `.ttf`/`.otf` files (**no** bundled font files) | OS-installed or user-owned files | N/A | **None bundled** | **Source and license documented** (fixed `PRIVACY.md` wording) |
| Legacy `node_modules/pst-parser/*.json` | Formerly `message_2028A4.json`, `message_2097188.json`, `msg-2097188.json`, `out.json` | Upstream `pst-parser@0.0.7` personal header test payloads | Unlicensed (`NOASSERTION`) | **Not permitted — removed cleanly** | **No (`0` files remain)** | **Excluded from release** |

---

## 2. Test Fixtures & Corpus Verification

- `git ls-files` contains zero copyrighted books (`.epub`, `.pdf`, `.mobi`, `.cbz`, etc.).
- `Master_EPUB_Library_All/` is absent locally and blocked in `.gitignore`.
- All unit and E2E tests (including newly added synthetic `doc`, `chm`, `djvu`, and `cbr` tests) generate minimal synthetic buffers in memory without embedding third-party copyrighted documents.
