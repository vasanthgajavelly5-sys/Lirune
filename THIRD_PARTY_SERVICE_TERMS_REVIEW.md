# Third-Party API, SDK & Service Terms Review — Lirune Reader

**Date:** 2026-12-06  
**Architecture Verification:** Strictly local-first & offline-only across Windows Desktop, Android, and iOS.

---

## 1. Network, API & External Service Audit

| Surface / Integration | Behaviour Verified in Source | Account / Key Required? | Telemetry / Ads? | Terms & Offline Impact |
|---|---|---|---|---|
| **Windows Desktop Shell** (`index.html`, `main.js`, `preload.js`) | Content Security Policy restricts `default-src 'self'`, `connect-src 'self'`; `test/unit/document-sanitization.test.js` & `main.js` block external shell navigation | None | **None** | Fully offline; zero API dependencies |
| **Android Release APK** (`app-release.apk`) | `release/AndroidManifest.xml` strips `android.permission.INTERNET` via `tools:node="remove"`; verified by `scripts/check-apk-offline.js` & `withLiruneStorage.js` (`meta-data expo.modules.updates.*` stripped) | None | **None** | Enforced at Android OS permission level; zero outbound HTTP calls possible |
| **iOS App** (`mobile/app.json`, WebView Policy) | `READER_WEBVIEW_PROPS` + `allowReaderNavigation` deny `http://`, `https://`, `intent://`, `file://`, and scheme-relative `//` URLs inside reader content | None | **None** | Fully offline except user-initiated external donation link |
| **Expo / React Native / SQLite / Speech** (`expo-speech`, `expo-sqlite`, `expo-document-picker`) | On-device OS frameworks only (Android TTS / iOS `AVSpeechSynthesizer`, local SQLite, native file picker) | None | **None** | Standard MIT Expo SDKs; no Expo EAS Update remote checks shipped (`expo.modules.updates.*` stripped) |
| **Buy Me a Coffee Link** (`index.html`, `mobile/app/(tabs)/about.tsx`) | External browser link `https://buymeacoffee.com/vasanthgajavelly` invoked strictly on explicit user tap | None for reading | None from Lirune | Opens OS browser only on user action |

---

## 2. Discrepancy / Subtlety Noted

- **Android OkHttp `NOTICE` inside APK (`okhttp3/internal/publicsuffix/NOTICE`):** Bundled inside React Native Android core AAR dependencies (React Native links OkHttp internally even when unused in offline mode). Because `release/AndroidManifest.xml` removes `android.permission.INTERNET`, no sockets or network calls can execute at runtime.
- **No Cloud Service Lock-In or API Key Exposure:** Zero third-party SaaS APIs, analytics keys, Firebase SDKs, or telemetry endpoints exist anywhere in Desktop or Mobile bundles.
