# Privacy & Data-Handling Compliance Audit — Lirune Reader

**Date:** 2026-12-06  
**Disclosures Updated & Verified:** [`PRIVACY.md`](file:///c:/lirune/PRIVACY.md), [`docs/PRIVACY.md`](file:///c:/lirune/docs/PRIVACY.md)

---

## 1. Runtime Privacy & Network Revalidation

1. **Source URL & Endpoint Audit:** All `http://` / `https://` string occurrences across `main.js`, `preload.js`, `js/`, `mobile/app/`, `mobile/components/`, and `mobile/services/` are strictly W3C/IDPF XML namespaces, security URL-blocking constants (`allowReaderNavigation`), or the explicit user-initiated Buy Me a Coffee external browser prompt (`index.html`, `about.tsx`). Zero analytics, crash-reporting, telemetry, or CDN endpoints exist.
2. **Desktop Content Security Policy & Navigation:** `default-src 'self'` / `connect-src 'self'` and main-process `will-navigate` / `setWindowOpenHandler` restrictions stay intact (`npm test` security specs pass).
3. **Android Release APK Offline Enforcement:** `mobile/android/app/src/release/AndroidManifest.xml` strips `android.permission.INTERNET` (`tools:node="remove"`) and `withLiruneStorage` strips `expo.modules.updates.*` metadata; verified directly via `scripts/check-apk-offline.js`.
4. **Mobile Reader WebView Isolation:** `READER_WEBVIEW_PROPS` + `allowReaderNavigation` + `withReaderCsp` block remote `http://`/`https://`, `intent://`, and cross-file navigation from document content (`mobile/tests/` verified).
5. **Log & Path Redaction:** `mobile/utils/logger.ts` redacts Windows paths, `content://` URIs, and filenames (`mobile/tests/auditSecurity.test.ts` verified).

---

## 2. Updated Accuracy in `PRIVACY.md` & `docs/PRIVACY.md`

Both privacy documents were updated in Phase 7 to remove earlier imprecise wording:
- **Font wording corrected:** Clarifies that UI icons, PDF standard fallback fonts (`Foxit*`, `LiberationSans*`), and Webster's 1913 dictionary data are bundled locally, while reading typography uses OS system fonts or user-imported local `.ttf`/`.otf` files cleanly offline.
- **Two Android file-access modes clearly disclosed:**
  1. **Standard SAF / File Picker Mode:** Imports books/folders without requesting broad device storage permissions.
  2. **Optional Folder-Browsing Mode (`MANAGE_EXTERNAL_STORAGE`):** Explicit user opt-in in Android Settings for the GitHub-distributed APK to scan local phone folders; declining `"Not now"` -> `"Proceed without"` preserves full library and reader functionality via SAF.
- **PST/OST reference hygiene:** Clarifies `.pst`/`.ost` exclusion alongside `pst-parser` removal.
