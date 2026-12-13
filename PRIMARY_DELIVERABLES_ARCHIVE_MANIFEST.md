# Lirune Reader — Primary Deliverables Archive Manifest

**Archive Path:** [`Lirune-Reader-Primary-Deliverables.zip`](./Lirune-Reader-Primary-Deliverables.zip)  
**Total Entries:** `52` files (`0` duplicate entries)

## Contents Included

- **Audit, Security, Release & Compliance Reports (`30` `.md` files):**
  - `ASSET_COPYRIGHT_AND_LICENSE_AUDIT.md`
  - `CHANGELOG.md`
  - `CONFIDENTIALITY_AND_CODE_PROVENANCE_REVIEW.md`
  - `COPYRIGHT.md`
  - `CORRESPONDING_SOURCE_AND_RECIPROCAL_LICENSE_REPORT.md`
  - `DEPENDENCY_POLICY.md`
  - `FINAL_FORMAT_VALIDATION_MATRIX.md`
  - `FINAL_GITHUB_SECURITY_STATUS.md`
  - `FINAL_RELEASE_ARTIFACT_MANIFEST.md`
  - `FINAL_RELEASE_READINESS_REPORT.md`
  - `FINAL_WINDOWS_ANDROID_RELEASE_REPORT.md`
  - `IP_CODE_PROVENANCE_AUDIT.md`
  - `IP_LICENSE_AUDIT.md`
  - `LIRUNE_CODE_SIGNING_AUDIT.md`
  - `LIRUNE_IP_OWNERSHIP_AND_BRANDING_REVIEW.md`
  - `NEXT_RELEASE_VERSION_MAP.md`
  - `PDF_SIGNING_FEATURE_REPORT.md`
  - `PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md`
  - `PRIVACY.md`
  - `PRIVACY_AND_DATA_HANDLING_AUDIT.md`
  - `PST_SUPPORT_AND_LICENSE_RESOLUTION.md`
  - `RELEASE_COMPLIANCE_MANIFEST.md`
  - `RESUME_STATUS_AUDIT.md`
  - `SECURITY.md`
  - `THIRD_PARTY_LICENSE_AUDIT.md`
  - `THIRD_PARTY_NOTICES.md`
  - `THIRD_PARTY_SERVICE_TERMS_REVIEW.md`
  - `TRADEMARK.md`
  - `WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md`
  - `WEBSITE_FEATURE_PARITY_AUDIT.md`
- **Third-Party License Texts (`18` files under `licenses/`):** Includes `MIT-pdf-lib.txt`, `LGPL-3.0-libheif-js.txt`, `LGPL-3.0-libheif-full.txt`, `MIT-or-GPL-3.0-jszip.md`, `Apache-2.0-*`, `BSD-*`, and `THIRD_PARTY_NOTICES.md`.
- **SPDX 2.3 SBOMs (`4` `.spdx.json` files under `release/compliance/`):**
  - `lirune-windows-sbom.spdx.json` (`300` packages, `NOASSERTION=0`)
  - `lirune-android-sbom.spdx.json` (`805` packages, `NOASSERTION=0`)
  - `lirune-ios-sbom.spdx.json` (`910` packages, `NOASSERTION=0`)
  - `lirune-sbom.spdx.json` (`1,216` packages, `NOASSERTION=0`)

## Extraction & Hygiene Validation
- Verified by full ZIP extraction (`node qa-evidence/fixtures/build-zip.cjs`): `52/52` byte-for-byte parity (`mismatches: 0`), `secretHits: 0` (`.pem`, `.key`, `.pfx`, `.p12`, `.jks`, `.keystore`, `.p8`, `.mobileprovision` excluded).
