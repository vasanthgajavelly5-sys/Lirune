# Lirune Reader — Code Architecture Overview

- **Desktop (Windows / Electron):** `Lirune Reader` (`lirune`, `v6.2.2`, `appId: com.novera.reader`)
- **Mobile (Android / Expo + React Native + Kotlin; iOS paused):** `Lirune Reader` (`com.lirune.reader`, `v5.2.2`, `versionCode 22`)
- **License:** `GPL-3.0-only`
- **Package Scope:** Source code only (`C:\lirune`) — excludes dependencies (`node_modules`), generated native build outputs (`mobile/android`), installers/APKs, binary assets (`assets/`, `mobile/assets/`, `fonts/`), test fixtures, QA evidence, private/internal reports, and the vendored `mobile/services/pdf/pdfjsAssets.ts` payload (regenerated via `cd mobile && npm run gen:pdfjs`).

---

## 1. Repository & Platform Separation

Lirune Reader uses a dual-platform offline-first architecture inside a single repository while enforcing strict dependency boundaries via `.dependency-cruiser.cjs`:

- **Windows Desktop (`main.js`, `preload.js`, `index.html`, `js/`, `css/`):** Electron (`^45.5.0`) main process + sandboxed Chromium renderer using vanilla modular JS (IIFE modules loaded in deterministic order by `index.html`), IndexedDB (`NoveraDB`), and local filesystem book/archive storage.
- **Mobile (`mobile/`):** Expo SDK (`~58.1.1`) / React Native (`0.88.1`) / Expo Router typed-routes app written in TypeScript, backed by Zustand state stores, `expo-sqlite` (`lirune.db` in WAL mode), React Native WebView / native readers, and custom Expo config plugins + Kotlin native modules (`mobile/plugins/`). Note that iOS device distribution is paused; existing iOS source/UI test artifacts (`mobile/plugins/native/lirune-ios-tests/`, `mobile/scripts/setup-ios-uitests.rb`, `.github/workflows/ios-build.yml`) remain in place.
- **Cross-Platform Shared Modules (`shared/`):** Pure framework-free modules (`shared/archiveIndex.js`, `shared/autoScrollState.js`, `shared/greeting.js`, `shared/metadataOverrides.js`, `shared/pptxCanvas.js`, `shared/reader-themes.json`, `shared/zipSafety.js`) shared cleanly between Desktop (`<script>` / `require`) and Mobile (via `mobile/metro.config.js` `watchFolders`).
- **Build, CI & Quality Tooling (`scripts/`, `build/installer.nsh`, `test/`, `.github/`):** Packaging (`build-win.js`, `build-store.js`, `build-android.ps1`), contract/modernization/security checks (`check-modernization.js`, `check-apk-offline.js`, `lint.js`, `check-types.js`), Desktop unit/integration/E2E tests (`test/`), and GitHub Actions workflows (`.github/workflows/`).

Strict isolation rules in `.dependency-cruiser.cjs` forbid:
1. Circular dependencies (`no-circular`).
2. Desktop importing from `mobile/` (`desktop-no-mobile-imports`).
3. Mobile runtime modules importing Desktop modules directly (`mobile-no-desktop-imports`), keeping sharing explicitly scoped to `shared/`.

---

## 2. Windows Desktop Architecture (Electron)

### 2.1 Process & Security Model (`main.js`, `preload.js`)
- **Single Instance & Lifecycle (`main.js`):** Claims `app.requestSingleInstanceLock()`, handles `second-instance` OS file-open intents, strips `ELECTRON_RUN_AS_NODE` / `ELECTRON_NO_ASAR` if invoked via Node, and manages the `BrowserWindow` lifecycle with `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`.
- **IPC Bridge (`preload.js`):** Exposes a strict allowlisted `contextBridge` API on both `window.liruneDesktop` and backwards-compatible `window.noveraDesktop`:
  - Native dialogs (`dialog:open-files`, `dialog:open-direct-file`, `dialog:open-folder`, `dialog:open-archive`, `dialog:save-signed-pdf`).
  - Managed storage (`fs:save-book`, `fs:delete-book`, `fs:read-managed-book`, `fs:list-managed-books`, `fs:inspect-managed-book`, `fs:delete-orphan-files`) anchored by `scripts/storage-contract.js` (`fingerprintBuffer`, `storageIdForFingerprint`).
  - Direct-open path tokens (`authorizeBookPath`, `isBookPathAuthorized`, and `consumeAuthorizedBookPath` with a 5-minute TTL `PENDING_PATH_TTL_MS`) so renderer code cannot read arbitrary OS paths; `archive:inspect`, `archive:extract`, and `archive:import-managed` require authorization.
  - Managed & temporary archive operations (`archive:inspect`, `archive:extract`, `archive:import-managed`, `archive:list-entries`, `archive:extract-entry-temp`, `archive:cleanup-temp`), RAR/XLSB/HEIF native helpers, offline dictionary lookup (`dictionary:*`), window controls, and `pdf-lib` signed PDF output (`fs:write-signed-pdf`).
