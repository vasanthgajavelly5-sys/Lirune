# PST Support & License Resolution Report — Lirune Reader

**Date:** 2026-12-06  
**Branch:** `feature/ios-support`  
**Previous Blocker:** `pst-parser@0.0.7` (`NOASSERTION` license + bundled sample `.json` files entering Windows `app.asar`)  
**Final Decision:** **Option C — Removed `pst-parser@0.0.7` from Desktop and Mobile production dependencies and lockfiles; marked `.pst` and `.ost` explicitly unsupported with clear user-facing errors.**

---

## 1. Why `pst-parser@0.0.7` Could Not Ship

Inspection of both the installed npm tarball (`node_modules/pst-parser`) and the upstream GitHub repository (`https://github.com/IJMacD/pst-parser`, retrieved via GitHub API and npm metadata) confirmed:

1. **No License Metadata or Grant:** `node_modules/pst-parser/package.json` (197 bytes), `npm view pst-parser`, `README.md`, and `github.com/IJMacD/pst-parser` (`"license": null`, zero `LICENSE` file) declare no open-source license or redistribution grant.
2. **Bundled Third-Party Sample Payloads:** The npm tarball contains four sample JSON files (`message_2028A4.json`, `message_2097188.json`, `msg-2097188.json`, `out.json`, totaling ~1.16 MB) that were pulled into `app.asar` when `node_modules/pst-parser/**/*` was packaged.
3. **No Upstream Permission on Record:** Repository issues (`IJMacD/pst-parser#1`) contain no licensing clarification or written distribution authorization. Per release policy, public accessibility on npm/GitHub does not authorize GPL-3.0 redistribution.

---

## 2. Evaluation of Replacement Alternatives (Option A vs Option C)

| Candidate Package | Version | License Investigation | Runtime / Architecture Fit | Decision |
|---|---|---|---|---|
| `pst-extractor` (`epfromer/pst-extractor`) | `1.12.0` | npm declares `MIT`, **but** GitHub repo returns `license: null` and 404 on `/LICENSE`; unpacked tarball is `48.4 MB` | Directly imports Node `fs` (`PSTFile.class.ts`) and `Buffer`; incompatible with sandboxed Electron renderer and React Native (Android/iOS) without heavy Node shims | **Rejected** |
| `@socialgouv/archimail-pst-extractor` | `0.2.0` | `Apache-2.0` on GitHub | `96.1 MB` unpacked size; Node `fs`-coupled `pst-extractor` fork; targets Node 14 (`2022`) | **Rejected** |
| `outlook-parser` (`udunknowthin/PSTExtractor`) | `1.2.13` | GitHub repo `license: null`; 64-file package matching `pst-parser` layout | Unverified provenance/license alignment | **Rejected** |
| `outlook-email-parser` | `2.0.0` | No linked GitHub repository URL (`repository.url: ""`) or author attribution | Cannot verify upstream provenance or maintenance; Node stream dependencies (`mailparser`) | **Rejected** |
| `pstpeek` (`Emincanozen/pstpeek`) | `0.1.0-alpha.1` | Valid `MIT` `LICENSE` file on GitHub (`Copyright (c) 2026 pstpeek contributors`) | Explicitly `Experimental (alpha)`, directly imports `node:fs` (`source.ts`, `open.ts`) and Node `Buffer` — fails in React Native Hermes and sandboxed Electron renderer without refactoring | **Not adopted** |
| **Option C: Remove `pst-parser` & disable `.pst`/`.ost`** | N/A | Zero unknown-license third-party code shipped | Preserves clean architecture on Windows, Android, and iOS; all `50` primary + `7` extended + `5` partial formats and `.eml`/`.msg`/`.mbox`/`.mht` email readers remain 100% intact | **Selected** |

---

## 3. Changes Implemented

1. **Dependencies & Lockfiles:**
   - Uninstalled `pst-parser` from root [`package.json`](file:///c:/lirune/package.json) / `package-lock.json` and removed `"node_modules/pst-parser/**/*"` from Electron `build.files`.
   - Uninstalled `pst-parser` from [`mobile/package.json`](file:///c:/lirune/mobile/package.json) / `mobile/package-lock.json` (`found 0 vulnerabilities`).
   - Verified `node_modules/pst-parser` and `mobile/node_modules/pst-parser` (and the 4 upstream `.json` sample fixtures) no longer exist on disk or in built archives (`app.asar`, `app-release.apk`, `LiruneReader.app`).
2. **Safe Unsupported Handling (No Silent Stubbing):**
   - Removed deleted adapters/shims `js/reader/pstAdapter.js`, `mobile/services/email/PstParser.ts`, and `mobile/services/email/pst-parser.d.ts`.
   - Updated [`js/formats.js`](file:///c:/lirune/js/formats.js) and [`mobile/models/Book.ts`](file:///c:/lirune/mobile/models/Book.ts) so `.pst` and `.ost` resolve with `supported: false` and explicit user-facing message: *"Outlook PST/OST archives are not supported because no compatible licensed parser is bundled."*
   - Removed `pst`/`ost` dispatch from [`js/reader/readerController.js`](file:///c:/lirune/js/reader/readerController.js), [`index.html`](file:///c:/lirune/index.html), [`mobile/app/reader.tsx`](file:///c:/lirune/mobile/app/reader.tsx), and retained a fail-closed guard in [`mobile/components/reader/EmailReaderView.tsx`](file:///c:/lirune/mobile/components/reader/EmailReaderView.tsx).
   - Removed `"pst"` and `"ost"` from [`FormatRegistry.kt`](file:///c:/lirune/mobile/plugins/native/lirune-storage/FormatRegistry.kt) (synced to generated Android tree and [`scripts/patch-android-storage.mjs`](file:///c:/lirune/scripts/patch-android-storage.mjs)).
3. **Catalogue & Validation Parity:**
   - Updated [`scripts/generate-format-catalogue.js`](file:///c:/lirune/scripts/generate-format-catalogue.js), [`format-catalogue.json`](file:///c:/lirune/format-catalogue.json), and [`scripts/validate-format-catalogue.js`](file:///c:/lirune/scripts/validate-format-catalogue.js): `50` primary format families remain exact, `7` extended families remain intact, partial families accurately reflect `5` remaining formats (`62` canonical supported families + `3` container capabilities), and validation enforces `supported: false` for `pst`/`ost` across Desktop and Android.

---

## 4. Verification Evidence

- `npm run validate:formats`: `Primary format families: 50`, `Extended: 7`, `Partial: 5`, `Windows & Android registry parity: 100% PASS`.
- `npm --prefix mobile test`: `452/452` pass (updated [`mobile/tests/formatMatrix.test.ts`](file:///c:/lirune/mobile/tests/formatMatrix.test.ts) verifies `.pst`/`.ost` rejection).
- Desktop unit tests ([`test/unit/format-detection.test.js`](file:///c:/lirune/test/unit/format-detection.test.js)), rebuilt Windows ASAR/NSIS, signed Android APK, and macOS iOS `.app` artifact checks confirm complete absence of `pst-parser` and its 4 sample JSON payloads.
