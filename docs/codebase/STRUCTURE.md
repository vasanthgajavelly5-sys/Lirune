# Complete File and Directory Map

## Product orientation

The product is Lirune Reader, with two maintained application targets in this checkout: Windows/Electron at the root and Android/Expo under `mobile/`. The presence of a ZIP, EPUB, APK, image, screenshot, or report does not make that file a product application. Files under `test-fixtures/`, `mobile/test-fixtures/`, and `Lirune-Android-RealFile-QA/` are input samples for QA. `reports/` and `mobile/internal/` hold QA/release history. `node_modules/`, `mobile/node_modules/`, `mobile/android/`, `dist/`, `.expo/`, and `.qa-userdata/` are dependencies, generated/build output, or local runtime data; they are not maintained application source.

## Top-level map

| Path | Purpose |
|---|---|
| `main.js`, `preload.js`, `index.html` | Electron main process, narrow IPC bridge, and renderer shell |
| `js/`, `css/`, `assets/`, `shared/` | Desktop renderer/domain logic, styles, product icons, shared theme data |
| `mobile/` | Expo/React Native Android and mobile implementation; has independent manifest and lockfile |
| `scripts/`, `build/`, `Launch-Lirune.bat`, `start-emulator.bat` | Validation, corpus/release tooling, installer resources, launch/build helpers |
| `test/`, `test-fixtures/`, `qa/`, `Lirune-Android-RealFile-QA/` | Desktop tests, synthetic fixture inputs, manual/live QA scripts, real-file QA corpus |
| `docs/`, `reports/` | Architecture/policy/release instructions and recorded QA evidence |
| `.github/` | CI, release, dependency, and security automation |
| `package.json`, `package-lock.json`, `mobile/package.json`, `mobile/package-lock.json` | Separate desktop and mobile package definitions |
| `README.md`, `AGENTS.md`, `DEVELOPMENT_STANDARDS.md`, `CODE_QUALITY_CHECKLIST.md`, `DEPENDENCY_POLICY.md` | Product and contributor instructions; read these before changes |

## Desktop file map

| Area | Files and responsibility |
|---|---|
| Application bootstrap | `main.js` owns Electron lifecycle, window, Windows file-open handling, IPC handlers and managed file access; `preload.js` exposes the restricted renderer API; `index.html` wires renderer scripts and markup |
| Core renderer | `js/app.js` bootstraps UI; `js/library.js` handles library/import/list interaction; `js/db.js` IndexedDB; `js/epubLoader.js` EPUB runtime; `js/formats.js` extension/signature/catalog logic; `js/appPrefs.js`, `js/settings.js`, `js/settingsUI.js`, `js/themes.js`, `js/theme-init.js`, `js/utils.js`, `js/readAloud.js` support preferences, appearance and shared UI |
| Reader engine | `js/reader/readerController.js` selects adapters and coordinates controls; `documentAdapter.js` is the shared document-reader base; other `js/reader/*Adapter.js` files implement the format-specific engines; `zoomControl.js` is shared zoom UI |
| Reader adapter inventory | `archiveComicAdapter.js`, `cbzAdapter.js`, `docAdapters.js`, `epubAdapter.js`, `expansionAdapters.js`, `flowAdapters.js`, `imageAdapter.js`, `iworkAdapter.js`, `legacyOfficeAdapter.js`, `legacySpreadsheetAdapter.js`, `markdownAdapter.js`, `mobiAdapter.js`, `msgAdapter.js`, `officeAdapters.js`, `pdfAdapter.js`, `pdfjs-loader.js`, `presentationAdapter.js`, `pstAdapter.js`, `spreadsheetAdapter.js`, `xpsAdapter.js` |
| Desktop styling/data | `css/` contains base, design tokens, components, reader, library and panel styles; `shared/reader-themes.json` supplies shared reader theme data; `assets/` contains app/store icons |
| OS/build integration | `build/installer.nsh`, `build/appx/*`, `scripts/nsis-include.nsh`, `scripts/build-win.js`, `scripts/build-store.js`, `scripts/builder-env-hook.js`, `Launch-Lirune.bat` |

## Mobile file map

| Directory | Responsibility |
|---|---|
| `mobile/app/` | Expo Router routes: root initialization/file intents, tab screens, reader route, folder route, not-found route |
| `mobile/components/` | Shared UI, navigation, dialogs/modals, folder/library UI, and format-specific reader views |
| `mobile/services/` | Import, discovery/metadata, security, storage/database, EPUB parsing/render assembly, and per-format parser modules |
| `mobile/repositories/` | BookRepository contract and SQLite implementation |
| `mobile/state/` | Zustand stores and progress/import/hydration coordination |
| `mobile/models/`, `mobile/types/` | Book/capability domain models and type declarations |
| `mobile/hooks/`, `mobile/utils/`, `mobile/theme/` | Shared React hooks, utility code, theme tokens/context |
| `mobile/plugins/` | Expo config plugins for storage/screen/window/build configuration/signing |
| `mobile/scripts/` | PDF.js generation/integrity, runtime smoke and QC/build helpers |
| `mobile/tests/` | Mobile unit/integration and parser/runtime regression tests |
| `mobile/e2e/` | YAML-driven Android UI scenarios; separate from Node test suite |
| `mobile/assets/` | App icons, splash assets and offline dictionary content |
| `mobile/internal/` | Investigation notes, release/QA reports and screenshots; not runtime modules |

### Important mobile source paths

- Boot and incoming files: `mobile/app/_layout.tsx`, `mobile/App.tsx`, `mobile/services/import/ImportService.ts`.
- Library, database and file access: `mobile/state/libraryStore.ts`, `mobile/repositories/SQLiteBookRepository.ts`, `mobile/services/database/Database.ts`, `mobile/services/storage/FileStorage.ts`, `NativeStorageBridge.ts`, `SourceResolver.ts`, `ScanAccess.ts`.
- Reader route and state: `mobile/app/reader.tsx`, `mobile/state/readerStore.ts`, `mobile/components/reader/`.
- EPUB pipeline: `mobile/services/epub/` (archive/package/navigation/chapter/markup/inline styles/reader document/geometry/scroll engine).
- Format discovery and metadata: `mobile/services/discovery/`, `mobile/services/metadata/MetadataExtractor.ts`.
- Security boundaries: `mobile/services/security/`, plus `mobile/plugins/` and Android manifest configuration.

## Tests, QA inputs, and reports are not app source

- `test/` is desktop automated test source; `test-fixtures/zip-suite/` contains intentionally constructed ZIP/APK/AAB/JAR/Office/comic inputs, including malformed and malicious cases.
- `mobile/tests/` is mobile automated test source; `mobile/test-fixtures/` contains EPUB/document inputs. `mobile/e2e/*.yaml` describes device UI scenarios.
- `Lirune-Android-RealFile-QA/` is a real-file corpus plus generator/verifier scripts; the `.zip`, `.pdf`, `.cbz` and document files are samples, not executable app code.
- `qa/` and `scripts/run_*acceptance*` contain desktop/live QA drivers. `reports/` contains saved result records/screenshots for named audit/release runs. `mobile/internal/` contains mobile notes/evidence.
- `artifacts/`, `dist/`, `.qa-userdata/`, `mobile/android/`, `mobile/dist/`, `mobile/.expo/`, and any `node_modules/` are outputs/local state/dependencies (some ignored and not in the tracked-file index). Do not treat them as the source product.

