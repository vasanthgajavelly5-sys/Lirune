# Integration and Persistence Map

## Integration inventory

| System | Type | Purpose | Auth | Evidence |
|---|---|---|---|---|
| Electron IPC/context bridge | Local process boundary | Renderer requests native dialogs, storage, shell, archive and OS actions | Sender/frame checks and validated payloads; no user account | `preload.js`, `main.js`, `test/integration/ipc-contracts.test.js` |
| IndexedDB | Desktop local database | Library metadata, positions, annotations, settings and collections | Local profile | `js/db.js` |
| Managed filesystem | Desktop local storage | Content-addressed book binaries under app data; legacy path compatibility | Main-process storage API | `main.js`, `scripts/storage-contract.js`, `docs/ARCHITECTURE.md` |
| SQLite (expo-sqlite) | Mobile local database | Library/domain persistence | Local app DB | `mobile/services/database/Database.ts`, `mobile/repositories/SQLiteBookRepository.ts` |
| Android Storage Access Framework/native bridge | Local OS API | User-granted folder access and file operations | Persisted Android URI grants | `mobile/services/storage/NativeStorageBridge.ts`, `mobile/plugins/withLiruneStorage.js` |
| Expo Document Picker / Linking / Speech / WebView | Mobile platform libraries | Import, incoming-file links, TTS, reader rendering | Local device APIs | `mobile/package.json`, `mobile/app/_layout.tsx`, reader components |
| GitHub Actions | CI/CD service | Build/test/security/release gates | Workflow permissions and repository secrets where signing is configured | `.github/workflows/` |

## Data stores

| Store | Role | Access layer | Notes |
|---|---|---|---|
| IndexedDB | Desktop metadata/settings/progress/annotations | `js/db.js` | Managed binaries are stored separately |
| Desktop app-data files | Imported book bytes | Main-process IPC in `main.js`; shared ID helpers in `scripts/storage-contract.js` | Stable storage identity and validated extension/path |
| SQLite | Mobile library, annotations/progress/collections and related app state | `mobile/services/database/`, `mobile/repositories/` and stores | Schema and migration behavior are in database/repository modules |
| App-private files and SAF URIs | Mobile book files and selected folders | `mobile/services/storage/` | Distinguish persisted URI permission from copied private storage |

## External APIs / credentials

- Product reader source contains no account/auth or telemetry integration; project docs state local/offline operation. The code search found local platform APIs and URLs in documentation/markup rather than an application backend.
- Windows signing may use `CSC_LINK`, `CSC_NAME`, `CSC_KEY_PASSWORD`, or `WIN_CSC_LINK` in build scripts. They are build-time inputs, not app API credentials (`scripts/build-win.js`).
- No environment template is tracked. `[TODO]` Confirm signing-secret provisioning/rotation is managed in CI or locally; the repository alone cannot establish secret handling outside the scripts.

## Reliability behavior

- App persistence is local; no remote service retries/timeouts/circuit breakers were identified in app integration paths.
- Import and archive processing use validation/budgets; see `main.js`, `js/reader/documentAdapter.js`, `mobile/services/security/archiveBudget.ts`, and import services.
- Mobile logger/error services provide app-side diagnostics; CI workflow uploads selected E2E screenshots on failure.

## Evidence

- `main.js`, `preload.js`, `scripts/storage-contract.js`
- `js/db.js`, `mobile/services/database/Database.ts`, `mobile/repositories/SQLiteBookRepository.ts`
- `mobile/services/storage/`, `mobile/plugins/withLiruneStorage.js`, `mobile/services/import/`
- `scripts/build-win.js`, `.github/workflows/ci.yml`, `SECURITY.md`, `PRIVACY.md`
