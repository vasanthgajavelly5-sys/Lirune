# Privacy & Data-Handling Compliance Audit — Lirune Reader

**Date:** 2026-12-06  
**Reference Disclosures:** [`PRIVACY.md`](PRIVACY.md), [`docs/PRIVACY.md`](docs/PRIVACY.md)

---

## 1. Data Inventory & Actual Runtime Behaviour

| Data Category | Storage Location | Encrypted / Sandboxed | Transmitted Off Device? | Survives Uninstall? | Verified Alignment with `PRIVACY.md` |
|---|---|---|---|---|---|
| **Imported Books & Managed Copies** | Desktop: userData managed storage; Mobile: app-private `files/books/` or authorized SAF URI | OS user-profile / app sandbox (`android:allowBackup="false"`) | **Never** | Desktop: userData unless purged; Android: removed on uninstall | **Aligned** |
| **Reading Progress, Bookmarks, Notes, Highlights, Dictionary Vocabulary** | Desktop: IndexedDB (`NoveraDB`) + minimal `localStorage` pre-paint theme keys (`lirune-app-theme`, `lirune-app-theme-mode`); Mobile: local SQLite via `expo-sqlite` | App-private local DB | **Never** | Desktop: local storage unless cleared; Mobile: removed on uninstall | **Aligned** |
| **Settings & Preferences** | Desktop: `NoveraDB` prefs store; Mobile: SQLite preferences table | App-private | **Never** | Same as above | **Aligned** |
| **Diagnostic Logs** | `mobile/utils/logger.ts` (`redactSensitive`) strips file paths, filenames, Android `content://` URIs, Windows paths, and query tokens; tested in `mobile/tests/auditSecurity.test.ts` | Local console/stdout only; no crash reporting SDK | **Never** | Ephemeral | **Aligned** |
| **Device Storage Permissions (Android)** | `MANAGE_EXTERNAL_STORAGE` optional for Phone/Folder scan (`AndroidManifest.xml`), while SAF picker works without it (`Allow Storage Access` -> `Not now` -> `Proceed without`) | Explicit user prompt & OS Settings toggle; `INTERNET` removed in Release APK | **Never** | Revocable anytime in OS Settings | **Aligned (see note below)** |

---

## 2. Accuracy Verification Against `PRIVACY.md`

1. **"No Internet Permission" (Android):** **VERIFIED** via `scripts/check-apk-offline.js` against freshly built `app-release.apk`.
2. **"Zero Telemetry, No Accounts, No Cloud Sync":** **VERIFIED** via dependency tree, AndroidManifest plugin stripping `expo.modules.updates.*`, strict Desktop CSP (`connect-src 'self'`), and Gitleaks/audit checks.
3. **"DRM Policy":** **VERIFIED** (`validate-corpus.js` and `archivePipeline` / ingestion reject `META-INF/rights.xml` and `encryption.xml`).
4. **Clarifications Recommended for `PRIVACY.md` before Store / Public Release:**
   - **Wordings on "All typefaces... vendored locally":** `@expo/vector-icons` icon fonts (`Ionicons.ttf`, etc.) and `pdfjs-dist` standard fallback fonts (`Foxit*`, `LiberationSans*`) are vendored locally, while app/reader UI typography stacks use OS-local system fonts + optional user-imported local `.ttf`/`.otf` files cleanly without external font requests (`fonts.googleapis.com` / Google Fonts return **0 hits**). Clarifying *"All icons, rendering engines, fallback PDF fonts, and dictionary data are bundled locally; reading typography uses device system fonts or user-imported local font files"* improves legal precision.
   - **Android Permission Disclosure:** Document both storage paths clearly: standard Android SAF / file-picker mode (no broad storage permission) and optional GitHub-APK `MANAGE_EXTERNAL_STORAGE` folder-browsing mode (excluded when built with non-all-files Play profile). Note if future Google Play builds are planned, `isAllFiles` should be `false`.
