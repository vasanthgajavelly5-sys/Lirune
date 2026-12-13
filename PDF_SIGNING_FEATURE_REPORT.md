# PDF Signing Feature Report

**Updated Date:** 2026-12-13  
**Applies to:** Windows Desktop (`6.1.1`) & Android Mobile (`5.1.1`, `versionCode 16`); iOS (`5.1.0` — **PAUSED**)

## Implementation

- **Windows Desktop (`js/pdfSigning.js`, `main.js`):**
  - `Sign PDF` action in the PDF reader toolbar.
  - Mouse/touch/stylus drawing on a transparent signature canvas plus PNG/JPEG signature-image import with preview and a 10 MB size limit.
  - Page selection, signature width, normalized X/Y placement, local `pdf-lib@1.17.1` embedding into a separate copy via Save dialog, never overwriting the source PDF.
  - Re-parses saved bytes via `PDFDocument.load` before reporting success.
- **Android Mobile (`mobile/components/reader/PdfSigningModal.tsx`, `mobile/services/pdf/pdfSigning.ts`, `PdfReaderView.tsx`):**
  - Touch/stylus WebView drawing pad, PNG/JPEG magic-byte validated import, drag/page/width placement, zoom/page-coordinate awareness, and non-overwrite separate signed copy save via Storage Access Framework.
- **Scope Note:** Non-PKI visible electronic signature placement only; never transmitted to remote servers and makes no cryptographic CA signer-identity claim.

## Platform Status

- **Windows Desktop:** Implemented and live-verified via `test/unit/pdf-signing.test.js` and installed Electron CDP GUI QA (`6.1.1` candidate).
- **Android Mobile:** Implemented and live-verified via `mobile/tests/pdfSigningAndUiParity.test.ts` and Android emulator GUI touch drawing QA.
- **iOS Mobile:** **PAUSED** — source preserved; device builds and tests frozen per explicit user directive.

## Verification

- Desktop full automated suite (`npm test` & `npm run test:e2e`), `check:types`, `check:modernization`, and `pack` tracked in `FINAL_ENGINEERING_TEST_REPORT.md`.
- Mobile ESLint (`0` errors), strict TypeScript (`0` errors), and `mobile/tests/pdfSigningAndUiParity.test.ts` tracked in `FINAL_ENGINEERING_TEST_REPORT.md`.
