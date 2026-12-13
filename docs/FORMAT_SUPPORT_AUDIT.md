# Lirune Format Support Audit

## Scope

This audit establishes the first canonical format-support contract for Windows
and Android. It is an audit and foundation only: no new reader engine is
claimed as implemented by this change.

The machine-readable registry is
[`format-catalogue.json`](../format-catalogue.json). It counts canonical
format families, keeps aliases on the family entry, and separates archive
containers from document readers.

## Current contract

The registry records **16 stable format IDs** currently represented by both
platform reader paths and **16 canonical format families**:

- EPUB
- PDF
- Plain text
- HTML
- FictionBook
- CBZ
- CBR
- DOC
- DOCX
- ODT
- RTF
- Markdown
- FBZ
- MOBI / AZW / AZW3
- CHM
- DjVu

MOBI, AZW, and AZW3 are represented by the single desktop `mobi` family entry
with aliases. Android retains separate internal profile IDs, which are
validated as aliases or platform variants rather than additional families.

## Confirmed parity concern

CB7/7Z is not a fully supported shared reader family. Android detects CB7 and
routes it to the CBZ reader, which uses JSZip; the same component explicitly
reports that CB7 is not supported when loading fails. It must remain a
documented blocker until a real 7Z reader is implemented and accepted on both
platforms.

RAR/CBR also requires real compressed RAR4 and RAR5 acceptance samples. The
current Android `RarExtractor` explicitly rejects RAR5, so a successful
signature detection is not sufficient evidence for full CBR support.

## Candidate implementation order

1. Correct the existing Level 0 contract and acceptance evidence, beginning
   with CB7 and compressed CBR.
2. Add standalone image reading for JPG, PNG, WebP, TIFF, and BMP/GIF where
   safe dimension and memory limits can be enforced identically.
3. Add CSV/TSV and office document viewers only after selecting maintained,
   licence-compatible offline parsers for both platforms.
4. Add structured text, email, web archive, fixed-layout, contact, and
   calendar viewers as separate capabilities with dedicated security tests.
5. Treat PST/OST, Apple iWork, legacy WPS, and macro-enabled formats as
   feasibility investigations until parser and security evidence exists.

## Evidence

- Windows format IDs and detection rules: `js/formats.js`,
  `js/reader/readerController.js`.
- Android format IDs and aliases: `mobile/models/Book.ts`,
  `mobile/plugins/native/lirune-storage/FormatRegistry.kt`.
- Android reader dispatch: `mobile/app/reader.tsx`.
- Android CBZ/CB7 behavior: `mobile/components/reader/CbzReaderView.tsx`.
- Android RAR limitation: `mobile/services/archive/RarExtractor.ts`.
- Existing format tests: `test/format-validation.test.js`,
  `mobile/tests/formatMatrix.test.ts`, and `mobile/tests/formatSniffer.test.ts`.

## Not yet tested by this foundation

- Three real samples per claimed format.
- Windows launcher acceptance for every sample.
- Android emulator acceptance for every sample.
- Physical-device behavior.
- New Level 1–3 format engines.
- Release packaging, installation, upgrade, and uninstall gates.

## Format Rendering Notes, Security & DRM Boundaries

Technical security sandbox boundaries, DRM exclusions, and format-specific rendering notes archived from the public format matrix:

