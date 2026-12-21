# Lirune Project Map for Agents

This is the practical starting map for future coding agents. It describes the checkout as observed in the source tree and current package manifests. It is an orientation guide, not a code or security audit. Follow [AGENTS.md](../AGENTS.md), [DEVELOPMENT_STANDARDS.md](../DEVELOPMENT_STANDARDS.md), and [CODE_QUALITY_CHECKLIST.md](../CODE_QUALITY_CHECKLIST.md) before changing code.

## Product boundaries

This repository contains two maintained application targets:

| Target | Root | Runtime / entry | Persistence |
|---|---|---|---|
| Windows desktop | Repository root | Electron: `main.js` → `index.html` → renderer scripts | IndexedDB metadata in `js/db.js`; managed book bytes through main-process APIs |
| Android/mobile | `mobile/` | Expo Router: `expo-router/entry` → `mobile/app/_layout.tsx` | SQLite repository plus app-private files and user-granted SAF sources |

They have separate manifests, lockfiles, UI layers, and persistence implementations. `shared/` contains a small set of shared pure utilities/contracts, not a single cross-platform application layer. Confirm runtime facts in `package.json` and `mobile/package.json`; older architecture documents can be stale.

## First files to read

1. Root [AGENTS.md](../AGENTS.md) and engineering standards listed above.
2. [README.md](../README.md) for user-facing product overview; verify current details in manifests/source.
3. [docs/codebase/STRUCTURE.md](codebase/STRUCTURE.md) for the detailed tracked-path index.
4. Platform architecture: [docs/ARCHITECTURE.md](ARCHITECTURE.md), [docs/codebase/ARCHITECTURE.md](codebase/ARCHITECTURE.md), and [STORAGE_ARCHITECTURE.md](../STORAGE_ARCHITECTURE.md).
5. [docs/codebase/INTEGRATIONS.md](codebase/INTEGRATIONS.md), [docs/codebase/TESTING.md](codebase/TESTING.md), and [DEPENDENCY_POLICY.md](../DEPENDENCY_POLICY.md) as relevant.

## Repository map

| Path | What belongs here |
|---|---|
| `main.js`, `preload.js`, `index.html` | Electron main process, constrained context bridge, and renderer document / script order |
| `js/` | Desktop renderer, library/import UI, settings, persistence wrapper, format detection, and reader adapters |
| `css/`, `assets/`, `shared/` | Desktop styles/product assets and small platform-neutral utilities/data |
| `mobile/app/` | Expo Router screens and route layouts, including reader and folders |
| `mobile/components/` | React Native UI, navigation, dialogs, and format-specific reader views |
| `mobile/services/` | Import, detection, parsing, storage, database, security, reader, TTS and metadata services |
| `mobile/state/`, `mobile/repositories/`, `mobile/models/` | Zustand coordination, repository contract/SQLite implementation, and domain types |
| `mobile/plugins/` | Expo config plugins and maintained Kotlin native module sources; generated `mobile/android/` is not the source of truth |
| `scripts/` | Desktop checks, builds, corpus tools, reporting, and Android/release helpers |
| `test/`, `mobile/tests/` | Automated desktop and mobile Node test suites |
| `test/e2e/`, `qa/`, `mobile/e2e/` | Electron/device E2E and live/manual QA drivers/scenarios |
| `test-fixtures/`, `mobile/test-fixtures/`, `Lirune-Android-RealFile-QA/` | Test inputs and real-file corpus, not runtime source |
| `docs/`, root `*.md` | Architecture, policy, release, design, storage, privacy, and QA documentation |
| `reports/`, `mobile/internal/`, `qa-evidence/` | Historical QA/release evidence and investigation notes, not runtime modules |
| `.github/` | CI, release, dependency, secret scanning, and CodeQL workflows |
| `build/`, `release/`, `store-submission/` | Installer/store resources and release material; inspect the owning scripts before editing |

Dependencies and generated/local output are not maintained source: `node_modules/`, `mobile/node_modules/`, generated `mobile/android/`, `dist/`, `.expo/`, `.qa-userdata/`, and scratch/artifact directories. Check `.gitignore` and `git status` before relying on a local file.

## Main call paths

### Windows / Electron

```text
OS open / user action
  → main.js lifecycle, validated IPC and managed-file operations
  → preload.js narrow contextBridge API
  → index.html renderer scripts (js/app.js bootstraps UI)
  → js/library.js + js/db.js for library and metadata
  → js/formats.js detection / catalogue
  → js/reader/readerController.js selects js/reader/*Adapter.js
```

Keep privileged filesystem, dialog, shell, and OS operations in the main process behind validated IPC. Preserve context isolation, disabled renderer Node integration, CSP, and offline behavior. Check `test/integration/ipc-contracts.test.js` and desktop security tests when changing this boundary.

### Android / Expo

