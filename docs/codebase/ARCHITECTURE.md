# Architecture Map

## Architectural style

Two offline-first applications share product concepts and some catalogue/theme inputs, but use separate app layers and data stores. Desktop is an Electron main/preload/renderer design with global-script renderer modules and format adapters. Mobile is an Expo Router React Native app with screens/components, Zustand state, services and a SQLite repository.

Primary constraints visible in the code: untrusted local documents must be bounded/sanitized; desktop renderer access to privileged file operations goes through preload IPC; mobile file access is mediated by app-private storage and Android SAF access; app data remains local.

## Desktop flow

```text
Windows file/dialog/drop -> main.js -> preload.js API -> js/app.js/js/library.js
  -> js/formats.js detection -> js/reader/readerController.js -> format adapter
  -> js/db.js (IndexedDB metadata) + managed binary storage through IPC
```

1. Electron startup and OS file opens are handled by `main.js`.
2. Privileged operations are exposed by `preload.js` via `contextBridge` and IPC; the renderer does not directly receive Node APIs.
3. Renderer scripts in `index.html` bootstrap the library and UI.
4. `js/formats.js` detects/normalizes supported formats; `readerController.js` dispatches to the format adapter.
5. `js/db.js` stores library metadata/progress/annotations in IndexedDB; managed binaries use validated main-process storage paths via preload APIs.

## Mobile flow

```text
Android file intent / picker / folder SAF -> app/_layout.tsx + ImportService
 -> validation/metadata -> app-private file + SQLite repository/store -> route/reader
```

1. Expo Router enters through `mobile/app/_layout.tsx`, loads settings/library, and handles incoming links/intents.
2. `services/import/ImportService.ts` coordinates import, detection, validation and metadata; archive/security services enforce bounds and inspection policy.
3. `services/storage/` and `services/native/` coordinate app-private files and Android native/SAF access.
4. `services/database/Database.ts` initializes SQLite; `repositories/SQLiteBookRepository.ts` implements persistence used by state stores/hooks.
5. Reader route and views use format parsers/services and WebView/native components; reading position and annotations use reader/state services.

## Module boundaries

| Module | Owns | Evidence |
|---|---|---|
| Electron main | Native window, OS integration, trusted filesystem and IPC handlers | `main.js` |
| Desktop preload | Small renderer-facing bridge | `preload.js` |
| Desktop renderer | UI, library, format detection and reading views | `index.html`, `js/` |
| Mobile routes/components | Navigation, user interaction, presentation | `mobile/app/`, `mobile/components/` |
| Mobile services | Parsing, import, security, storage and reader helpers | `mobile/services/` |
| Mobile repository/state | SQLite-backed domain operations and UI state | `mobile/repositories/`, `mobile/state/` |
| QA/test assets | Automated checks and fixture bytes; not runtime product modules | `test/`, `mobile/tests/`, fixture directories |

## Reused patterns

| Pattern | Where | Purpose |
|---|---|---|
| Adapter/strategy dispatch | `js/reader/readerController.js`, `js/reader/*Adapter.js`; mobile reader views/services | Keep format-specific parsing/rendering behind format selection |
| Repository | `mobile/repositories/BookRepository.ts`, `SQLiteBookRepository.ts` | Separate mobile persistence API from SQLite implementation |
| Zustand stores | `mobile/state/` | Hold library/reader/settings/import UI state |
| Narrow bridge | `preload.js` and `main.js` IPC | Keep Electron privilege in main process |
| Content-addressed managed storage | `scripts/storage-contract.js`, `main.js` | Identify/validate desktop managed book files |

## Map limits / open questions

- The checkout contains both platform source trees, but `README.md` also describes branch-based separation. Current directory presence proves both sources are present here; it does not establish which branch is canonical for a particular release.
- `[TODO]` Confirm whether shared cross-platform catalogue parity is generated from one canonical source or maintained through separate mobile/desktop data.
- `[TODO]` Native Java/Kotlin behavior cannot be mapped from the ignored generated `mobile/android/` tree as authoritative source; trace Expo plugins and CI/build generation instead.

## Evidence

- `docs/ARCHITECTURE.md`, `ANDROID_ARCHITECTURE.md`
- `main.js`, `preload.js`, `index.html`, `js/formats.js`, `js/reader/readerController.js`, `js/db.js`
- `mobile/app/_layout.tsx`, `mobile/services/import/ImportService.ts`, `mobile/services/database/Database.ts`, `mobile/repositories/SQLiteBookRepository.ts`
- `mobile/app.json`, `mobile/plugins/`, `.gitignore`, `mobile/.gitignore`