## Entrypoints and selection

- Desktop: `package.json` main=`main.js`; `main.js` creates the app window loading `index.html`; script tags in `index.html` establish renderer globals/order; `js/reader/readerController.js` routes detected format IDs to adapters.
- Mobile: `mobile/package.json` main=`expo-router/entry`; file routes under `mobile/app/`; `mobile/app/_layout.tsx` initializes app state and receives OS links/intents.
- Native Android Java/Kotlin project files under `mobile/android/` are generated/ignored in this checkout. Source of config plugins is `mobile/plugins/`; native build configuration is produced by Expo prebuild.

## Naming/organization

Desktop files generally use camelCase; mobile screen/service/model files use PascalCase for components/types and camelCase for hooks/utilities/routes; route names are filesystem paths. Desktop adapters are organized by format family under `js/reader/`; mobile code is organized by responsibility directories and format parser subdirectories. Mobile TS path aliases `@/*` resolve to the `mobile/` root via `mobile/tsconfig.json`.

## Complete tracked-file index

The index below lists every path returned by `git ls-files` at the time this map was prepared. The directory responsibility tables above describe each path's role; file names are preserved exactly. Binary fixture/report paths are explicitly data/evidence, not product code. Ignored dependency/build/runtime trees are intentionally excluded from Git's source index.

<!-- TRACKED_FILE_INDEX -->

## Evidence

- `git ls-files` (complete index below; 1,149 tracked paths)
- `package.json`, `mobile/package.json`, `.gitignore`, `mobile/.gitignore`
- `main.js`, `preload.js`, `index.html`, `mobile/app/_layout.tsx`, `mobile/app.json`
- `test-fixtures/`, `mobile/test-fixtures/`, `Lirune-Android-RealFile-QA/`, `reports/`

### Every tracked path at mapping time

Each row below gives the exact Git-tracked path and its directory-derived role. See the maps above for the behavior and call paths. This inventory includes evidence and fixture data so they cannot be mistaken for product source. It excludes ignored/untracked dependency and build trees.

