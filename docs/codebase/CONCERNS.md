# Mapping Notes and Open Questions

This is a source-orientation file, not a code audit. It records observable boundaries and unresolved mapping issues; it does not claim defects or security findings.

## Intent versus checkout

| Topic | Stated/project evidence | Current checkout evidence |
|---|---|---|
| Product | README describes Lirune Reader on Windows and Android, offline/local reading | Both root Electron source and `mobile/` Expo source, manifests and tests are present |
| Source branch layout | `README.md` says Android source is maintained on an `android` branch | The current checkout includes tracked mobile source and Android-specific CI/plugin files |
| Desktop release version | README badges/install text reference 6.0.0 | Root `package.json` says 6.1.0 |
| Android release version | README/mobile release docs reference 5.0.0 | `mobile/package.json` and `mobile/app.json` say 5.1.0 |
| Android architecture doc | `ANDROID_ARCHITECTURE.md` describes Expo 57 / RN 0.86 and 4.0.4 | Mobile package currently declares Expo 58 / RN 0.88.1 and 5.1.0 |
| Fixture distinction | QA/test docs identify sample corpus and fixtures | ZIP/EPUB/PDF/etc files in fixture directories are test inputs, not product source |

## High-churn areas (last 90 days)

Git history shows most changes in `package.json` (46 paths), `index.html` (40), `js/library.js` (39), `mobile/components/reader/EpubReaderView.tsx` (38), and `package-lock.json` (30). This is a change-planning signal only, not a quality judgment. Gathered with `git log --since=90.days --name-only`.

## Large files / ownership map

Large maintained files include `js/library.js`, `js/epubLoader.js`, `js/settingsUI.js`, `mobile/app/folders/index.tsx`, `mobile/app/(tabs)/search.tsx`, and `mobile/components/reader/EpubReaderView.tsx`. Their responsibilities are mapped in `STRUCTURE.md`; this inventory alone does not establish a defect.

## Questions requiring product/maintainer intent

1. [ASK USER] Should this repository be treated as the authoritative combined Windows + Android source checkout, or should future work assume the branch split described by `README.md`?
2. [ASK USER] Which release version pair should future release-facing documentation reflect: root desktop 6.1.0 / mobile 5.1.0 from manifests, or the README's referenced 6.0.0 / 5.0.0 releases?
3. [ASK USER] Is `ANDROID_ARCHITECTURE.md` intended to be kept current with the `mobile/` source, or is it a historical branch note?

## Evidence

- `README.md`, `package.json`, `mobile/package.json`, `mobile/app.json`
- `ANDROID_ARCHITECTURE.md`, `mobile/README.md`
- Git history (`git log --since=90.days --name-only`)
- `test-fixtures/`, `mobile/test-fixtures/`, `Lirune-Android-RealFile-QA/`, `.gitignore`, `mobile/.gitignore`