| Format | Extensions | Category | Notes |
|---|---|---|---|
| EPUB E-Book | .epub | Security & DRM | Complex proprietary EPUB 3 JavaScript widgets disabled by offline security sandbox |
| Kindle / MOBI Document | .mobi | Rendering Notes | KF8/AZW3 CSS layout fidelity simplified into standardized reflowable HTML sections |
| Kobo EPUB | .kepub.epub, .kepub | Rendering Notes | Kobo proprietary store sync metadata ignored in offline mode |
| FictionBook 2 | .fb2 | Rendering Notes | Custom inline stylesheets in FB2 poems/epigraphs normalized to active reader theme |
| Compressed FictionBook (FBZ) | .fbz | Rendering Notes | Multi-book FBZ archives open the first encountered .fb2 entry |
| DjVu Document | .djvu | Rendering Notes | Hidden OCR text layer search is basic; high-DPI zoom requires memory pagination |
| Compiled HTML Help (CHM) | .chm | Rendering Notes | Proprietary MS HTML Help index files (.hhk) may have partial hierarchy fidelity |
| Portable Document Format | .pdf | Rendering Notes | Form field filling and interactive digital signatures not supported (read-only) |
| Plain Text Document | .txt | Rendering Notes | Lacks structural chapter TOC unless formatted with standardized line dividers |
| Markdown Document | .md | Rendering Notes | Complex LaTeX math blocks rendered as preformatted code blocks |
| Microsoft Word (DOCX) | .docx | Rendering Notes | Complex Word floating shape canvas and WordArt rendered inline |
| Microsoft Word 97-2003 (DOC) | .doc | Rendering Notes | Proprietary binary drawing shapes and complex tables rendered as sequential text runs |
| OpenDocument Text (ODT) | .odt | Rendering Notes | Frames with absolute page positioning rendered sequentially in flow order |
| Rich Text Format (RTF) | .rtf | Rendering Notes | Complex RTF drawing objects (\do) and nested tables flattened |
| XML Paper Specification (XPS) | .xps | Rendering Notes | Proprietary OpenType obfuscated font GUIDs may fall back to system sans-serif |
| Comma-Separated Values | .csv | Rendering Notes | Single sheet representation without formula computation |
| Tab-Separated Values | .tsv | Rendering Notes | Single sheet layout |
| Microsoft Excel (XLSX) | .xlsx | Rendering Notes | Displays calculated values; live Excel formula calculation engine not executed |
| Microsoft Excel 97-2003 (XLS) | .xls | Rendering Notes | Legacy charts and pivot tables omitted; cell values and strings rendered accurately |
| OpenDocument Spreadsheet (ODS) | .ods | Rendering Notes | Complex formula matrices display stored text values |
| Macro-Enabled Excel Workbook (XLSM) | .xlsm | Security & DRM | Macros are completely inert; user macros cannot run |
| Microsoft Excel Template (XLTX) | .xltx | Rendering Notes | Saved formulas display pre-calculated default values |
| Microsoft Excel Binary Workbook (XLSB) | .xlsb | Rendering Notes | Cell comments and advanced chart shapes not displayed |
| Microsoft PowerPoint (PPTX) | .pptx | Rendering Notes | Rendered as structured slide cards with text, headings, and images; complex animations and transitions omitted |
| Microsoft PowerPoint 97-2003 (PPT) | .ppt | Rendering Notes | Legacy binary drawing shapes simplified into clean slide text sections |
| OpenDocument Presentation (ODP) | .odp | Rendering Notes | Slide card view without vector shape morphing animations |
| PowerPoint Slide Show (PPSX) | .ppsx | Rendering Notes | Displays slides sequentially as reader cards |
| Comic Book Archive (CBZ) | .cbz | Security & DRM | Encrypted ZIP archives require password entry or are rejected |
| Comic Book Archive (CBR) | .cbr | Rendering Notes | Android RarExtractor currently supports uncompressed and RAR4 standard streams; RAR5 solid archives have documented limitations |
| Comic Book Archive (CBT) | .cbt | Rendering Notes | Sparse TAR records normalized |
| Comic Book Archive (CB7) | .cb7 | Rendering Notes | Complex multi-volume solid 7Z archives not supported offline |
| JPEG Image | .jpg, .jpeg | Rendering Notes | Single image document view |
| Portable Network Graphics (PNG) | .png | Rendering Notes | Single image document view |
| WebP Image | .webp | Rendering Notes | Animated WebP displays the primary frame in static reader mode |
| Graphics Interchange Format (GIF) | .gif | Rendering Notes | Animated GIFs play in an offline loop without scrub controls |
| Windows Bitmap (BMP) | .bmp | Rendering Notes | Uncompressed high-resolution BMPs consume memory proportional to resolution |
| Scalable Vector Graphics (SVG) | .svg | Security & DRM | Embedded animations (<animate>) disabled by offline security sanitizer |
| Tagged Image File Format (TIFF) | .tiff, .tif | Rendering Notes | Multi-page TIFF documents currently display the primary image frame |
| AV1 Image File Format (AVIF) | .avif | Rendering Notes | Android 10/11 devices without hardware AV1 decoder require platform codec fallback |
| High Efficiency Image Container (HEIC) | .heic | Rendering Notes | Apple live photo video tracks ignored (displays primary high-res still) |
| High Efficiency Image Format (HEIF) | .heif | Rendering Notes | Multi-frame image sequences display the primary still frame |
| HTML Document | .html, .htm | Security & DRM | Interactive web forms and client-side JavaScript apps rendered as static documents |
| MHTML Web Archive | .mht, .mhtml | Security & DRM | Dynamic web scripts embedded in saved archives disabled for privacy |
| XML Document | .xml | Rendering Notes | Display mode presents syntax-highlighted hierarchical tree rather than arbitrary XSLT layouts |
| JSON Document | .json | Rendering Notes | Files larger than 20MB load with virtualization |
| YAML Document | .yaml, .yml | Rendering Notes | Multi-document streams separated by "---" rendered sequentially |
| Log File | .log | Rendering Notes | Files > 50MB view latest windowed segments |
| Email Message (EML) | .eml | Security & DRM | S/MIME encrypted email bodies require external certificate configuration |
| vCard Contact (VCF) | .vcf | Rendering Notes | Multi-contact address books display contacts as sequential cards |
| iCalendar Event (ICS) | .ics | Rendering Notes | Read-only schedule inspection; calendar writing requires user system app export |
| ZIP Archive Container | .zip | Security & DRM | Archive container only; directly opened archives inspect internal entries rather than rendering as a single book. |
| RAR Archive Container | .rar | Security & DRM | Archive container only; directly opened archives inspect internal entries rather than rendering as a single book. |
| 7-Zip Archive Container | .7z | Security & DRM | Archive container only; directly opened archives inspect internal entries rather than rendering as a single book. |