| Path | Role |
|---|---|
| `.github/FUNDING.yml` | CI/security/dependency automation |
| `.github/agents/lirune-gemini38-code-auditor.agent.md` | CI/security/dependency automation |
| `.github/dependabot.yml` | CI/security/dependency automation |
| `.github/workflows/ci.yml` | CI/security/dependency automation |
| `.github/workflows/codeql.yml` | CI/security/dependency automation |
| `.github/workflows/dependency-review.yml` | CI/security/dependency automation |
| `.github/workflows/gitleaks.yml` | CI/security/dependency automation |
| `.github/workflows/notify-website-release.yml` | CI/security/dependency automation |
| `.github/workflows/package-validation.yml` | CI/security/dependency automation |
| `.github/workflows/release-gate.yml` | CI/security/dependency automation |
| `.github/workflows/release-integrity.yml` | CI/security/dependency automation |
| `.gitignore` | Root product/config/documentation file |
| `.gitleaksignore` | Root product/config/documentation file |
| `AGENTS.md` | Root product/config/documentation file |
| `ANDROID_ARCHITECTURE.md` | Root product/config/documentation file |
| `CHANGELOG.md` | Root product/config/documentation file |
| `CODE_OF_CONDUCT.md` | Root product/config/documentation file |
| `CODE_QUALITY_CHECKLIST.md` | Root product/config/documentation file |
| `CONTRIBUTING.md` | Root product/config/documentation file |
| `COPYRIGHT.md` | Root product/config/documentation file |
| `DEPENDENCY_POLICY.md` | Root product/config/documentation file |
| `DEVELOPMENT_STANDARDS.md` | Root product/config/documentation file |
| `IP_LICENSE_AUDIT.md` | Root product/config/documentation file |
| `LICENSE` | Root product/config/documentation file |
| `Launch-Lirune.bat` | Root product/config/documentation file |
| `Lirune-Android-RealFile-QA/README.md` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/edge/epub-in-zip.zip` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/edge/latin1-encoded.txt` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/edge/unsupported.cbr` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/edge/unsupported.mobi` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/edge/utf16le-encoded.txt` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/generate_corpus.py` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/valid/sample-book.html` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/valid/sample-comic.cbz` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/valid/sample-cover-xmp.pdf` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/valid/sample-large-mixed.txt` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/valid/sample-story.fb2` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/valid/sample-text.pdf` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/verify_corpus.mjs` | Real-file QA corpus and verifier/generator tools |
| `Lirune-Android-RealFile-QA/verify_corpus.py` | Real-file QA corpus and verifier/generator tools |
| `PRIVACY.md` | Root product/config/documentation file |
| `README.md` | Root product/config/documentation file |
| `SECURITY.md` | Root product/config/documentation file |
| `STORAGE_ARCHITECTURE.md` | Root product/config/documentation file |
| `TESTING.md` | Root product/config/documentation file |
| `THIRD_PARTY_NOTICES.md` | Root product/config/documentation file |
| `TRADEMARK.md` | Root product/config/documentation file |
| `assets/StoreLogo_1080x1080.png` | Desktop product/store artwork |
| `assets/StoreLogo_2160x2160.png` | Desktop product/store artwork |
| `assets/icon.ico` | Desktop product/store artwork |
| `assets/icon.png` | Desktop product/store artwork |
| `build/appx/Square150x150Logo.png` | Installer/store build resources |
| `build/appx/Square44x44Logo.png` | Installer/store build resources |
| `build/appx/StoreLogo.png` | Installer/store build resources |
| `build/appx/Wide310x150Logo.png` | Installer/store build resources |
| `build/installer.nsh` | Installer/store build resources |
| `css/base.css` | Desktop styles |
| `css/components.css` | Desktop styles |
| `css/design-system.css` | Desktop styles |
| `css/library.css` | Desktop styles |
| `css/panels.css` | Desktop styles |
| `css/reader.css` | Desktop styles |
| `css/tokens.css` | Desktop styles |
| `docs/ARCHITECTURE.md` | Project documentation |
| `docs/FILE_ASSOCIATIONS.md` | Project documentation |
| `docs/FORMAT_SUPPORT_AUDIT.md` | Project documentation |
| `docs/INVESTIGATION.md` | Project documentation |
| `docs/INVESTIGATION_ZIP.md` | Project documentation |
| `docs/PRIVACY.md` | Project documentation |
| `docs/QA_STORAGE.md` | Project documentation |
| `docs/RELEASE_CHECKLIST.md` | Project documentation |
| `docs/STORE_SUBMISSION.md` | Project documentation |
| `docs/WEBSITE_RELEASE_SYNC.md` | Project documentation |
| `docs/WINDOWS_RELEASE.md` | Project documentation |
| `docs/codebase/.codebase-scan.txt` | Project documentation |
| `format-catalogue.json` | Root product/config/documentation file |
| `format-validation-manifest.json` | Root product/config/documentation file |
| `generate_icon.py` | Root product/config/documentation file |
| `index.html` | Root product/config/documentation file |
| `js/app.js` | Desktop renderer module: app.js |
| `js/appPrefs.js` | Desktop renderer module: appPrefs.js |
| `js/db.js` | Desktop renderer module: db.js |
| `js/epubLoader.js` | Desktop renderer module: epubLoader.js |
| `js/formats.js` | Desktop renderer module: formats.js |
| `js/library.js` | Desktop renderer module: library.js |
| `js/library/backgroundQueue.js` | Desktop renderer module: library/backgroundQueue.js |
| `js/readAloud.js` | Desktop renderer module: readAloud.js |
| `js/reader/archiveComicAdapter.js` | Desktop renderer module: reader/archiveComicAdapter.js |
| `js/reader/cbzAdapter.js` | Desktop renderer module: reader/cbzAdapter.js |
| `js/reader/docAdapters.js` | Desktop renderer module: reader/docAdapters.js |
| `js/reader/documentAdapter.js` | Desktop renderer module: reader/documentAdapter.js |
| `js/reader/epubAdapter.js` | Desktop renderer module: reader/epubAdapter.js |
| `js/reader/expansionAdapters.js` | Desktop renderer module: reader/expansionAdapters.js |
| `js/reader/flowAdapters.js` | Desktop renderer module: reader/flowAdapters.js |
| `js/reader/imageAdapter.js` | Desktop renderer module: reader/imageAdapter.js |
| `js/reader/iworkAdapter.js` | Desktop renderer module: reader/iworkAdapter.js |
| `js/reader/legacyOfficeAdapter.js` | Desktop renderer module: reader/legacyOfficeAdapter.js |
| `js/reader/legacySpreadsheetAdapter.js` | Desktop renderer module: reader/legacySpreadsheetAdapter.js |
| `js/reader/markdownAdapter.js` | Desktop renderer module: reader/markdownAdapter.js |
| `js/reader/mobiAdapter.js` | Desktop renderer module: reader/mobiAdapter.js |
| `js/reader/msgAdapter.js` | Desktop renderer module: reader/msgAdapter.js |
| `js/reader/officeAdapters.js` | Desktop renderer module: reader/officeAdapters.js |
| `js/reader/pdfAdapter.js` | Desktop renderer module: reader/pdfAdapter.js |
| `js/reader/pdfjs-loader.js` | Desktop renderer module: reader/pdfjs-loader.js |
| `js/reader/presentationAdapter.js` | Desktop renderer module: reader/presentationAdapter.js |
| `js/reader/pstAdapter.js` | Desktop renderer module: reader/pstAdapter.js |
| `js/reader/readerController.js` | Desktop renderer module: reader/readerController.js |
| `js/reader/spreadsheetAdapter.js` | Desktop renderer module: reader/spreadsheetAdapter.js |
| `js/reader/xpsAdapter.js` | Desktop renderer module: reader/xpsAdapter.js |
| `js/reader/zoomControl.js` | Desktop renderer module: reader/zoomControl.js |
| `js/settings.js` | Desktop renderer module: settings.js |
| `js/settingsUI.js` | Desktop renderer module: settingsUI.js |
| `js/theme-init.js` | Desktop renderer module: theme-init.js |
| `js/themes.js` | Desktop renderer module: themes.js |
| `js/utils.js` | Desktop renderer module: utils.js |
| `main.js` | Root product/config/documentation file |
| `mobile/.gitignore` | Mobile package/config/support file |
| `mobile/App.tsx` | Mobile package/config/support file |
| `mobile/LICENSE` | Mobile package/config/support file |
| `mobile/README.md` | Mobile package/config/support file |
| `mobile/THIRD_PARTY_NOTICES.md` | Mobile package/config/support file |
| `mobile/android/app/src/main/java/com/lirune/reader/MainActivity.kt` | Mobile package/config/support file |
| `mobile/app.json` | Mobile package/config/support file |
| `mobile/app/(tabs)/_layout.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/about.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/annotations.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/collections.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/folders.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/index.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/library.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/search.tsx` | Expo Router screen/route |
| `mobile/app/(tabs)/settings.tsx` | Expo Router screen/route |
| `mobile/app/+not-found.tsx` | Expo Router screen/route |
| `mobile/app/_layout.tsx` | Expo Router screen/route |
| `mobile/app/folders/index.tsx` | Expo Router screen/route |
| `mobile/app/reader.tsx` | Expo Router screen/route |
| `mobile/assets/android-icon-background.png` | Mobile app asset or local data |
| `mobile/assets/android-icon-foreground.png` | Mobile app asset or local data |
| `mobile/assets/android-icon-monochrome.png` | Mobile app asset or local data |
| `mobile/assets/dictionary.json` | Mobile app asset or local data |
| `mobile/assets/favicon.png` | Mobile app asset or local data |
| `mobile/assets/icon.png` | Mobile app asset or local data |
| `mobile/assets/splash-icon.png` | Mobile app asset or local data |
| `mobile/components/AddToCollectionModal.tsx` | Mobile UI: AddToCollectionModal.tsx |
| `mobile/components/BookCard.tsx` | Mobile UI: BookCard.tsx |
| `mobile/components/BookContextSheet.tsx` | Mobile UI: BookContextSheet.tsx |
| `mobile/components/BookDetailsModal.tsx` | Mobile UI: BookDetailsModal.tsx |
| `mobile/components/Button.tsx` | Mobile UI: Button.tsx |
| `mobile/components/Card.tsx` | Mobile UI: Card.tsx |
| `mobile/components/EmptyState.tsx` | Mobile UI: EmptyState.tsx |
| `mobile/components/ImportQueuePill.tsx` | Mobile UI: ImportQueuePill.tsx |
| `mobile/components/LiruneDialog.tsx` | Mobile UI: LiruneDialog.tsx |
| `mobile/components/LiruneToast.tsx` | Mobile UI: LiruneToast.tsx |
| `mobile/components/StoragePermissionModal.tsx` | Mobile UI: StoragePermissionModal.tsx |
| `mobile/components/Styles.ts` | Mobile UI: Styles.ts |
| `mobile/components/WelcomeGuideModal.tsx` | Mobile UI: WelcomeGuideModal.tsx |
| `mobile/components/ZipInspectionModal.tsx` | Mobile UI: ZipInspectionModal.tsx |
| `mobile/components/diagnostics/StorageDiagnosticsModal.tsx` | Mobile UI: diagnostics |
| `mobile/components/folders/BookDetailSheet.tsx` | Mobile UI: folders |
| `mobile/components/folders/BreadcrumbBar.tsx` | Mobile UI: folders |
| `mobile/components/index.ts` | Mobile UI: index.ts |
| `mobile/components/modals/ArchivePasswordModal.tsx` | Mobile UI: modals |
| `mobile/components/modals/BlockedFileModal.tsx` | Mobile UI: modals |
| `mobile/components/modals/ErrorReportModal.tsx` | Mobile UI: modals |
| `mobile/components/navigation/AppThemeSwitch.tsx` | Mobile UI: navigation |
| `mobile/components/navigation/LiruneBottomTabBar.tsx` | Mobile UI: navigation |
| `mobile/components/navigation/LiruneSideNav.tsx` | Mobile UI: navigation |
| `mobile/components/reader/AnnotationsSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/BrightnessEdgeOverlay.tsx` | Mobile UI: reader |
| `mobile/components/reader/CbrReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/CbzReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/ChapterSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/ChmReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/DictionaryModal.tsx` | Mobile UI: reader |
| `mobile/components/reader/DjvuReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/DocReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/DocxReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/EmailReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/EpubReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/Fb2ReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/HtmlReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/IWorkReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/ImageReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/MdReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/MobiReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/OdtReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/PdfReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/PresentationReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/ProfileModal.tsx` | Mobile UI: reader |
| `mobile/components/reader/ReaderControls.tsx` | Mobile UI: reader |
| `mobile/components/reader/ReaderErrorBoundary.tsx` | Mobile UI: reader |
| `mobile/components/reader/ReaderTabsSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/RtfReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/SearchSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/SettingsSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/SpreadsheetReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/StructuredTextReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/ThumbnailsSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/TtsControlsSheet.tsx` | Mobile UI: reader |
| `mobile/components/reader/TxtReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/VCardCalendarReaderView.tsx` | Mobile UI: reader |
| `mobile/components/reader/XpsReaderView.tsx` | Mobile UI: reader |
| `mobile/e2e/01_library_and_nav.yaml` | Android UI scenario |
| `mobile/e2e/02_library_interactions.yaml` | Android UI scenario |
| `mobile/e2e/03_files_discovery.yaml` | Android UI scenario |
| `mobile/e2e/04_scan_phone.yaml` | Android UI scenario |
| `mobile/e2e/05_about_screen.yaml` | Android UI scenario |
| `mobile/e2e/06_annotations.yaml` | Android UI scenario |
| `mobile/e2e/07_settings.yaml` | Android UI scenario |
| `mobile/e2e/07_theme_switch.yaml` | Android UI scenario |
| `mobile/e2e/08_open_epub_reader.yaml` | Android UI scenario |
| `mobile/e2e/09_tts_voice.yaml` | Android UI scenario |
| `mobile/e2e/10_reader_appearance.yaml` | Android UI scenario |
| `mobile/e2e/11_open_pdf_reader.yaml` | Android UI scenario |
| `mobile/e2e/12_epub_continuous_scroll.yaml` | Android UI scenario |
| `mobile/e2e/13_open_multi_formats.yaml` | Android UI scenario |
| `mobile/e2e/14_cbr_progress_restore.yaml` | Android UI scenario |
| `mobile/e2e/15_cbz_progress_restore.yaml` | Android UI scenario |
| `mobile/e2e/16_odt_live.yaml` | Android UI scenario |
| `mobile/e2e/17_fb2_live.yaml` | Android UI scenario |
| `mobile/e2e/18_rtf_live.yaml` | Android UI scenario |
| `mobile/e2e/19_docx_live.yaml` | Android UI scenario |
| `mobile/e2e/20_doc_live.yaml` | Android UI scenario |
| `mobile/e2e/21_pdf_live.yaml` | Android UI scenario |
| `mobile/e2e/22_txt_live.yaml` | Android UI scenario |
| `mobile/e2e/23_html_live.yaml` | Android UI scenario |
| `mobile/e2e/24_mobi_live.yaml` | Android UI scenario |
| `mobile/e2e/25_azw_live.yaml` | Android UI scenario |
| `mobile/e2e/26_azw3_live.yaml` | Android UI scenario |
| `mobile/e2e/27_epub_resume.yaml` | Android UI scenario |
| `mobile/e2e/28_epub_toc_navigation.yaml` | Android UI scenario |
| `mobile/e2e/29_import_corpus.yaml` | Android UI scenario |
| `mobile/e2e/30_format_matrix.yaml` | Android UI scenario |
| `mobile/e2e/31_reader_session_isolation.yaml` | Android UI scenario |
| `mobile/e2e/32_epub_deep_qa.yaml` | Android UI scenario |
| `mobile/e2e/33_epub_toc_bookmark.yaml` | Android UI scenario |
| `mobile/eslint.config.js` | Mobile package/config/support file |
| `mobile/hooks/index.ts` | Mobile package/config/support file |
| `mobile/hooks/useBooks.ts` | Mobile package/config/support file |
| `mobile/hooks/useStableInsets.ts` | Mobile package/config/support file |
| `mobile/hooks/useWebViewRecovery.ts` | Mobile package/config/support file |
| `mobile/index.ts` | Mobile package/config/support file |
| `mobile/internal/agent-progress.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/baseline.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/capability-matrix.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-15-issue-status.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-18-format-live-qa.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-architecture-remediation-plan.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-code-audit.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-epub-final-qa.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-epub-storage-continuation.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-final-regression.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-known-issues.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-live-evidence.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-provenance-license-audit.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/copilot-recovery-audit.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/gfxinfo_library_phase4.txt` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/after_import_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/baseline_initial.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/baseline_library.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/baseline_library_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/baseline_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/drawer2.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/drawer_open.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/drawer_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/epub_folder_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/import_epub_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/import_picker_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/import_result_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_content_uri.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_files_initial.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_files_screen.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_import_intent_failure.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_scanfile_picker.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_scanfile_picker.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_scanfile_picker_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_scanphone.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/issue04_scanphone_result.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/library_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/picker_screen.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/post_import_uix.xml` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_after_import.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_annotations_screen.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_annotations_tab.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_cold_start.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_drawer_nav.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_after_toc_jump.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_annotations.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_bookmarked.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_chapter1.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_controls.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_fixed_indicator.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_opened.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_rendered_now.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_toc.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_epub_toc_open.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_library.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_library_after_skip.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_library_cold_clean.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_reader.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_reader_from_annot.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_reader_opened_done.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_reader_opened_from_annot.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_relaunch.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_tts_active.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/kilo-live-qa-evidence/screen_tts_playing.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/live-library-final.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/live-library-metro.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/live-library.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/overhaul-report.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/overnight-status.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/phase7_scroll_verified.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/phase8_scroll_v2_verified.png` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/qa-corpus-report.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/qa-gpu-matrix.json` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/qa-gpu-report.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/qa-manifest.json` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/qa-runtime-matrix.json` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/qa-runtime-matrix.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/release-4.9.2-report.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/release-closeout-progress.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/release-closeout-report.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/scroll-v2-only-report.md` | Mobile QA/research evidence, not runtime source |
| `mobile/internal/v1-reference.md` | Mobile QA/research evidence, not runtime source |
| `mobile/models/Book.ts` | Mobile domain model |
| `mobile/models/DocumentCapabilities.ts` | Mobile domain model |
| `mobile/package-lock.json` | Mobile package/config/support file |
| `mobile/package.json` | Mobile package/config/support file |
| `mobile/plugins/native/lirune-screen/LiruneScreenModule.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-screen/LiruneScreenPackage.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/ArchiveBrowser.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/BookSession.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/FormatRegistry.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/Ingestor.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/LiruneStorageModule.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/LiruneStoragePackage.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/Scanner.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/SourceManager.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/StorageBackend.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/native/lirune-storage/StorageScanEngine.kt` | Expo/Android build configuration plugin |
| `mobile/plugins/withAndroidConfigChanges.js` | Expo/Android build configuration plugin |
| `mobile/plugins/withCutoutMode.js` | Expo/Android build configuration plugin |
| `mobile/plugins/withLiruneScreen.js` | Expo/Android build configuration plugin |
| `mobile/plugins/withLiruneStorage.js` | Expo/Android build configuration plugin |
| `mobile/plugins/withReleaseSigning.js` | Expo/Android build configuration plugin |
| `mobile/release-notes-android-4.9.4.md` | Mobile package/config/support file |
| `mobile/release-notes-android-5.0.0.md` | Mobile package/config/support file |
| `mobile/release_notes_v4.8.0.md` | Mobile package/config/support file |
| `mobile/release_notes_v4.9.0.md` | Mobile package/config/support file |
| `mobile/repositories/BookRepository.ts` | Mobile repository boundary |
| `mobile/repositories/SQLiteBookRepository.ts` | Mobile repository boundary |
| `mobile/repositories/index.ts` | Mobile repository boundary |
| `mobile/scripts/check-pdfjs.js` | Mobile build/QA tooling |
| `mobile/scripts/gen-pdfjs.js` | Mobile build/QA tooling |
| `mobile/scripts/measure_waterfall.ps1` | Mobile build/QA tooling |
| `mobile/scripts/pdfjs-pipeline.js` | Mobile build/QA tooling |
| `mobile/scripts/run_qc_scenarios.ps1` | Mobile build/QA tooling |
| `mobile/scripts/smoke-android-runtime.mjs` | Mobile build/QA tooling |
| `mobile/scripts/test-epubs.js` | Mobile build/QA tooling |
| `mobile/scripts/test_android_e2e_lifecycle.ps1` | Mobile build/QA tooling |
| `mobile/scripts/verify-pdf.js` | Mobile build/QA tooling |
| `mobile/services/archive/RarExtractor.ts` | Mobile domain service: archive |
| `mobile/services/archive/TarExtractor.ts` | Mobile domain service: archive |
| `mobile/services/chm/ChmParser.ts` | Mobile domain service: chm |
| `mobile/services/contacts/VCardCalendarParser.ts` | Mobile domain service: contacts |
| `mobile/services/csv/CsvParser.ts` | Mobile domain service: csv |
| `mobile/services/database/Database.ts` | Mobile domain service: database |
| `mobile/services/dictionary/DictionaryService.ts` | Mobile domain service: dictionary |
| `mobile/services/discovery/DiscoveryMetadata.ts` | Mobile domain service: discovery |
| `mobile/services/discovery/FormatDetector.ts` | Mobile domain service: discovery |
| `mobile/services/djvu/DjvuParser.ts` | Mobile domain service: djvu |
| `mobile/services/doc/DocParser.ts` | Mobile domain service: doc |
| `mobile/services/docx/DocxParser.ts` | Mobile domain service: docx |
| `mobile/services/email/EmailParser.ts` | Mobile domain service: email |
| `mobile/services/email/PstParser.ts` | Mobile domain service: email |
| `mobile/services/email/pst-parser.d.ts` | Mobile domain service: email |
| `mobile/services/epub/archive.ts` | Mobile domain service: epub |
| `mobile/services/epub/chapter.ts` | Mobile domain service: epub |
| `mobile/services/epub/coverHelper.ts` | Mobile domain service: epub |
| `mobile/services/epub/inlineCss.ts` | Mobile domain service: epub |
| `mobile/services/epub/markup.ts` | Mobile domain service: epub |
| `mobile/services/epub/navigation.ts` | Mobile domain service: epub |
| `mobile/services/epub/package.ts` | Mobile domain service: epub |
| `mobile/services/epub/packageCache.ts` | Mobile domain service: epub |
| `mobile/services/epub/readerDocument.ts` | Mobile domain service: epub |
| `mobile/services/epub/readerGeometry.ts` | Mobile domain service: epub |
| `mobile/services/epub/scrollEngineV2.ts` | Mobile domain service: epub |
| `mobile/services/epub/zipPaths.ts` | Mobile domain service: epub |
| `mobile/services/fonts/FontService.ts` | Mobile domain service: fonts |
| `mobile/services/import/ImportService.ts` | Mobile domain service: import |
| `mobile/services/import/RarInspectionService.ts` | Mobile domain service: import |
| `mobile/services/import/ZipInspectionService.ts` | Mobile domain service: import |
| `mobile/services/import/duplicateCheck.ts` | Mobile domain service: import |
| `mobile/services/iwork/IWorkParser.ts` | Mobile domain service: iwork |
| `mobile/services/legacy/LegacyOfficeParser.ts` | Mobile domain service: legacy |
| `mobile/services/metadata/MetadataExtractor.ts` | Mobile domain service: metadata |
| `mobile/services/mobi/MobiParser.ts` | Mobile domain service: mobi |
| `mobile/services/native/NativeScreenBridge.ts` | Mobile domain service: native |
| `mobile/services/odp/OdpParser.ts` | Mobile domain service: odp |
| `mobile/services/odt/OdtParser.ts` | Mobile domain service: odt |
| `mobile/services/pdf/escapeForTemplateLiteral.ts` | Mobile domain service: pdf |
| `mobile/services/pptx/PptxParser.ts` | Mobile domain service: pptx |
| `mobile/services/reader/BookLocationService.ts` | Mobile domain service: reader |
| `mobile/services/reader/readerLayout.ts` | Mobile domain service: reader |
| `mobile/services/reader/readingPosition.ts` | Mobile domain service: reader |
| `mobile/services/reader/selectionBridge.ts` | Mobile domain service: reader |
| `mobile/services/rtf/RtfParser.ts` | Mobile domain service: rtf |
| `mobile/services/security/archiveBudget.ts` | Mobile domain service: security |
| `mobile/services/security/sanitizeHtml.ts` | Mobile domain service: security |
| `mobile/services/security/webviewPolicy.ts` | Mobile domain service: security |
| `mobile/services/spreadsheet/SpreadsheetParser.ts` | Mobile domain service: spreadsheet |
| `mobile/services/storage/BackupService.ts` | Mobile domain service: storage |
| `mobile/services/storage/FileStorage.ts` | Mobile domain service: storage |
| `mobile/services/storage/NativeStorageBridge.ts` | Mobile domain service: storage |
| `mobile/services/storage/ScanAccess.ts` | Mobile domain service: storage |
| `mobile/services/storage/SourceResolver.ts` | Mobile domain service: storage |
| `mobile/services/storage/ThumbnailService.ts` | Mobile domain service: storage |
| `mobile/services/structured/StructuredTextParser.ts` | Mobile domain service: structured |
| `mobile/services/tts/TtsService.ts` | Mobile domain service: tts |
| `mobile/services/txt/chunkIndex.ts` | Mobile domain service: txt |
| `mobile/services/xps/XpsParser.ts` | Mobile domain service: xps |
| `mobile/state/annotationStore.ts` | Mobile state and persistence coordination |
| `mobile/state/hydrationGuard.ts` | Mobile state and persistence coordination |
| `mobile/state/importQueueStore.ts` | Mobile state and persistence coordination |
| `mobile/state/index.ts` | Mobile state and persistence coordination |
| `mobile/state/libraryStore.ts` | Mobile state and persistence coordination |
| `mobile/state/progressPersistenceQueue.ts` | Mobile state and persistence coordination |
| `mobile/state/readerStore.ts` | Mobile state and persistence coordination |
| `mobile/state/scanStore.ts` | Mobile state and persistence coordination |
| `mobile/state/settingsStore.ts` | Mobile state and persistence coordination |
| `mobile/tests/androidConfigPlugins.test.ts` | Mobile automated test source |
| `mobile/tests/androidManifestIntent.test.ts` | Mobile automated test source |
| `mobile/tests/archiveBrowser.test.ts` | Mobile automated test source |
| `mobile/tests/auditSecurity.test.ts` | Mobile automated test source |
| `mobile/tests/backupService.test.ts` | Mobile automated test source |
| `mobile/tests/coverAndRecoveryRuntime.test.ts` | Mobile automated test source |
| `mobile/tests/docxParser.test.ts` | Mobile automated test source |
| `mobile/tests/duplicateAndMetadata.test.ts` | Mobile automated test source |
| `mobile/tests/epub/chapterHeadings.test.ts` | Mobile automated test source |
| `mobile/tests/epub/pagination.test.ts` | Mobile automated test source |
| `mobile/tests/epub/readerLayout.test.ts` | Mobile automated test source |
| `mobile/tests/epub/tocResolution.test.ts` | Mobile automated test source |
| `mobile/tests/epubBigScale.test.ts` | Mobile automated test source |
| `mobile/tests/epubCorpus.test.ts` | Mobile automated test source |
| `mobile/tests/epubCss.test.ts` | Mobile automated test source |
| `mobile/tests/epubEngine.test.ts` | Mobile automated test source |
| `mobile/tests/epubNavigation.test.ts` | Mobile automated test source |
| `mobile/tests/foldersBrowser.test.ts` | Mobile automated test source |
| `mobile/tests/formatMatrix.test.ts` | Mobile automated test source |
| `mobile/tests/formatSniffer.test.ts` | Mobile automated test source |
| `mobile/tests/hydrationLoop.test.ts` | Mobile automated test source |
| `mobile/tests/initGating.test.ts` | Mobile automated test source |
| `mobile/tests/largeTxt.test.ts` | Mobile automated test source |
| `mobile/tests/nativeScreenPlugin.test.ts` | Mobile automated test source |
| `mobile/tests/nativeStoragePlugin.test.ts` | Mobile automated test source |
| `mobile/tests/offlineFeatures.test.ts` | Mobile automated test source |
| `mobile/tests/package.json` | Mobile automated test source |
| `mobile/tests/packageCache.test.ts` | Mobile automated test source |
| `mobile/tests/pdfReader.test.ts` | Mobile automated test source |
| `mobile/tests/perBookOverrides.test.ts` | Mobile automated test source |
| `mobile/tests/perf.test.ts` | Mobile automated test source |
| `mobile/tests/perfBenchmark.test.ts` | Mobile automated test source |
| `mobile/tests/phase0DetectorRepro.test.ts` | Mobile automated test source |
| `mobile/tests/progressPersistenceQueue.test.ts` | Mobile automated test source |
| `mobile/tests/pureCodeAuditRemediation.test.ts` | Mobile automated test source |
| `mobile/tests/readingComfort.test.ts` | Mobile automated test source |
| `mobile/tests/readingProfiles.test.ts` | Mobile automated test source |
| `mobile/tests/realCorpus.test.ts` | Mobile automated test source |
| `mobile/tests/regressions.test.ts` | Mobile automated test source |
| `mobile/tests/releaseSigningPlugin.test.ts` | Mobile automated test source |
| `mobile/tests/rtfParser.test.ts` | Mobile automated test source |
| `mobile/tests/runtimeCorpusMatrix.test.ts` | Mobile automated test source |
| `mobile/tests/scrollEngineV2Utils.test.ts` | Mobile automated test source |
| `mobile/tests/themeConsistency.test.ts` | Mobile automated test source |
| `mobile/tests/thumbnailService.test.ts` | Mobile automated test source |
| `mobile/theme/Colors.ts` | Mobile theme/design tokens |
| `mobile/theme/Theme.ts` | Mobile theme/design tokens |
| `mobile/theme/ThemeContext.tsx` | Mobile theme/design tokens |
| `mobile/theme/Tokens.ts` | Mobile theme/design tokens |
| `mobile/theme/Typography.ts` | Mobile theme/design tokens |
| `mobile/theme/index.ts` | Mobile theme/design tokens |
| `mobile/tsconfig.json` | Mobile package/config/support file |
| `mobile/types/react-native-webview.d.ts` | Mobile package/config/support file |
| `mobile/utils/errors.ts` | Mobile utility |
| `mobile/utils/initGating.ts` | Mobile utility |
| `mobile/utils/logger.ts` | Mobile utility |
| `mobile/utils/perf.ts` | Mobile utility |
| `mobile/utils/scrollEngineV2Utils.ts` | Mobile utility |
| `mobile/utils/thumbnailUtils.ts` | Mobile utility |
| `package-lock.json` | Root product/config/documentation file |
| `package.json` | Root product/config/documentation file |
| `preload.js` | Root product/config/documentation file |
| `qa/baseline.mjs` | Desktop live/manual QA tooling |
| `qa/cdp.mjs` | Desktop live/manual QA tooling |
| `qa/diagnose.mjs` | Desktop live/manual QA tooling |
| `qa/final-pass-verification.mjs` | Desktop live/manual QA tooling |
| `qa/live-formats-qa.mjs` | Desktop live/manual QA tooling |
| `qa/probe-esm.mjs` | Desktop live/manual QA tooling |
| `qa/shots.mjs` | Desktop live/manual QA tooling |
| `qa/smoke.mjs` | Desktop live/manual QA tooling |
| `qa/suite-core.mjs` | Desktop live/manual QA tooling |
| `qa/suite-docx-and-close.mjs` | Desktop live/manual QA tooling |
| `qa/suite-formats-reader.mjs` | Desktop live/manual QA tooling |
| `qa/suite-formats.mjs` | Desktop live/manual QA tooling |
| `qa/suite-large-text.mjs` | Desktop live/manual QA tooling |
| `qa/suite-large.mjs` | Desktop live/manual QA tooling |
| `qa/suite-settings.mjs` | Desktop live/manual QA tooling |
| `qa/suite-storage.mjs` | Desktop live/manual QA tooling |
| `qa/v5-verification.mjs` | Desktop live/manual QA tooling |
| `qa/verify-all-user-bugs.mjs` | Desktop live/manual QA tooling |
| `qa/verify-fullscreen-and-congestion.mjs` | Desktop live/manual QA tooling |
| `reports/LIRUNE_CODE_REMEDIATION_REPORT.md` | Saved QA/release results; evidence, not runtime source |
| `reports/LIRUNE_PURE_CODE_AUDIT.md` | Saved QA/release results; evidence, not runtime source |
| `reports/android-import-audit/run-20261115-postrel1/audit-summary.md` | Saved QA/release results; evidence, not runtime source |
| `reports/android-import-audit/run-20261115-postrel1/format-import-matrix.md` | Saved QA/release results; evidence, not runtime source |
| `reports/android-import-audit/run-20261115-postrel1/native-bridge-audit.md` | Saved QA/release results; evidence, not runtime source |
| `reports/android-import-audit/run-20261115-postrel1/remediation-log.md` | Saved QA/release results; evidence, not runtime source |
| `reports/android-import-audit/run-20261115-postrel1/root-cause-analysis.md` | Saved QA/release results; evidence, not runtime source |
| `reports/android-import-audit/run-20261115-postrel1/saf-uri-lifecycle.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/README.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/android-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/android-results.json` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/cross-platform-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/environment-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/executive-summary.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/failures.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/final-verification.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/fixes-applied.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/format-summary.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/sample-inventory.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/sample-inventory.json` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/security-results.md` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/windows-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/beta-release/run-20261115-beta1/windows-results.json` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/50-plus-eligibility-matrix.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/agent-delegation-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/android-final-141-sample-results.json` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/application-final-validation.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/application-git-verification.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/artifact-checksums.txt` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/canonical-format-catalogue.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/complete-execution-log.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/final-marketing-claim-audit.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/firebase-deployment-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/format-catalogue-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/github-release-asset-replacement.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/public-download-verification.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/published-package-asset-verification.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/reader-theme-validation.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/sample-inventory.json` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/avif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/avif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/avif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/bmp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/bmp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/bmp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/cb7_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/cbr_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/cbt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/cbz_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/cbz_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/cbz_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/chm_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/csv_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/csv_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/csv_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/djvu_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/doc_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/doc_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/doc_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/docx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/docx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/docx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/eml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/eml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/eml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/epub_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/epub_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/epub_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/fb2_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/fb2_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/fb2_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/fbz_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/gif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/gif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/gif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heic_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heic_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heic_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heic_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heic_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heic_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heif_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heif_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/heif_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/html_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/html_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/html_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ics_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ics_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ics_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/jpg_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/jpg_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/jpg_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/json_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/json_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/json_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/kepub_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/kepub_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/kepub_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/log_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/log_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/log_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/md_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/md_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/md_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/mht_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/mht_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/mht_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/mobi_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/mobi_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/mobi_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/odp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/odp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/odp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ods_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ods_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ods_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/odt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/odt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/odt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/pdf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/pdf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/pdf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/png_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/png_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/png_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ppsx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ppsx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ppsx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ppt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ppt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/ppt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/pptx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/pptx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/pptx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/rtf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/rtf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/rtf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/svg_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/svg_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/svg_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/tiff_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/tiff_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/tiff_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/tsv_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/tsv_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/tsv_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/txt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/txt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/txt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/vcf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/vcf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/vcf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/webp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/webp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/webp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xls_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xls_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xls_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsb_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsb_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsb_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsm_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsm_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsm_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xlsx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xltx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xltx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xltx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xps_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xps_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/xps_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/yaml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/yaml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/yaml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/zip_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/zip_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/screenshots/android/zip_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/subagent-contributions.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-accessibility-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-changes-made.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-design-upgrade.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-download-asset-replacement.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-git-verification.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-motion-audit.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-performance-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-skills-used.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/website-visual-qa.md` | Saved QA/release results; evidence, not runtime source |
| `reports/final-release-completion/run-20261115-final1/windows-file-association-results.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/README.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/accessibility-audit.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/android-readiness.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/android-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/android-results.json` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/architecture-and-parity.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/artifact-checksums.txt` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/corpus-acceptance-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/cross-platform-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/environment-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/executive-summary.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/failures.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/file-associations-and-shell.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/final-verification.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/fixes-applied.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/format-summary.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/offline-privacy-guarantees.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/performance-and-memory.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/reading-theme-compliance.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/regression-matrix.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/sample-inventory.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/sample-inventory.json` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/security-audit.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/security-results.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/windows-readiness.md` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/windows-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/major-release/run-20261115-major1/windows-results.json` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/android-live-acceptance.md` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/android-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/android-results.json` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/artifact-checksums.txt` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/baseline-inspection-report.md` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/format-parity-matrix.md` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/release-notes-android-v5.0.0.md` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/release-notes-windows-v6.0.0.md` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/sample-inventory.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/sample-inventory.json` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/avif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/avif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/avif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/bmp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/bmp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/bmp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/cb7_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/cbr_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/cbt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/cbz_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/cbz_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/cbz_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/chm_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/csv_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/csv_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/csv_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/djvu_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/doc_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/doc_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/doc_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/docx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/docx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/docx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/eml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/eml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/eml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/epub_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/epub_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/epub_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/fb2_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/fb2_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/fb2_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/fbz_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/gif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/gif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/gif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heic_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heic_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heic_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heic_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heic_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heic_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heif_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heif_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/heif_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/html_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/html_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/html_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ics_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ics_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ics_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/jpg_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/jpg_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/jpg_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/json_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/json_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/json_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/kepub_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/kepub_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/kepub_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/log_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/log_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/log_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/md_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/md_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/md_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/mht_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/mht_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/mht_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/mobi_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/mobi_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/mobi_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/odp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/odp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/odp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ods_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ods_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ods_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/odt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/odt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/odt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/pdf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/pdf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/pdf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/png_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/png_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/png_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ppsx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ppsx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ppsx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ppt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ppt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/ppt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/pptx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/pptx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/pptx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/rtf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/rtf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/rtf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/svg_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/svg_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/svg_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/tiff_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/tiff_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/tiff_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/tsv_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/tsv_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/tsv_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/txt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/txt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/txt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/vcf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/vcf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/vcf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/webp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/webp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/webp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xls_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xls_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xls_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsb_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsb_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsb_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsm_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsm_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsm_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xlsx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xltx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xltx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xltx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xps_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xps_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/xps_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/yaml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/yaml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/yaml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/zip_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/zip_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/android/zip_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/avif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/avif_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/avif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/avif_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/avif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/avif_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/bmp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/bmp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/bmp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/cb7_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/cbr_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/cbt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/cbz_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/cbz_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/cbz_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/chm_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/csv_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/csv_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/csv_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/djvu_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/doc_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/doc_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/doc_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/docx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/docx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/docx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/eml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/eml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/eml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/epub_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/epub_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/epub_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/fb2_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/fb2_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/fb2_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/fbz_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/gif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/gif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/gif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heic_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heic_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heic_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heic_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heic_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heic_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heif_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heif_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heif_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heif_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heif_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/heif_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/html_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/html_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/html_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ics_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ics_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ics_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/jpg_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/jpg_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/jpg_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/json_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/json_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/json_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/kepub_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/kepub_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/kepub_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/log_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/log_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/log_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/md_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/md_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/md_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/mht_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/mht_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/mht_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/mobi_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/mobi_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/mobi_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/odp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/odp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/odp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ods_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ods_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ods_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/odt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/odt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/odt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/pdf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/pdf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/pdf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/png_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/png_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/png_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ppsx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ppsx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ppsx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ppt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ppt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/ppt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/pptx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/pptx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/pptx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/rtf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/rtf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/rtf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/svg_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/svg_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/svg_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/tiff_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/tiff_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/tiff_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/tsv_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/tsv_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/tsv_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/txt_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/txt_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/txt_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/vcf_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/vcf_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/vcf_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/webp_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/webp_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/webp_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xls_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xls_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xls_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xls_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xls_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xls_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsb_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsb_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsb_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsb_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsb_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsb_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsm_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsm_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsm_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xlsx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xltx_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xltx_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xltx_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xml_high_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xml_low_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xml_medium_error.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xps_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xps_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/xps_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/yaml_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/yaml_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/yaml_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/zip_high.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/zip_low.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/screenshots/windows/zip_medium.png` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/windows-live-acceptance.md` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/windows-results.csv` | Saved QA/release results; evidence, not runtime source |
| `reports/post-release-validation/run-20261115-postrel1/windows-results.json` | Saved QA/release results; evidence, not runtime source |
| `scripts/audit-prod.js` | Build, validation, corpus or release tooling |
| `scripts/build-android.ps1` | Build, validation, corpus or release tooling |
| `scripts/build-store.js` | Build, validation, corpus or release tooling |
| `scripts/build-win.js` | Build, validation, corpus or release tooling |
| `scripts/build_combined_inventory.mjs` | Build, validation, corpus or release tooling |
| `scripts/build_complete_qa_corpus.py` | Build, validation, corpus or release tooling |
| `scripts/build_rich_offline_dictionary.py` | Build, validation, corpus or release tooling |
| `scripts/builder-env-hook.js` | Build, validation, corpus or release tooling |
| `scripts/check-modernization.js` | Build, validation, corpus or release tooling |
| `scripts/check-types.js` | Build, validation, corpus or release tooling |
| `scripts/check_se_links.py` | Build, validation, corpus or release tooling |
| `scripts/desktop-globals.d.ts` | Build, validation, corpus or release tooling |
| `scripts/find_emu_window.ps1` | Build, validation, corpus or release tooling |
| `scripts/fix_corpus.py` | Build, validation, corpus or release tooling |
| `scripts/gen-android-report.mjs` | Build, validation, corpus or release tooling |
| `scripts/gen-format-matrix.mjs` | Build, validation, corpus or release tooling |
| `scripts/gen-parity-report.mjs` | Build, validation, corpus or release tooling |
| `scripts/gen-windows-report.mjs` | Build, validation, corpus or release tooling |
| `scripts/generate-acceptance-reports.mjs` | Build, validation, corpus or release tooling |
| `scripts/generate-final-completion-reports.mjs` | Build, validation, corpus or release tooling |
| `scripts/generate-format-catalogue.js` | Build, validation, corpus or release tooling |
| `scripts/generate-format-reports.js` | Build, validation, corpus or release tooling |
| `scripts/generate-validation-manifest.js` | Build, validation, corpus or release tooling |
| `scripts/generate_android_branding.py` | Build, validation, corpus or release tooling |
| `scripts/generate_supplementary_corpus.py` | Build, validation, corpus or release tooling |
| `scripts/inspect_gutenberg_formats.py` | Build, validation, corpus or release tooling |
| `scripts/lint.js` | Build, validation, corpus or release tooling |
| `scripts/make-big-epub.py` | Build, validation, corpus or release tooling |
| `scripts/make-zip-fixtures.py` | Build, validation, corpus or release tooling |
| `scripts/modernization-baseline.json` | Build, validation, corpus or release tooling |
| `scripts/nsis-include.nsh` | Build, validation, corpus or release tooling |
| `scripts/patch-android-storage.mjs` | Build, validation, corpus or release tooling |
| `scripts/prepare_offline_dictionary.py` | Build, validation, corpus or release tooling |
| `scripts/qa-adb.ps1` | Build, validation, corpus or release tooling |
| `scripts/reconcile-corpus.mjs` | Build, validation, corpus or release tooling |
| `scripts/record-android-not-tested.mjs` | Build, validation, corpus or release tooling |
| `scripts/retest-heic-heif.mjs` | Build, validation, corpus or release tooling |
| `scripts/run-android-live-acceptance.mjs` | Build, validation, corpus or release tooling |
| `scripts/run-tests.js` | Build, validation, corpus or release tooling |
| `scripts/run-windows-live-acceptance.mjs` | Build, validation, corpus or release tooling |
| `scripts/run_full_54_matrix.mjs` | Build, validation, corpus or release tooling |
| `scripts/run_gpu_qa_suite.py` | Build, validation, corpus or release tooling |
| `scripts/search_user_files.ps1` | Build, validation, corpus or release tooling |
| `scripts/storage-contract.js` | Build, validation, corpus or release tooling |
| `scripts/sync-website-formats.mjs` | Build, validation, corpus or release tooling |
| `scripts/test-batch-import.mjs` | Build, validation, corpus or release tooling |
| `scripts/test-real-launcher.ps1` | Build, validation, corpus or release tooling |
| `scripts/update-ingestor.mjs` | Build, validation, corpus or release tooling |
| `scripts/validate-corpus.js` | Build, validation, corpus or release tooling |
| `scripts/validate-format-catalogue.js` | Build, validation, corpus or release tooling |
| `scripts/validate-release.js` | Build, validation, corpus or release tooling |
| `shared/reader-themes.json` | Root product/config/documentation file |
| `start-emulator.bat` | Root product/config/documentation file |
| `test-fixtures/zip-suite/cp866_names.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/junk_prefix_sfx.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/library_bundle.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.aab` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.apk` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.cbz` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.docx` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.jar` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.odt` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/minimal.xapk` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/nested_archive.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/single_book.fb2.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/text_notes_only.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/truncated_corrupt.zip` | Synthetic test input; not app source |
| `test-fixtures/zip-suite/zip_slip_malicious.zip` | Synthetic test input; not app source |
| `test/archive-import.test.js` | Desktop test source or test driver |
| `test/audit-fixes.test.js` | Desktop test source or test driver |
| `test/currently-reading.test.js` | Desktop test source or test driver |
| `test/e2e/desktop-e2e.test.mjs` | Desktop test source or test driver |
| `test/e2e/format-e2e.mjs` | Desktop test source or test driver |
| `test/e2e/format-matrix.mjs` | Desktop test source or test driver |
| `test/e2e/smoke.mjs` | Desktop test source or test driver |
| `test/hardening.test.js` | Desktop test source or test driver |
| `test/integration/archive-pipeline.test.js` | Desktop test source or test driver |
| `test/integration/ipc-contracts.test.js` | Desktop test source or test driver |
| `test/integration/storage-persistence.test.js` | Desktop test source or test driver |
| `test/modernization-checker.test.js` | Desktop test source or test driver |
| `test/perf-benchmark.test.js` | Desktop test source or test driver |
| `test/perf/benchmark.mjs` | Desktop test source or test driver |
| `test/reader-panel-theme.test.js` | Desktop test source or test driver |
| `test/remediation-suite.test.js` | Desktop test source or test driver |
| `test/storage-contract.test.js` | Desktop test source or test driver |
| `test/toc-fixes.test.js` | Desktop test source or test driver |
| `test/typography-themes.test.js` | Desktop test source or test driver |
| `test/ui-enhancements-12-items.test.js` | Desktop test source or test driver |
| `test/unit/document-sanitization.test.js` | Desktop test source or test driver |
| `test/unit/format-detection.test.js` | Desktop test source or test driver |
| `test/unit/layout-calculations.test.js` | Desktop test source or test driver |
| `test/unit/pure-code-audit-remediation.test.js` | Desktop test source or test driver |
| `test/unit/settings-model.test.js` | Desktop test source or test driver |
| `test/windows-launcher.test.js` | Desktop test source or test driver |
| `tsconfig.desktop.json` | Root product/config/documentation file |
