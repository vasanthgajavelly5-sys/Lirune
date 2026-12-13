# Lirune Reader — Primary Deliverables Archive Manifest

**Archive Path:** [`Lirune-Reader-Primary-Deliverables.zip`](./Lirune-Reader-Primary-Deliverables.zip)  
**Total Entries:** `47` files (`0` duplicate entries)  
**Compressed Archive Size:** `262,035` bytes  
**Archive SHA-256:** `723C38006C443F594F690C43703787CD369292916D31DDEB9B7B03882F9D9873`  

## Archive Extraction & Content Validation Results

Validated by extracting the final ZIP via `node qa-evidence/fixtures/build-zip.cjs` to an isolated temporary directory:
- **Byte-for-Byte Source Parity:** `47/47` extracted files matched their authoritative disk files (`mismatches: 0`).
- **Markdown Reports (`25` `.md` files):** Present including `RESUME_STATUS_AUDIT.md`, `LIRUNE_CODE_SIGNING_AUDIT.md`, `PDF_SIGNING_FEATURE_REPORT.md`, `WEBSITE_FEATURE_PARITY_AUDIT.md`, `WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md`, `FINAL_GITHUB_SECURITY_STATUS.md`, `FINAL_RELEASE_ARTIFACT_MANIFEST.md`, `FINAL_RELEASE_READINESS_REPORT.md`, `FINAL_WINDOWS_ANDROID_RELEASE_REPORT.md`, `RELEASE_COMPLIANCE_MANIFEST.md`, `CORRESPONDING_SOURCE_AND_RECIPROCAL_LICENSE_REPORT.md`, `THIRD_PARTY_NOTICES.md`.
- **SPDX 2.3 SBOM JSON Validation (`4` `.spdx.json` files):** Verified **`NOASSERTION=0`** (`lirune-windows-sbom.spdx.json`: `300` pkgs, `lirune-android-sbom.spdx.json`: `805` pkgs, `lirune-ios-sbom.spdx.json`: `910` pkgs, `lirune-sbom.spdx.json`: `1,216` pkgs).
- **License Texts (`18` files under `licenses/`):** Verified present including `MIT-pdf-lib.txt`.
- **Secrets & Credential Scan:** `secretHits: 0` (`0` `.pem`, `.key`, `.pfx`, `.p12`, `.jks`, `.keystore`, `.p8`, `.mobileprovision`).