- **CSP & Navigation Lockdown (`index.html`, `main.js`):** Disallows remote execution (`default-src 'self'; object-src 'none'; form-action 'none'`), blocks unexpected `will-navigate` / `setWindowOpenHandler`, and keeps everything offline.

### 2.2 Desktop Boot & Layered Modules (`index.html`, `js/`)
`index.html` loads stylesheets (`css/tokens.css`, `base.css`, `components.css`, `library.css`, `reader.css`, `panels.css`, `design-system.css`) and libraries (`jszip`, `epubjs`, `pdfjs-dist` via `js/reader/pdfjs-loader.js`, `cfb`, `pdf-lib`), followed by application modules:

1. **Core Services & State (`js/`):**
   - `js/utils.js`: DOM helpers, escaping/sanitization utilities, custom `<select>` enhancement, toast action callbacks.
   - `js/db.js` (`NoveraDB`): IndexedDB (`NoveraDB` v5) object stores for `books` (with `series`, `finishedAt` indexes), `annotations` (highlights/notes/bookmarks), `preferences`, `collections`, and `archives`.
   - `js/formats.js` (`BookFormat`): Authoritative magic-byte (`SIGNATURES`) + container/extension detector (`FORMATS` catalogue covering EPUB/KEPUB, PDF, CBZ/CBR/CBT/CB7, FB2/FBZ, MOBI/AZW/AZW3, DJVU, XPS/OXPS, DOCX/DOC/ODT/RTF/WPS, XLSX/XLSB/XLS/ODS/CSV/TSV, PPTX/PPT/PPSX/ODP, iWork Pages/Numbers/Keynote, CHM, Markdown/TXT/HTML/JSON/XML/YAML/LOG, EML/MSG/MBOX/MHT, VCF/ICS, and images including HEIC/HEIF/AVIF/SVG).
   - `js/i18n.js`, `js/themes.js`, `js/theme-init.js`, `js/appPrefs.js`, `js/settings.js`, `js/settingsUI.js`: Offline localization (`LiruneI18n`, `LTR`/`RTL` document direction), theme palettes, typography, preferences, and Settings drawer UI.
2. **Library & Ingestion (`js/library.js`, `js/library/backgroundQueue.js`, `js/greeting.js`):**
   - Renders the grid/list library, pinned filter/sort toolbar, dedicated `#collections-view` shelf/detail manager (`create`/`rename`/`delete`/book membership), virtual archive containers (`shared/archiveIndex.js`), and background import queue (`backgroundQueue.js`).
   - Coordinates with `main.js` managed book/archive storage without importing files when opened directly (`App.openDirectReader`).
3. **Unified Reader (`js/reader/readerController.js` + adapters):**
   - `Reader` maps detected format IDs in `ADAPTERS` to unified adapter contracts (`EpubReaderAdapter`, `PdfAdapter`, `CbzAdapter`, `ArchiveComicAdapter`, `ImageAdapter`, `ExpansionAdapters`, `SpreadsheetAdapter`, `PresentationAdapter`, `IWorkAdapter`, `XpsAdapter`, `LegacySpreadsheetAdapter`, `LegacyOfficeAdapter`, `MsgAdapter`, `DocxAdapter`, `OdtAdapter`, `RtfAdapter`, `MarkdownAdapter`, `MobiAdapter`, `DocAdapter`, `ChmAdapter`, `DjvuAdapter`, `TextAdapter`, `HtmlAdapter`, `Fb2Adapter`).
   - `readerController.js` owns common reader UX: progress tracking, TOC navigation, in-document search, zoom (`js/reader/zoomControl.js`), bookmarks/highlights, `ReadAloud` (`js/readAloud.js`), `AutoScroll` (`js/autoScroll.js`), and PDF signing (`js/pdfSigning.js`).
4. **Application Coordinator (`js/app.js`):**
   - Initializes `ThemeManager`, `ReaderSettings`, `AppPrefs`, `ReadAloud`, `Library` in parallel, binds OS file-open listeners, keyboard shortcuts, drawers, search overlay, and optional restore-last-book behavior.

