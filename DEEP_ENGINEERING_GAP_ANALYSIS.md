# Lirune Reader — Deep Engineering Gap Analysis

**Analysis Date:** 2026-12-13  
**Scope:** Windows Electron (`C:\lirune`), Mobile (`C:\lirune\mobile`, Android active / iOS frozen), Website (`C:\Users\vasanth\Lirune-Website`), GitHub Actions CI/CD, and Security Posture.

---

## 1. Executive Severity Matrix

| Severity | Count | Summary |
|---|---:|---|
| **Critical** | `0` | Zero open CVEs (`npm audit: 0`, `Dependabot: 0`, `CodeQL: 0`, `Secret Scanning: 0`), `INTERNET` permission absent from release APK, Electron `contextIsolation: true` / `nodeIntegration: false` / `sandbox: true` verified. |
| **High** | `2` | 1. Circular dependency in mobile navigation components (`LiruneBottomTabBar.tsx` <-> `LiruneSideNav.tsx`).<br>2. Cross-platform boundary leak forcing Metro root `watchFolders` (`mobile/services/reader/autoScroll.ts` -> `js/autoScrollState.js` & `mobile/services/greetings/greetingService.ts` -> `js/greeting.js`). |
| **Medium** | `4` | 1. `20` `getBookRepository() as any` casts across `mobile/state/{settingsStore,libraryStore,annotationStore}.ts` due to incomplete `BookRepository` TypeScript interface.<br>2. Root Desktop `npm run lint` performs only `node --check` syntax checks and `tsconfig.desktop.json` excludes `main.js` and `js/` (`strict: false`).<br>3. `10` verified dead/unused files in `mobile/` (`knip`) + `7` root ESLint unused-var / parser warnings + missing ESM override for `js/reader/pdfjs-loader.js`.<br>4. External signing & CI automation blockers (`NotSigned` Windows EXE/APPX; empty `LIRUNE_ANDROID_KEYSTORE_*` and `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` secrets at campaign start). |
| **Low** | `4` | 1. `TypeDoc 0.28.20` crashes under root `minimatch@11.0.10` security override (`mini.matchOne is not a function`).<br>2. `mobile/services/archive/LibArchive.ts:6` uses `eval('require')` to dodge Hermes/Metro bundling; unused on Android Hermes (falls back to `readRarFallbackEntries`).<br>3. `Lirune-Website` lacks ESLint configuration and has `11` Prettier style-drift scripts + `4` `.astro` trailing-newline diffs.<br>4. Canonical contributor docs missing (`ARCHITECTURE.md`, `DEVELOPMENT.md`, `RELEASE_PROCESS.md`). |

---

## 2. Detailed Tool Findings & Code Evidence

### A. Architecture & Boundary Analysis (`dependency-cruiser@18.9.1`, `263 modules / 1,056 deps`)
1. **[HIGH] Circular Dependency (`no-circular`):**
   - `mobile/components/navigation/LiruneBottomTabBar.tsx:18` imports `useLiruneNavigation, isNavRouteActive` from `mobile/components/navigation/LiruneSideNav.tsx`.
   - `mobile/components/navigation/LiruneSideNav.tsx:24` imports `LiruneBottomTabBar` from `mobile/components/navigation/LiruneBottomTabBar.tsx`.
   - **Impact:** Fragile React module initialization order during bundler refactoring.
   - **Planned Remediation:** Extract `NavigationContext`, `useLiruneNavigation`, and `isNavRouteActive` into a leaf module (`mobile/components/navigation/NavigationContext.tsx`) so both components depend downward without a cycle.

2. **[HIGH] Desktop-to-Mobile Boundary Leak (`mobile-no-desktop-imports`):**
   - `mobile/services/reader/autoScroll.ts:8` imports `../../../js/autoScrollState.js`.
   - `mobile/services/greetings/greetingService.ts:1` imports `../../../js/greeting.js`.
   - `mobile/metro.config.js:5` sets `config.watchFolders = [path.resolve(__dirname, '..')]` solely to resolve these parent paths outside `mobile/`.
   - **Impact:** Tight coupling between Desktop browser `<script>` UMD files and Expo Metro resolution; causes Metro path-resolution failures on misconfigured runners. Keep documented clearly in `ARCHITECTURE.md` (relocation out of `js/` deferred or wrapped safely to avoid breaking Windows `<script>` tags & existing release checks under Ponytail `ultra`).

3. **[MEDIUM] Incomplete `BookRepository` Interface Causing Type Erasure (`20` `as any` casts):**
   - `mobile/repositories/BookRepository.ts:3-55` omits preference, collection-membership, and reading-session methods actually implemented on `SQLiteBookRepository.ts`.
   - Consequently `mobile/state/settingsStore.ts`, `mobile/state/libraryStore.ts`, and `mobile/state/annotationStore.ts` repeatedly bypass strict typing via `getBookRepository() as any`.
   - **Planned Remediation:** Add the missing implemented method signatures to `BookRepository.ts` and remove unnecessary `as any` casts cleanly.

