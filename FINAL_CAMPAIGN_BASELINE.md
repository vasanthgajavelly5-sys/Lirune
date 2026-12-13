# Lirune Reader — Final Campaign Baseline

**Baseline Timestamp:** 2026-12-13T17:13+05:30  
**Ponytail Configuration:** Active (`ultra`), `C:\Users\vasanth\AppData\Roaming\ponytail\config.json` + `.agents/rules/ponytail.md` + `AGENTS.md` + `DEPENDENCY_POLICY.md`  
**Workspace:** `C:\lirune` (`vasanthgajavelly5-sys/Lirune`)  
**Frozen Platform:** iOS (`5.1.0`) — frozen until explicitly resumed (`NOT TESTED (FROZEN)`).

---

## 1. Git & Pull Request Starting State
- **Current Branch:** `feat/resume-pdf-signing-legal-parity`
- **Current HEAD:** `99700dff1a251b825d106ab76acb0362e3a21fdb`
- **Working Tree Modification Preserved:** `M Launch-Lirune.bat` (unstaged user fix preserved untouched; `Lirune-Reader-Primary-Deliverables.zip` present `359,678` B, SHA-256 `E42A38D4FE32D942770FBE8870B58FA7863222E1178F9858EF4959135DF08712`, `69` entries)
- **PR `#50` -> `main`:** `OPEN`, `mergeStateStatus: CLEAN`, all `11` required non-iOS CI jobs passing on `99700df`, `4` historical Advanced Security review comments resolved in code.
- **GitHub Security Alerts:** Dependabot `0`, CodeQL `0`, Secret Scanning `0`.

## 2. Published Releases & Binary Manifest Verification
- **Windows Published (`v6.1.1`):** `Lirune.Reader-6.1.1-Setup.exe` (`127,716,530` B, SHA-256 `533268B0642A4E44B75648619E2E6A77D4B9FF64D6D9E9187A471998691115EBE`).
- **Windows Currently Installed on PC:**
  - Store APPX (`Get-AppxPackage *Lirune*`): None installed.
  - NSIS EXE: `C:\Users\vasanth\AppData\Local\Programs\Lirune Reader\Lirune Reader.exe` (`250,417,152` B, `FileVersion: 6.1.1.0`, SHA-256 `E8A83A94AE11EE629B72276DC926A59225F44D55849CDBCC2CFD93DBEFDB64CE`, `NotSigned`).
  - User Data Directory: `C:\Users\vasanth\AppData\Roaming\Lirune Reader` (must be backed up intact prior to uninstalling old `6.1.1` build).
- **Android Published (`android-v5.1.1`):**
  - Actual published `app-release.apk` (`69,691,948` B, SHA-256 `55BBF877BF1DA1D882FD08DC3AE985C9360613B51E1102C5238EB13E93922484`) confirmed via `aapt dump badging` & `apksigner verify --print-certs`:
    - `package: name='com.lirune.reader' versionCode='16' versionName='5.1.1'`
    - `V2 Signer SHA-256: ef68ec8a2182a7870debc0eceb28311a758d449219b84e7a9833379cdee516d1`
  - **Version Decision:** Increment Android next release candidate to **`versionName 5.1.2` / `versionCode 17`** (local keystore `C:\Users\vasanth\.android\keystores\lirune-release.jks` verified intact, `3,812` B).
- **Website (`C:\Users\vasanth\Lirune-Website`):** Branch `master` @ `fa2225a`, `4` uncommitted `src/pages/legal/*.astro` modifications preserved.
