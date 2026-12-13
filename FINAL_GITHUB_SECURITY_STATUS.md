# Lirune — GitHub Security & Dependency Alert Status

**Repository:** `vasanthgajavelly5-sys/Lirune`  
**Audit Date:** 2026-12-13

## 1. Executive Security Summary

| Security Category | Live GitHub / Local Status | Evidence |
|---|---|---|
| **Open Dependabot Alerts** | **`0`** | `gh api repos/vasanthgajavelly5-sys/Lirune/dependabot/alerts` (`open == 0`; alert `#72` fixed cleanly `2026-12-09T18:06:00Z`) |
| **Open CodeQL Alerts** | **`0`** | `gh api repos/vasanthgajavelly5-sys/Lirune/code-scanning/alerts` (`open == 0`) |
| **Open Secret Scanning Alerts** | **`0`** | `gh api repos/vasanthgajavelly5-sys/Lirune/secret-scanning/alerts` (`open == 0`) |
| **Desktop `npm audit` (Full incl. Dev)** | **`0` vulnerabilities** | `npm audit` -> `found 0 vulnerabilities` |
| **Desktop Production Audit** | **`0` vulnerabilities** | `npm run audit:prod` -> `audit-prod: 0 total vulns, 0 production high/critical. OK.` |
| **Mobile Production Audit** | **`0` vulnerabilities** | `npm --prefix mobile audit --omit=dev --audit-level=high` -> `found 0 vulnerabilities` |
| **Android APK Permission Boundary** | **PASS (`INTERNET` absent)** | `node scripts/check-apk-offline.js mobile/android/app/build/outputs/apk/release/app-release.apk` -> `Release APK has no INTERNET permission.` |
| **GitHub Actions Signing / Deploy Secrets** | **Android CI Secrets CONFIGURED / Website & Windows BLOCKED** | `LIRUNE_ANDROID_KEYSTORE_BASE64`, `LIRUNE_ANDROID_STORE_PASSWORD`, `LIRUNE_ANDROID_KEY_ALIAS`, and `LIRUNE_ANDROID_KEY_PASSWORD` configured on `vasanthgajavelly5-sys/Lirune` (`gh secret list` verified); `Lirune-Website` still awaits `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` |
