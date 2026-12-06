# Lirune Website — Automated Deployment & Synchronization Status (Phase 16)

**Date:** 2026-12-06  
**Website Repository:** `vasanthgajavelly5-sys/Lirune-Website`  
**Default Branch:** `master` (HEAD `58f04a35cc7f3585a711758a69f8922a2e44db20`)  
**Production Hosting URL:** https://lirune-reader.web.app (Firebase Project `lirune-reader-1aa95`, Hosting target `lirune`)

---

## 1. Current Status Summary

- **Live Production Website State:** **LIVE & CURRENT** (`Windows v6.1.1` / `121.8 MB`, `Android v5.1.1` / `66.5 MB`, exact SHA-256s, unsigned Windows notice, no new iOS release claim). Deployed via authenticated Firebase CLI (`npx firebase-tools deploy --only hosting --non-interactive --project lirune-reader-1aa95`) during Phase 15 and verified again in Phase 16.
- **GitHub Actions Automated Firebase Deployment State:** **BLOCKED (External Credential Missing)** — automated workflow build, release sync (`v6.1.1` & `android-v5.1.1`), sync tests (`9/9`), and static site route checks (`263/263`) all pass on `master`, while Firebase Hosting upload fails closed because GitHub Actions secret `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` is not configured on `vasanthgajavelly5-sys/Lirune-Website`.

---

## 2. Root Causes Identified & Workflow Fixes Applied

Audit of `Lirune-Website` workflows (`d788377` -> `58f04a3`) identified three pre-existing defects that caused automated deployments to either never trigger or silently succeed without uploading:

1. **Silent failure masking in `.github/workflows/sync-lirune-releases.yml`:**
   - `Deploy to Firebase Hosting` previously set `continue-on-error: true`, allowing run `47663615334` to report `success` even though `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` was missing (`Error: Input required and not supplied: firebaseServiceAccount`).
   - **Fix (`58f04a3`):** Removed `continue-on-error: true`, enforced `npm ci`, added safe boolean step outputs (`firebase-creds` checking `secrets.FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` and `secrets.FIREBASE_TOKEN` without printing secret material), and added `Fail if No Firebase Deployment Credential Was Available` so workflows fail loudly when unauthenticated.
2. **Stale branch/project configuration in `.github/workflows/deploy-website.yml`:**
   - Previously targeted non-existent branch `main`, wrong Firebase project `lirune-reader`, and wrong secret name `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER`.
   - **Fix (`58f04a3`):** Re-targeted to `master`, `lirune-reader-1aa95`, and `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`, aligned validation (`test:release-sync`, `build`, `test:site`, `verify-live.mjs`), and enforced the same fail-closed credential check.
3. **Note on cross-repo dispatch token:** `vasanthgajavelly5-sys/Lirune` does not configure `LIRUNE_WEBSITE_DISPATCH_TOKEN` (`gh secret list` empty), so `sync-lirune-releases.yml` relies on hourly cron (`0 * * * *`) or `workflow_dispatch` unless that PAT secret is also added in the Reader repo.

---

## 3. Workflow Runs Waiting on Secret (`master` `58f04a35cc7f3585a711758a69f8922a2e44db20`)

| Workflow | Run ID | Trigger | Sync & Build (`9/9`, `263/263`) | Deployment Gate Result |
|---|---:|---|---|---|
| `Synchronize Lirune Releases & Deploy` | [`47673122291`](https://github.com/vasanthgajavelly5-sys/Lirune-Website/actions/runs/47673122291) | `workflow_dispatch` | **PASS** | **BLOCKED** at `Fail if No Firebase Deployment Credential Was Available` |
| `Deploy Lirune Website to Firebase Hosting` | [`47673122295`](https://github.com/vasanthgajavelly5-sys/Lirune-Website/actions/runs/47673122295) | `push` (`master`) | **PASS** | **BLOCKED** at `Fail if No Firebase Deployment Credential Was Available` |

*(Prior failed workflow parse attempt `d788377`: runs `47673049267` and `47673048149`.)*

---

## 4. Action Required to Unblock Automated GitHub Deployment

No local Firebase service-account key was present or fabricated during this session (`Has env FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95: False`). To enable hands-free GitHub Actions deployments to `lirune-reader-1aa95`:

1. In Google Cloud IAM / Firebase Console for project **`lirune-reader-1aa95`**, create or export a JSON key for a dedicated service account holding only the minimum required **`Firebase Hosting Admin`** (`roles/firebasehosting.admin`) permission (and `Service Usage Consumer` if required by CLI).
2. Open `vasanthgajavelly5-sys/Lirune-Website` -> **Settings -> Secrets and variables -> Actions -> New repository secret**.
3. Create secret **`FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95`** with the raw service-account JSON.
4. *(Optional for instant cross-repo trigger on future Lirune releases)* Add **`LIRUNE_WEBSITE_DISPATCH_TOKEN`** in `vasanthgajavelly5-sys/Lirune` repository secrets scoped to `contents:write` on `Lirune-Website`.
5. Re-run `Synchronize Lirune Releases & Deploy` (`47673122291`) to verify green end-to-end automated deployment + `verify-live.mjs`.
