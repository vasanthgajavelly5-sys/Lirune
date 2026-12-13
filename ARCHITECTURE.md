# Lirune Reader — System Architecture

**Applies to:** Windows Desktop (`6.1.1`) and Android Mobile (`5.1.1`, `versionCode 16`).  
**Frozen Platform:** iOS (`5.1.0`) source tree is preserved in `mobile/`, with automated builds and testing currently paused.

---

## 1. High-Level Multi-Platform Structure

Lirune Reader maintains two offline-first local-storage client shells backed by aligned format capabilities:

```text
C:\lirune
├── main.js / preload.js / index.html / js/   # Windows Desktop (Electron + Context Isolation + IndexedDB)
├── mobile/                                   # Mobile App (Expo / React Native / SQLite + Kotlin SAF Storage)
│   ├── app/                                  # Expo Router screens ((tabs), reader, folders, settings)
│   ├── components/                           # Navigation, Reader WebViews, PDF Signing Modal, Modals
│   ├── repositories/                         # BookRepository contract & SQLiteBookRepository
│   ├── services/                             # Format parsers, PDF signing, Auto-Scroll, Greetings, Compliance
│   ├── state/                                # Zustand stores (library, reader, settings, importQueue, annotations)
│   └── plugins/                              # Expo config plugins (LiruneStorage, ReleaseSigning, LegalNotices, ShortCxxPath)
├── scripts/                                  # Build, validation, modernization, SBOM & corresponding-source automation
└── release/compliance/                       # Platform SPDX 2.3 SBOMs (`NOASSERTION=0`)
```

---

## 2. Security & Privilege Boundaries

### Windows Desktop (Electron)
- **Renderer Isolation:** `main.js` creates `BrowserWindow` with `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`.
- **IPC Contract (`preload.js`):** Explicit `contextBridge` APIs verified 1:1 by `test/integration/ipc-contracts.test.js`. Direct file reads during "Open without importing" require transient path authorization tokens (`authorizeBookPath` / `consumeAuthorizedBookPath`, 5-minute TTL).
- **Navigation & CSP:** `index.html` enforces `default-src 'self'; object-src 'none'; form-action 'none'`; `main.js` blocks unexpected `will-navigate` and `setWindowOpenHandler` targets.
- **Sanitization:** Untrusted markup and JSON trees are escaped before DOM insertion and delivered safely (`pdf-lib@1.17.1` operates purely locally without overwriting source PDFs).

### Android Mobile (Expo + Kotlin)
- **Strict Offline Release Guarantee:** `mobile/android/app/src/release/AndroidManifest.xml` removes `android.permission.INTERNET` and `SYSTEM_ALERT_WINDOW` via `tools:node="remove"`, enforced post-build by `scripts/check-apk-offline.js`.
- **Storage Access:** Direct Open and folder scanning leverage Kotlin `LiruneStorage` (`mobile/plugins/withLiruneStorage.js`) with SAF content URI support and release-gated `MANAGE_EXTERNAL_STORAGE` (scoped strictly to GitHub direct distribution; excluded from Google Play policy assumptions).
- **WebView Bridge Hardening:** `StructuredTextReaderView.tsx` and reader WebViews apply CSP (`withReaderCsp`) and structured `postMessage` handlers rather than unsanitized `injectJavaScript` user-string interpolation.

---

## 3. Shared Cross-Platform Contracts & Known Boundaries

- **Shared Modules:** `mobile/services/reader/autoScroll.ts` imports `js/autoScrollState.js` and `mobile/services/greetings/greetingService.ts` imports `js/greeting.js`, enabled by `mobile/metro.config.js` (`watchFolders = [path.resolve(__dirname, '..')]`). Future refactors may extract these into a top-level `shared/` package while updating `index.html`, `package.json`, and `validate-release.js` in lockstep.
- **Persistence Separation:** Direct Open (`App.openDirectReader` on Desktop; `createDirectOpenBook` + `isDirectOpen` guards on Mobile) bypasses permanent IndexedDB/SQLite library registration.
- **License & Notice Packaging:** Windows embeds `LICENSE`, `THIRD_PARTY_NOTICES.md`, and `licenses/*` into `app.asar`; Android packages `assets/legal/*` inside the APK via `mobile/plugins/withLegalNotices.js`; full user-facing legal tables live at `https://lirune-reader.web.app/legal`.
