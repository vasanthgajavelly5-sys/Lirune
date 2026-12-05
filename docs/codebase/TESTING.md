# Testing Map

## Test stack and commands

| Target | Runner / tool | Commands |
|---|---|---|
| Desktop unit/integration | Node built-in `node:test`, dispatched by `scripts/run-tests.js` | `npm test`, `npm run test:unit`, `npm run test:integration` |
| Desktop E2E | Electron/Chrome DevTools Protocol scripts | `npm run test:e2e`; individual drivers under `test/e2e/` and `qa/` |
| Desktop perf | Node benchmark scripts | `node --test test/perf/benchmark.mjs` / `npm run test:all` (as defined by manifest/docs) |
| Mobile unit/integration | Node built-in test runner; TypeScript tests under `mobile/tests/` | `npm --prefix mobile test` |
| Mobile static checks | ESLint, TypeScript, PDF.js integrity | `npm --prefix mobile run lint`, `typecheck`, `check:pdfjs` |
| Windows package | Electron Builder | `npm run pack`; release scripts additionally build NSIS/AppX |
| Android UI/manual scenarios | YAML scenarios under `mobile/e2e/`; scripts and CI | `mobile/scripts/`, `.github/workflows/` |

## Layout and boundary

- Desktop test source: `test/*.test.js`, `test/unit/`, `test/integration/`, `test/e2e/`, `test/perf/`.
- Mobile test source: `mobile/tests/`; device/UI scenarios: `mobile/e2e/`.
- Shared format/corpus acceptance drivers: `qa/`, `scripts/`, `Lirune-Android-RealFile-QA/`.
- Test data only: `test-fixtures/`, `mobile/test-fixtures/`, and sample documents under `Lirune-Android-RealFile-QA/`.
- Release and QA history only: `reports/`, `mobile/internal/`, `artifacts/` (where present).

## Coverage shape

Desktop tests cover format detection, sanitization, layout/settings, storage contracts, IPC contracts, archives, renderer behavior and selected E2E flows. Mobile tests cover import/storage, database/state, EPUB reading, parsers, format matrix, plugins, themes and regressions. The tracked YAML suite supplies a distinct Android UI-scenario inventory.

`TESTING.md` and `.github/workflows/ci.yml` define CI checks. Coverage instrumentation/threshold was not found in the inspected manifests: `[TODO]`. CI's Android native build step explicitly reports `NOT TESTED` rather than executing a native build (`.github/workflows/ci.yml`).

## Isolation and fixtures

- Desktop integration tests isolate filesystem state or mock Electron boundaries; see `test/integration/`.
- Desktop E2E helpers create temporary profiles; see `TESTING.md` and `qa/`.
- Format fixture ZIPs include invalid, truncated, nested and traversal cases; they are adversarial inputs for tests, not shipped source.
- Mobile corpus and test fixtures are similarly inputs. Do not interpret an EPUB/ZIP fixture as a complete codebase or product archive.

## Evidence

- `package.json`, `mobile/package.json`
- `scripts/run-tests.js`, `test/`, `mobile/tests/`, `mobile/e2e/`
- `TESTING.md`, `.github/workflows/ci.yml`
- `test-fixtures/`, `mobile/test-fixtures/`, `Lirune-Android-RealFile-QA/`
