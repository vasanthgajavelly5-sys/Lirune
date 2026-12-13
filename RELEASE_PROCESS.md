# Lirune Reader — Release & Publication Process

## 1. Distribution Channels & Current Platform Policy

| Platform | Target Channel | Current Version | Publication Rule |
|---|---|---|---|
| **Windows** | Direct GitHub Installer (`NSIS`) & Store prep (`APPX`) | `6.1.1` | Signed Authenticode / Partner Center credentials required before replacing public `v6.1.1` or claiming `Signed`. |
| **Android** | GitHub Direct Release APK **only** (No Google Play) | `5.1.1` (`versionCode 16` candidate; `15` live) | Must be V2 signed strictly by continuity certificate `EF:68:EC:8A:21:82:A7:87:0D:EB:C0:EC:EB:28:31:1A:75:8D:44:92:19:B8:4E:7A:98:33:37:9C:DE:E5:16:D1` (`CN=Lirune Reader Release, OU=Android`). Temporary `lirune-ci` builds are rejected on release tags. |
| **iOS** | **PAUSED / FROZEN** | `5.1.0` | No IPA builds, tests, or App Store submissions until explicitly unpaused. |

---

## 2. Mandatory Pre-Release Pipeline (`.github/workflows/release-gate.yml`)

1. **Stage 1–3 (Source, Modernization & Security):** `npm ci`, version check, `npm run lint`, `npm run check:modernization`, `node scripts/audit-prod.js`, mobile `lint`, `typecheck`, `check:pdfjs`, `check:notices`, `npm --prefix mobile audit --omit=dev --audit-level=high`, `WEBSITE_FEATURE_PARITY_AUDIT.md` check.
2. **Compliance & Source Correspondence:**
   - Regenerate SPDX 2.3 SBOMs (`node scripts/generate-sboms.js`) -> confirm `NOASSERTION=0`.
   - Generate GPL-3.0 §6 source bundles (`node scripts/build-corresponding-source.js`) -> confirm signing keys, `.jks`, `.pfx`, `.env` are excluded.
3. **Stage 4–7 & 9–11 (Windows):** Unit/integration tests, real Electron E2E, NSIS build, `validate:release`, silent install -> launch -> BAT dry-run -> upgrade -> uninstall verification.
4. **Stage 4–5 & 8 (Android):** Mobile tests (`npm --prefix mobile test`), release APK build signed via protected GitHub Secrets (`LIRUNE_ANDROID_KEYSTORE_BASE64`, `LIRUNE_ANDROID_STORE_PASSWORD`, `LIRUNE_ANDROID_KEY_ALIAS`, `LIRUNE_ANDROID_KEY_PASSWORD`), `apksigner` SHA-256 continuity verification, `check-apk-offline.js` (`INTERNET` absent), and Android emulator lifecycle E2E.

---

## 3. Website Release Synchronization (`Lirune-Website`)

- Website repository (`vasanthgajavelly5-sys/Lirune-Website`) pulls live GitHub Release asset URLs, sizes, and SHA-256 checksums via `scripts/sync-releases.mjs` and deploys to Firebase Hosting (`lirune-reader-1aa95` / `https://lirune-reader.web.app`).
- Automated GitHub Actions deploy requires `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`; manual fallback uses `npx -y firebase-tools@latest deploy --only hosting --project lirune-reader-1aa95 --non-interactive` followed by `node scripts/verify-live.mjs`.