---

## 3. Mobile Architecture (Android / Expo / React Native)

### 3.1 Routing & Initialization (`mobile/app/`)
Uses `expo-router` file-based routing:
- `mobile/app/_layout.tsx`: Wraps app in `GestureHandlerRootView` and `ThemeProvider`. Holds splash screen until `canHideSplashScreen({ settingsLoaded, libraryLoaded })` is satisfied, loads SQLite/settings/library/user dictionaries, schedules post-paint housekeeping, and normalizes incoming Android `VIEW`/`SEND` intents into temporary/resolved reader sessions.
- **Tabs & Screens (`mobile/app/(tabs)/` and `mobile/app/`):**
  - `(tabs)/_layout.tsx` + `components/navigation/LiruneBottomTabBar.tsx`: Reanimated floating capsule bottom bar (`library`, `folders`, `collections`, `settings`).
  - `(tabs)/index.tsx` & `(tabs)/library.tsx`: Main library shelf, `LibraryGreetingHeader`, `LibraryCategoryPills`, sorting, archive containers, and import modal triggers.
  - `folders/index.tsx` & `(tabs)/folders.tsx`: Local Android volume / directory browser, SAF folder access, and direct Scan Phone flows.
  - `(tabs)/collections.tsx`, `collection/[id].tsx` (paired with `components/collections/CollectionFormModal.tsx` & `CollectionBooksModal.tsx`), `(tabs)/annotations.tsx`, `(tabs)/vocabulary.tsx`, `(tabs)/statistics.tsx`, `(tabs)/search.tsx`, `(tabs)/settings.tsx`, `(tabs)/about.tsx`: Organization, dedicated collection view/rename, study tools, search, settings, and compact About screen.
  - `reader.tsx`: Full-screen reader dispatcher selecting the format-specific `*ReaderView` wrapped in `ReaderErrorBoundary`, paired with `ReaderControls`, `ChapterSheet`, `SearchSheet`, `SettingsSheet`, `AnnotationsSheet`, `ThumbnailsSheet`, `DictionaryModal`, `AutoScrollBar`, and `TtsControlsSheet`.

### 3.2 State & Persistence (`mobile/state/`, `mobile/repositories/`, `mobile/services/database/`)
- **State (`mobile/state/`):** Zustand stores for `libraryStore`, `readerStore`, `settingsStore`, `annotationStore`, `importQueueStore`, `scanStore`, plus coordination helpers `hydrationGuard.ts` and `progressPersistenceQueue.ts` (debounced/safe progress flushing).
- **Repository Layer (`mobile/repositories/`):** `BookRepository.ts` interface implemented by `SQLiteBookRepository.ts`. Persists books (series, seriesIndex, tags, finishedAt, metadataOverrides), virtual archive entries (`archbook::<archiveId>::<hash>`), collections (`book_collections`), `book_tags`, `reading_days` daily activity, bookmarks, highlights, notes, and streamed ZIP/JSON backups (`BackupService.ts`).
- **SQLite Engine (`mobile/services/database/Database.ts`):** Opens `lirune.db` via `expo-sqlite` with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`, running transactional schema migrations up to v5 (`books` extensions, `book_tags`, `reading_days`).
- **Localization & Reader Comfort Services (`mobile/i18n/`, `mobile/services/reader/`, `mobile/services/reading/`, `mobile/services/tts/`):**
  - `mobile/i18n/` (`en.ts`, starter `xx.ts`/`yy.ts`, `index.ts`, `useTranslation.ts`) powered offline by `expo-localization` with pluralization and `I18nManager` RTL support.
  - `mobile/services/reader/tapZones.ts`, `warmFilter.ts`, `pageNavigationBus.ts`, and `TtsService.ts` sleep timers (`timed` and `end_of_chapter`).
  - `mobile/services/reading/readingStats.ts`: DST-safe streak calculation, daily goal tracking, and 30-day chart series.

### 3.3 Domain Services & Security (`mobile/services/`, `mobile/models/`)
- **Format Detection & Parsing (`mobile/models/Book.ts`, `mobile/services/discovery/FormatDetector.ts`, format parsers):** Aligned format matrix with Desktop: dedicated parsers for `epub/` (`archive.ts`, `chapter.ts`, `markup.ts`, `navigation.ts`, `package.ts`, `packageCache.ts`, `scrollEngineV2.ts`, `zipPaths.ts`), `pdf/` (`pdfSigning.ts`, `escapeForTemplateLiteral.ts`), `archive/` (`ArchiveLibraryService.ts`, `LibArchive.ts`, `RarExtractor.ts`, `TarExtractor.ts`), `mobi/`, `djvu/`, `docx/`, `doc/`, `odt/`, `rtf/`, `chm/`, `xps/`, `iwork/`, `spreadsheet/`, `pptx/`, `odp/`, `email/`, `contacts/`, `csv/`, `structured/`, `legacy/`, and `txt/`.
- **Import & Source Resolution (`mobile/services/import/`, `mobile/services/storage/`):**
  - `ImportService.ts`: Single-lock picker flow (`base64: false` to avoid OOM on large books), magic-byte validation, SHA/duplicate detection (`duplicateCheck.ts`), internal app storage (`FileStorage.ts`), cover thumbnail extraction (`ThumbnailService.ts`), and archive container indexing.
  - `SourceResolver.ts` & `ScanAccess.ts`: Resolves local paths, `content://` URIs, virtual archive entries, and storage permissions across Android API levels.