### B. Dead Code & Dependency Hygiene (`knip@6.55.0`)
1. **Desktop False Positives (Keep):** `index.html:10-1528` loads `39` `<script src="js/...">` scripts + `1` ESM loader (`js/reader/pdfjs-loader.js`), plus `<script src="node_modules/{jszip,epubjs,cfb,pdf-lib}/...">` directly in the renderer DOM. Thus `knip` flags `cfb`, `epubjs`, `msg-parser`, `pdf-lib`, `pdfjs-dist`, `utif`, and `js/*.js` as unused even though they are active runtime modules.
2. **Mobile Dead Files (`10` confirmed `0`-reference files / barrels):**
   - `mobile/components/Button.tsx`
   - `mobile/components/Card.tsx`
   - `mobile/components/Styles.ts`
   - `mobile/components/diagnostics/StorageDiagnosticsModal.tsx`
   - `mobile/components/index.ts`
   - `mobile/hooks/index.ts`
   - `mobile/hooks/useBooks.ts`
   - `mobile/models/DocumentCapabilities.ts` (also flagged `no-orphans` by `dependency-cruiser`)
   - `mobile/state/index.ts`
   - `mobile/state/scanStore.ts`
   - *Note:* Verify zero indirect test file-path assertions before pruning any dead file in Phase 4!
3. **`mobile/package.json` Dependency Note (`libarchive-wasm` & `@types/jszip`):**
   - `mobile/services/archive/LibArchive.ts:6` loads `libarchive-wasm` dynamically via `eval('require')` (returning `null` on Android Hermes, falling back to pure-TS `readRarFallbackEntries` for RAR headers while compressed RAR4/5/7z remains limited on Android). Keep documented; avoid `eval` warnings by clarifying or checking compatibility safely.

### C. Linting, Typechecking & Formatting Gaps (`eslint@10.17.0`, `eslint@9.39.5`, `prettier@3.10.2`)
- **Desktop ESLint (`npx eslint main.js preload.js js scripts`):**
  - `1` parser error on `js/reader/pdfjs-loader.js:10` (requires `sourceType: 'module'` override in `eslint.config.mjs`).
  - `99` warnings: genuine unused catch/local variables (`js/db.js:111,479,494`, `js/epubLoader.js:20,22,32,33,1007,1048`, `js/formats.js:287`, `js/library.js:483,2431-2433,2836`, `js/readAloud.js:27`) plus expected top-level global `<script>` declarations (`AppPrefs`, `LiruneDB`, `EpubLoader`, etc.) and `perfectionist/sort-imports` ordering hints in scripts/tests.
- **Mobile ESLint (`npm --prefix mobile run lint`):** `0` errors, `14` warnings.
- **Desktop TypeScript (`tsconfig.desktop.json`):** Covers only `preload.js` and `4` `scripts/*.js` files under `strict: false`.
- **Website (`Lirune-Website`):** No ESLint configuration; `11` scripts deviate from Prettier default formatting (`sync-releases.mjs`, `test-routes.js`, etc.); `4` `.astro` files under `src/pages/legal/` have uncommitted trailing newline diffs.
- **TypeDoc (`0.28.20`):** Incompatible with root `package.json` `"overrides": { "minimatch": "^11.0.10" }` (`TypeError: mini.matchOne is not a function`). Security override takes precedence over TypeDoc HTML generation.

### D. Security & Android Manifest Boundaries
- **Desktop (`main.js` / `index.html`):** Verified `nodeIntegration: false` (`333`), `contextIsolation: true` (`334`), `sandbox: true` (`335`), `will-navigate` (`396`) & `setWindowOpenHandler` (`408`) navigation blocks, and strict CSP (`index.html:7`, `default-src 'self'; object-src 'none'; form-action 'none'`).
- **Desktop Document Search (`js/reader/readerController.js:672-673`):** Properly calls `Utils.escapeHTML(hit.excerpt || '')` before injecting `<mark>` tags into `innerHTML`.
- **Mobile WebViews (`SpreadsheetReaderView.tsx:160,297`):** Interpolates `row` strictly from regex integer capture `/^sheet:(\d+):row:(\d+):col:(\d+)$/`, safe from injection; `StructuredTextReaderView.tsx` already hardened to `postMessage`.
- **Android APK Permissions (`aapt dump permissions` on `app-release.apk`):**
  - Strictly offline: `android.permission.INTERNET` and `SYSTEM_ALERT_WINDOW` stripped (`src/release/AndroidManifest.xml`).
  - `android.permission.MANAGE_EXTERNAL_STORAGE` retained intentionally per `withLiruneStorage.js` (`isAllFiles`) for direct folder scanning in **GitHub-only distribution** (ineligible for Google Play, compliant with GitHub-only distribution policy).

---

## 3. Improvement Roadmap (Phases 4–10)
1. **Structural Fixes (Phase 4/5):** Break `LiruneSideNav` <-> `LiruneBottomTabBar` circular dependency; complete `BookRepository` interface & remove `as any` casts; fix `eslint.config.mjs` ESM override for `js/reader/pdfjs-loader.js`; prune confirmed zero-reference dead files/unused locals where safe; configure Prettier/CI cleanliness.
2. **Documentation Normalization (Phase 4/5):** Add `ARCHITECTURE.md`, `DEVELOPMENT.md`, `RELEASE_PROCESS.md`; refresh stale QA/version/artifact reports (`PDF_SIGNING_FEATURE_REPORT.md`, `NEXT_RELEASE_VERSION_MAP.md`, `FINAL_RELEASE_ARTIFACT_MANIFEST.md`, etc.).
3. **CI & Signing Readiness (Phase 7/8):** Configure Android release keystore secrets in `vasanthgajavelly5-sys/Lirune` (`gh secret set` via stdin) using `C:\Users\vasanth\.android\keystores\lirune-release.jks`; document external blockers (Windows Authenticode cert, Partner Center Store account, Website Firebase service account secret, Marketplace plugins).
