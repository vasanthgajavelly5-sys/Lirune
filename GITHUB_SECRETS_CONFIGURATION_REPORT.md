# Lirune — GitHub Secrets Configuration Report

**Configuration Date:** 2026-12-13  
**Method:** Configured securely via stdin (`gh secret set`) directly from existing local Gradle release credentials (`C:\Users\vasanth\.gradle\gradle.properties` & `C:\Users\vasanth\.android\keystores\lirune-release.jks`) with zero secret material printed, logged, or committed.

---

## 1. Repository Secret Status (`vasanthgajavelly5-sys/Lirune`)

| Secret Name | Referenced By Workflow | Status | Verification |
|---|---|---|---|
| `LIRUNE_ANDROID_KEYSTORE_BASE64` | `.github/workflows/release-gate.yml` (`stage-android-mobile`) | **CONFIGURED** (`2026-12-13T08:55:17Z`) | `gh secret list` verified; encodes existing continuity keystore `lirune-release.jks` (len `5084` base64 chars) |
| `LIRUNE_ANDROID_STORE_PASSWORD` | `.github/workflows/release-gate.yml` | **CONFIGURED** (`2026-12-13T08:55:18Z`) | `gh secret list` verified |
| `LIRUNE_ANDROID_KEY_ALIAS` | `.github/workflows/release-gate.yml` | **CONFIGURED** (`2026-12-13T08:55:19Z`) | `gh secret list` verified (`lirune-release`) |
| `LIRUNE_ANDROID_KEY_PASSWORD` | `.github/workflows/release-gate.yml` | **CONFIGURED** (`2026-12-13T08:55:20Z`) | `gh secret list` verified |
| `LIRUNE_WEBSITE_DISPATCH_TOKEN` | `.github/workflows/notify-website-release.yml` | **NOT CONFIGURED (External User PAT Needed)** | Cross-repo release webhook notification requires a user-generated fine-grained PAT (`actions:write` on `Lirune-Website`); scheduled/manual `sync-lirune-releases.yml` remains available |
| `CSC_LINK` / `WIN_CSC_LINK` | Windows Authenticode Signing (`electron-builder`) | **NOT CONFIGURED (External Cert Needed)** | No Windows code-signing certificate or SignPath approval present locally |

---

## 2. Website Repository Secret Status (`vasanthgajavelly5-sys/Lirune-Website`)

| Secret Name | Referenced By Workflow | Status | Action Required |
|---|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` | `.github/workflows/deploy-website.yml` & `sync-lirune-releases.yml` | **NOT CONFIGURED (BLOCKED on External Key)** | User must create a least-privilege Firebase Hosting deploy service account JSON for project `lirune-reader-1aa95` and upload via GitHub Repository Settings -> Secrets -> Actions |
| `FIREBASE_TOKEN` | Fallback Firebase auth in website workflows | **NOT CONFIGURED** | Optional alternative to service-account JSON (`FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` preferred) |
| `GITHUB_TOKEN` | Built-in GitHub Actions token | **AUTOMATIC** | Provided by GitHub Actions |
