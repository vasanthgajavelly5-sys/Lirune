# Website Automated Deployment Status

Date: 2026-12-13  
Repository: `vasanthgajavelly5-sys/Lirune-Website` (`master` @ `fa2225a`)  
Firebase Project: `lirune-reader-1aa95` (`https://lirune-reader.web.app`)

## Status Summary

- **Manual Firebase CLI Deployment:** PASS — Deployed `62` public files & `105` built dist assets via `npx -y firebase-tools@latest deploy --only hosting --project lirune-reader-1aa95 --non-interactive` under authenticated maintainer session (`vasanth.gajavelly2000@gmail.com`). Live verification via `scripts/verify-live.mjs` returned HTTP 200 across all 19 routes/legal assets.
- **GitHub Actions Automated Deployment (`.github/workflows/deploy-website.yml`):** **BLOCKED** — Workflow is properly configured and fails closed when neither `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` nor `FIREBASE_TOKEN` is configured in GitHub repository Secrets (`gh secret list` returns empty).

## Required User Setup to Unblock Automated CI Deployment

1. Generate a least-privilege Firebase Hosting deploy service-account JSON key (role: **Firebase Hosting Admin**) for project `lirune-reader-1aa95`.
2. In GitHub: `vasanthgajavelly5-sys/Lirune-Website` -> **Settings** -> **Secrets and variables** -> **Actions** -> **New repository secret**.
3. Create secret `FIREBASE_SERVICE_ACCOUNT_LIRUNE_READER_1AA95` with the service-account JSON content.
4. Re-run `.github/workflows/deploy-website.yml` (`Deploy Lirune Website to Firebase Hosting`) and confirm both the `Deploy to Firebase Hosting` and `Verify Live Production Website` steps succeed.
