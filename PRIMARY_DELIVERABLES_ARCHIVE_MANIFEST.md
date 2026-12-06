# Lirune Reader — Primary Deliverables Archive Manifest (Phase 16)

**Archive Path:** [`Lirune-Reader-Primary-Deliverables.zip`](./Lirune-Reader-Primary-Deliverables.zip)  
**Total Entries:** `44` files (`0` duplicate entries)  
**Compressed Archive Size:** `260,542` bytes  
**Archive SHA-256:** `200632DF718EA384A7B2F458326E9D4F87D79AC759C01ACFCC9B61A9870B682A`  
*(Supersedes historical Phase 15 archive `5D7C1604AD69C844D0CF5D6D7C039B2676F3F2579784985C6572915646759991`.)*

---

## 1. Archive Extraction & Content Validation Results

Validated by extracting the final ZIP to isolated directory `scratch/zip-validate/` and running `node scratch/verify_zip_extract.js`:
- **Byte-for-Byte Source Parity:** `44/44` extracted files matched their authoritative disk files (`mismatches: 0`).
- **Markdown Files Checked (`23` `.md` files):** Opened and verified non-empty with corrected Phase 16 `6.1.1` / `5.1.1` / `5.1.0 (paused)` metadata.
- **SPDX 2.3 SBOM JSON Validation (`4` `.spdx.json` files):** Parsed and verified **`NOASSERTION=0`** (`lirune-windows-sbom.spdx.json` `310` pkgs, `lirune-android-sbom.spdx.json` `801` pkgs, `lirune-ios-sbom.spdx.json` `906` pkgs, `lirune-sbom.spdx.json` `1,222` pkgs).
- **License Texts (`17` files under `licenses/`):** Verified present.
- **Release Checksum Manifests (`2` files under `checksums/`):** Exact copies of published `v6.1.1` and `android-v5.1.1` `SHA256SUMS.txt`.
- **Secrets & Credential Scan:** `secretHits: 0` (`0` private keys, tokens, `.pfx`, `.p12`, `.keystore`, `.jks`, `.mobileprovision`, or service-account JSONs).

---

## 2. Exact Entry Inventory (`44` Files)

| Entry Path | Size (Bytes) | Category |
|---|---:|---|
| `ASSET_COPYRIGHT_AND_LICENSE_AUDIT.md` | `3,393` | Asset Licensing Audit |
| `CONFIDENTIALITY_AND_CODE_PROVENANCE_REVIEW.md` | `2,189` | Confidentiality Review |
| `CORRESPONDING_SOURCE_AND_RECIPROCAL_LICENSE_REPORT.md` | `9,231` | GPL-3.0 / LGPL-3.0 / Reciprocal Report |
| `DEPENDENCY_POLICY.md` | `3,421` | Dependency Policy & `#72` Rationale |
| `FINAL_FORMAT_VALIDATION_MATRIX.md` | `9,354` | Format Validation Matrix (`50+` formats) |
| `FINAL_GITHUB_SECURITY_STATUS.md` | `4,981` | GitHub Security & Alert Status |
| `FINAL_RELEASE_ARTIFACT_MANIFEST.md` | `5,228` | Published Artifact Hashes & URLs |
| `FINAL_RELEASE_READINESS_REPORT.md` | `3,151` | Release Readiness Summary |
| `FINAL_WINDOWS_ANDROID_RELEASE_REPORT.md` | `10,877` | Final Windows & Android Release Report |
| `IP_CODE_PROVENANCE_AUDIT.md` | `6,018` | IP Ownership & Provenance Audit |
| `LIRUNE_IP_OWNERSHIP_AND_BRANDING_REVIEW.md` | `2,419` | Branding & IP Review |
| `NEXT_RELEASE_VERSION_MAP.md` | `3,370` | Version Consistency Map |
| `PRIVACY.md` | `2,728` | Offline Privacy Notice |
| `PRIVACY_AND_DATA_HANDLING_AUDIT.md` | `2,599` | Privacy Audit |
| `PST_SUPPORT_AND_LICENSE_RESOLUTION.md` | `6,396` | `pst-parser` Blocker Resolution |
| `RELEASE_COMPLIANCE_MANIFEST.md` | `4,293` | Release Compliance Manifest |
| `THIRD_PARTY_LICENSE_AUDIT.md` | `4,031` | Third-Party License Audit |
| `THIRD_PARTY_NOTICES.md` | `5,922` | Consolidated Third-Party Notices |
| `THIRD_PARTY_SERVICE_TERMS_REVIEW.md` | `2,503` | Third-Party Service Terms Review |
| `TRADEMARK.md` | `2,115` | Trademark Notice |
| `WEBSITE_AUTOMATED_DEPLOYMENT_STATUS.md` | `4,958` | Website CI/CD & Firebase Blocker Status |
| `checksums/android-v5.1.1-SHA256SUMS.txt` | `485` | Published Android `android-v5.1.1` Checksums |
| `checksums/v6.1.1-SHA256SUMS.txt` | `400` | Published Windows `v6.1.1` Checksums |
| `licenses/Apache-2.0-cfb.txt` | `11,556` | Upstream License Text |
| `licenses/Apache-2.0-localforage.txt` | `11,538` | Upstream License Text |
| `licenses/Apache-2.0-pdfjs-dist.txt` | `10,351` | Upstream License Text |
| `licenses/BSD-2-Clause-epubjs.txt` | `1,543` | Upstream License Text |
| `licenses/BSD-3-Clause-pdfjs-cmaps.txt` | `2,116` | Upstream License Text |
| `licenses/LGPL-3.0-libheif-full.txt` | `45,237` | Upstream License Text |
| `licenses/LGPL-3.0-libheif-js.txt` | `7,817` | Upstream License Text |
| `licenses/MIT-electron.txt` | `1,117` | Upstream License Text |
| `licenses/MIT-libarchive-wasm.txt` | `1,081` | Upstream License Text |
| `licenses/MIT-or-GPL-3.0-jszip.md` | `34,404` | Upstream License Text |
| `licenses/MIT-pure-uuid.txt` | `1,118` | Upstream License Text |
| `licenses/MIT-utif.txt` | `1,086` | Upstream License Text |
| `licenses/MIT-xlsb-parser.txt` | `1,102` | Upstream License Text |
| `licenses/MIT-xmldom.txt` | `1,306` | Upstream License Text |
| `licenses/THIRD_PARTY_NOTICES.md` | `3,081` | Packaged License Summary |
| `licenses/pdfjs-FOXIT-LICENSE.txt` | `1,580` | Upstream Notice Text |
| `licenses/pdfjs-LIBERATION-LICENSE.txt` | `4,516` | Upstream Notice Text |
| `release/compliance/lirune-android-sbom.spdx.json` | `685,357` | Android SPDX 2.3 SBOM (`801` pkgs) |
| `release/compliance/lirune-ios-sbom.spdx.json` | `766,933` | iOS SPDX 2.3 SBOM (`906` pkgs, paused) |
| `release/compliance/lirune-sbom.spdx.json` | `1,038,213` | Combined SPDX 2.3 SBOM (`1,222` pkgs) |
| `release/compliance/lirune-windows-sbom.spdx.json` | `256,218` | Windows SPDX 2.3 SBOM (`310` pkgs) |

*Note:* This manifest (`PRIMARY_DELIVERABLES_ARCHIVE_MANIFEST.md`) sits alongside `Lirune-Reader-Primary-Deliverables.zip` at the repository root and records the final archive's exact post-build SHA-256 digest. It is intentionally **not** published as an application installer.
