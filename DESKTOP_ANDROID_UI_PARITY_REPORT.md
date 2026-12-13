# Lirune Reader — Desktop vs Android UI Parity Report

**Audit Date:** 2026-12-13  
**Audited Builds:** Windows Desktop (`6.1.1` Electron) & Android Mobile (`5.1.1`, `versionCode 16`, Expo/React Native)  
**Frozen Platform:** iOS (`5.1.0`) preserved, excluded from active builds and runtime runs.

---

## 1. Cross-Platform Feature & Interaction Parity Matrix

| Feature Area | Windows Desktop (`6.1.1`) | Android Mobile (`5.1.1`) | Parity Verdict & Intentionally Platform-Specific Behavior |
|---|---|---|---|
| **First Run & Onboarding** | Inline welcome showcase in Library (`Try Welcome to Lirune`, `Add files`, drag-and-drop note, zero search box) | 2-step guide + Storage Access / Limited Access prompt -> Welcome empty state (`Import Book`, `Open without importing`, zero search box) | **ALIGNED** — Empty-state search stays hidden on both platforms; Android handles Android 11+ SAF / All Files access disclosure natively. |
| **Library Navigation & Greeting** | Top bar (`#lib-nav`) + single greeting (`Welcome to Lirune!` / time-aware greeting) + Search & Sort row + Continue Reading + My Library | Bottom 4-tab bar + Hamburger drawer on phones (`<640dp`) / Persistent `84dp` Rail on tablets (`>=680dp`) + shared `js/greeting.js` engine | **ALIGNED** — Core greeting precedence and 2-slot Continue Reading match cleanly. |
| **Direct Open vs Import** | `Open File` (`#direct-open-file-btn` -> `App.openDirectReader`, reads original path via short-lived token, zero IndexedDB persistence) | Header & empty-state `Open without importing` + Folders tap (`createDirectOpenBook`, `isDirectOpen` guards, zero SQLite library write) | **ALIGNED** |
| **Import Queue & Cancellation** | Top pill + Modal with `Queued`/`Importing`/`✓ Successfully Imported`/`Cancelled`/`✗ Failed`, `All`/`Successfully Imported` filters, 2-option cancel (`Stop & load only imported` / `Cancel entirely` with rollback) | `ImportQueuePill` + modal with matching status labels, `Successfully Imported` filter, stop-keep & cancel-all rollback, orphaned queue recovery on restart | **ALIGNED** |
| **Reader Loading Experience** | `#reader-loading`: preserved toolbar & background, small centered spinner + `Opening book...`, no modal/ring/percentage | Preserved header/canvas background, compact spinner + `Opening book...`, no modal/ring/percentage | **ALIGNED** |
| **Auto-Scroll & Read Aloud** | Toggle button + floating speed/pause/stop bar; pauses/stops cleanly on close, doc switch, search, reduced motion | Shared `js/autoScrollState.js` contract + `ReaderControls` Auto-Scroll pill & speed bar + Expo Speech TTS sheet | **ALIGNED** |
| **PDF Signing (Non-PKI Local)** | `Sign PDF` toolbar modal (`js/pdfSigning.js`): draw canvas + PNG/JPG import, page/width/XY placement, `pdf-lib@1.17.1` separate signed Save As + reopen check | `PdfSigningModal.tsx` (`mobile/services/pdf/pdfSigning.ts`): touch/stylus WebView draw + PNG/JPG import, interactive drag/zoom/page, SAF non-overwrite save + reopen check | **ALIGNED** — Neither claims cryptographic CA certificates. |
| **JSON Interactive Page Cards** | `StructuredAdapter` renders `.doc-page-card.json-page-card`, live filter + expand/collapse, XSS escaped (`DocumentAdapter.sanitizeHtml`) | `StructuredTextParser` + `StructuredTextReaderView` (`postMessage`-only JSON filter/expand/collapse, schema validated) | **ALIGNED** |
| **Settings & Accessibility** | Expandable drawer (`Appearance`, `Reading` incl. Read Aloud, `Accessibility` incl. Shortcuts & Storage & Data); Dark/System/Light switch + custom accent Apply & Reset | Scrollable tabs/sections (`Appearance`, `Reader Defaults`, `Navigation`, `Accessibility`, `Storage`, `Reading Profiles`); Dark/Light/System switch + custom hex accent Apply + high-contrast toggle | **ALIGNED** — Mobile exposes `Shortcuts` in Settings/Navigation cleanly; Windows consolidates `Storage & Data` inside `Accessibility`. |
| **About & Legal Centralization** | Single branding, tagline, `6.1.1`, `Vasanth Gajavelly`, `lirune-reader.web.app`, `Privacy Policy`, concise `GNU GPL v3.0`, single Buy Me a Coffee; `LICENSE`/`THIRD_PARTY_NOTICES.md`/`licenses/*` in `app.asar` | Same streamlined About structure (`5.1.1` on Android), external links via `Linking.openURL`, `20` `assets/legal/*` entries inside APK (`mobile/app/legal-notices.tsx` still kept as legacy fallback route) | **ALIGNED** |
| **Format Catalogue** | `71` registry / `69` adapter IDs; `.msg`/HEIF (`msg-parser`, `libheif-js`) desktop-native | `71` model / `75` Kotlin IDs; compressed RAR4/5/7z falls back cleanly in Hermes (`readRarFallbackEntries` stored entries only) | **PARITY VERIFIED** (`validate:formats` 100%) |

---

## 2. UI Audit Defects Discovered (Phase 6) Requiring Phase 7–9 Fixes
1. **Desktop & Mobile WCAG 2.2 AA Contrast (`--text-tertiary` & `Colors.light.textMuted`):**
   - Desktop Dark `--text-tertiary` (`#68667A` on `#171C24`: `3.07:1`), Desktop Light `--text-tertiary` (`#6F7D86` on `#F3F5F6`: `3.88:1`, on `#FFFFFF`: `4.24:1`), and Mobile Light `textMuted` (`#888884` on `#FFFFFF`: `3.56:1`) all fell short of `4.5:1`.
2. **Desktop Form Accessibility (`index.html`):**
   - `15` visible form controls (`#search-input`, `#reading-profile-select`, `#details-edit-*`, `#note-textarea`, `#archive-select-all-cb`, `#pdf-sign-*`) lacked `aria-label` or explicit `<label for="...">`.
3. **Mobile Small Interactive Touch Targets Missing `hitSlop`:**
   - `miniBtn` (`28×28`, `settings.tsx`), `tuningButton` (`28×28`, `TtsControlsSheet.tsx`), several `stepBtn` instances (`28×28`, `SettingsSheet.tsx`), `exportButton` (`34×34`, `annotations.tsx`), and `PdfSigningModal` `closeBtn`/`stepBtn` lacked `hitSlop` to achieve `>= 44×44dp` tap area.
4. **Legacy Orphan Route (`mobile/app/legal-notices.tsx`):**
   - Route exists for backward deep-link compatibility while About screen directs users cleanly to `https://lirune-reader.web.app/legal`; lacks dark theme context styling compared to modern `about.tsx`.