- **Security & WebView Hardening (`mobile/services/security/`):**
  - `archiveBudget.ts`: Zip-slip path checks and decompression size/entry caps.
  - `sanitizeHtml.ts` & `webviewPolicy.ts`: Strips unsafe scripts/handlers and applies strict CSP (`withReaderCsp`) inside WebView-based readers.

### 3.4 Expo Config Plugins & Native Android Modules (`mobile/plugins/`)
Because `mobile/android/` is generated by `npx expo prebuild --clean`, custom native behavior lives permanently in `mobile/plugins/`:
- `withLiruneStorage.js` + `native/lirune-storage/*.kt`:
  - Injects `ArchiveBrowser.kt`, `BookSession.kt`, `FormatRegistry.kt`, `Ingestor.kt`, `LiruneStorageModule.kt`, `LiruneStoragePackage.kt`, `Scanner.kt`, `SourceManager.kt`, `StorageBackend.kt`, `StorageScanEngine.kt` into `com.lirune.reader.storage` and registers `LiruneStoragePackage` in `MainApplication.kt`.
  - Patches `MainActivity.kt` (`normalizeIntent`) to normalize `ACTION_VIEW` / `ACTION_SEND` `clipData` / `EXTRA_STREAM` URIs on `onCreate` and `onNewIntent`.
  - Configures `AndroidManifest.xml` intent filters, strips disallowed media/write permissions, and writes `app/src/release/AndroidManifest.xml` removing `INTERNET`, `SYSTEM_ALERT_WINDOW`, and `WRITE_EXTERNAL_STORAGE` (enforced offline release gate via `scripts/check-apk-offline.js`).
- `withLiruneScreen.js` + `native/lirune-screen/LiruneScreenModule.kt`: Native screen brightness / keep-awake / immersive helpers.
- `withVolumeKeys.js` + `native/lirune-volume/LiruneVolumeKeys{Module,Package}.kt`: Native hardware volume key page-turn event capture gated cleanly to active reader sessions.
- `withCutoutMode.js`, `withAndroidConfigChanges.js`, `withReleaseSigning.js`, `withLegalNotices.js`, `withWindowsShortCxxPath.js`, and `expo-localization`: Display cutout, configChanges continuity, keystore wiring, bundled legal notices, Windows CMake/Ninja short-path support, and offline OS locale resolution.

---

## 4. Build, Testing & Verification Scripts

- **Desktop Tests & Checks (`package.json`, `scripts/`, `test/`):**
  - `npm run lint` (ESLint + Prettier), `npm run check:types` (`tsconfig.desktop.json`), `npm run check:modernization`, `dependency-cruiser` (no circular deps / platform leakage).
  - `npm test` (unit + integration in `test/`), `npm run test:e2e` (Electron CDP live harness in `test/e2e/`), and `scripts/validate-windows-release.bat` (end-to-end sequential release validation with log capture and optional `--with-package` artifact checks).
- **Mobile Tests & Build (`mobile/package.json`):**
  - `npm test` (Node test runner over `mobile/tests/**/*.test.ts`), `npm run typecheck` (`tsc --noEmit`), `npm run lint`.
  - `npm run gen:pdfjs` / `gen:notices` regenerate excluded/generated assets before bundling (`gradlew assembleRelease` or `expo run:android`).
  - `mobile/e2e/*.yaml` contains Maestro UI end-to-end flows.