```text
Expo entry / Android file intent
  → mobile/app/_layout.tsx and route (mobile/app/reader.tsx, tabs, folders)
  → mobile/services/import/ImportService.ts or library/state actions
  → discovery + metadata + parser services
  → mobile/repositories/SQLiteBookRepository.ts / Database.ts
  → mobile/services/storage/* and NativeStorageBridge.ts for file access
  → reader route chooses mobile/components/reader/*ReaderView.tsx
```

State coordination is in `mobile/state/`; database schema/migrations in `mobile/services/database/`; repository behavior in `mobile/repositories/`. Storage Access Framework grants and native file behavior cross `mobile/services/storage/`, `mobile/plugins/withLiruneStorage.js`, and `mobile/plugins/native/lirune-storage/*.kt`. Trace all three layers for storage/import changes. Generated Android project files are produced by Expo prebuild; edit plugins/native source instead of generated output.

### Format support

Desktop detection/catalogue is primarily in `js/formats.js`, `format-catalogue.json`, and `format-validation-manifest.json`, with routing in `js/reader/readerController.js`. Mobile detection is in `mobile/services/discovery/`; parsers live in format-named subdirectories under `mobile/services/`, and views live under `mobile/components/reader/`. EPUB has deeper pipelines under desktop `js/reader/epubAdapter.js` / `js/epubLoader.js` and mobile `mobile/services/epub/` / `EpubReaderView.tsx`. Follow the owning platform's format matrix, corpus tests, sanitizer, and archive budgets when adding support.

## State, storage, and security boundaries

- Desktop library metadata and reader state use IndexedDB through `js/db.js`. Imported bytes are managed separately through Electron IPC/main-process storage; see `scripts/storage-contract.js` and `docs/ARCHITECTURE.md`.
- Android uses SQLite (`mobile/services/database/Database.ts`) behind `BookRepository` / `SQLiteBookRepository`, with local files and SAF access mediated by storage services/native module.
- Archive/import paths accept untrusted documents. Reuse `mobile/services/security/`, desktop document sanitization and archive checks, and existing validation rather than creating a parallel parser/security layer.
- The application is designed for local/offline use. Do not add remote services, telemetry, broad Android permissions, or renderer privileges without explicit product/security review and documentation updates.

## Build and verification entry points

Use package scripts as the authoritative command list; scripts evolve.

| Scope | Common commands |
|---|---|
| Desktop | `npm run lint`, `npm run check:types`, `npm run check:modernization`, `npm test`, `npm run test:e2e`, `npm run pack` |
| Android/mobile | `npm --prefix mobile run lint`, `npm --prefix mobile run typecheck`, `npm --prefix mobile test`; native build/E2E requires the Android toolchain/device setup |
| Release / format tooling | Root scripts include `validate:corpus`, `validate:formats`, `validate:release`, `audit:prod`, and desktop build scripts; see root `package.json` and `RELEASE_PROCESS.md` |

For every code change, run `npm run check:modernization` and focused applicable checks. Follow `AGENTS.md` for platform coverage; record unavailable platform checks as `NOT TESTED`. Documentation-only changes do not require application builds. Do not claim a release is validated from routine checks: release gates are defined in `.github/workflows/release-gate.yml` and [RELEASE_PROCESS.md](../RELEASE_PROCESS.md).

## Source of truth and stale-document warning

Some repository documents describe old branches, versions, or framework levels. In particular, `ANDROID_ARCHITECTURE.md` labels Android experimental and records older Expo/RN versions; `docs/codebase/STACK.md` and README/history may also lag manifests. For current implementation questions, trust tracked source and package/app manifests first, then update the relevant architecture document when a change makes it inaccurate. `docs/codebase/CONCERNS.md` records other observed discrepancies and is explicitly not an audit.

## Fast task navigation

| If the task is about… | Start here |
|---|---|
| Electron window, file association, IPC, desktop file access | `main.js`, `preload.js`, `test/integration/ipc-contracts.test.js` |
| Desktop library/import or database | `js/library.js`, `js/db.js`, `scripts/storage-contract.js`, `test/integration/` |
| Desktop reader or format | `js/reader/readerController.js`, selected adapter, `js/formats.js` |
| Mobile routing/UI | `mobile/app/`, `mobile/components/`, relevant route tests |
| Mobile import, scan, or storage | `mobile/services/import/`, `mobile/services/storage/`, `mobile/plugins/`, native Kotlin tests |
| Mobile database/state | `mobile/services/database/`, `mobile/repositories/`, `mobile/state/` |
| EPUB behavior | desktop EPUB adapter/loader or `mobile/services/epub/` and `EpubReaderView.tsx`; add platform-specific tests |
| Theme/design | `css/`, `mobile/theme/`, `LIRUNE_DESIGN_SYSTEM.md`, `docs/design/` |
| Shared Library sort groups | `shared/libraryGrouping.js` (desktop and Android); platform rendering in `js/library.js` and `mobile/app/(tabs)/index.tsx` |
| Build, signing, installer, store | `scripts/build-*`, `build/`, `mobile/plugins/withReleaseSigning.js`, `RELEASE_PROCESS.md` |
| CI/security/dependencies | `.github/workflows/`, `DEPENDENCY_POLICY.md`, `SECURITY.md` |
