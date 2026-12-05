# Coding Conventions Map

## Naming

| Item | Observed convention | Example |
|---|---|---|
| Desktop files | camelCase, with format-family names | `js/reader/readerController.js`, `js/reader/pdfAdapter.js` |
| Mobile components/types/parsers | PascalCase | `mobile/components/reader/EpubReaderView.tsx`, `mobile/services/epub/readerDocument.ts` (file casing varies by module) |
| Mobile hooks | `use` + PascalCase | `mobile/hooks/useBooks.ts` |
| Functions/variables | camelCase | `main.js`, `mobile/services/import/ImportService.ts` |
| Constants | Upper snake or upper camel in local modules; not globally uniform | `MAX_BOOK_FILE_SIZE` in `main.js`; `DB_NAME` in `Database.ts` |
| Private implementation details | underscore-prefixed methods appear in adapters/services; not universal | `js/reader/cbzAdapter.js` |

## Formatting and linting

- Desktop `npm run lint` runs `scripts/lint.js`, syntax-checking maintained JavaScript and module scripts; it is not a configurable style linter.
- Mobile ESLint uses Expo flat config in `mobile/eslint.config.js`; command is `npm --prefix mobile run lint`.
- Mobile TypeScript is strict (`mobile/tsconfig.json`). Desktop type-check is a targeted script/config (`scripts/check-types.js`, `tsconfig.desktop.json`), not full project-wide TS conversion.
- No root formatter configuration was found in the tracked root files. `[TODO]` Confirm preferred formatter/line width if one is used outside committed config.

## Imports and modules

- Desktop main/scripts use CommonJS `require`; renderer source is loaded through script tags in `index.html` and exposes global objects. Dynamic `import()` is used for selected bundled parsers.
- Mobile uses TypeScript imports and `@/*` aliases mapped in `mobile/tsconfig.json`; barrel exports exist in `mobile/components/index.ts`, `mobile/hooks/index.ts`, `mobile/state/index.ts`, `mobile/theme/index.ts`, and repositories.
- Keep desktop privileged filesystem work behind preload/main IPC; mobile storage access through storage services/native bridge.

## Errors, logs and sensitive data

- Desktop uses thrown errors and user-facing toast/error handling in renderer; main process validates IPC inputs and logs operational failures. See `main.js`, `preload.js`, `js/reader/readerController.js`.
- Mobile services use typed error helpers and tagged logger with redaction (`mobile/utils/errors.ts`, `mobile/utils/logger.ts`); UI shows structured error/blocked-file dialogs.
- Data-bearing import/reader flows should preserve validation and archive/file size limits. See `mobile/services/security/`, `js/reader/documentAdapter.js`, and `main.js`.

## Tests

- Desktop Node tests use `*.test.js` under `test/`, with unit/integration/e2e subdirectories as listed in `TESTING.md` and `package.json`.
- Mobile tests use `*.test.ts` under `mobile/tests/`, executed with Node's built-in test runner; UI scenario YAML is under `mobile/e2e/`.
- Test fixture files are input data, not app source. No coverage threshold is declared in the inspected manifests/configs: `[TODO]`.

## Evidence

- `scripts/lint.js`, `scripts/check-types.js`, `tsconfig.desktop.json`
- `mobile/eslint.config.js`, `mobile/tsconfig.json`, `mobile/utils/logger.ts`, `mobile/utils/errors.ts`
- `index.html`, `mobile/components/index.ts`, `mobile/repositories/index.ts`
- `package.json`, `mobile/package.json`, `TESTING.md`
