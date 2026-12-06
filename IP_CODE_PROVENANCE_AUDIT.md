# IP & Code Provenance Audit — Lirune Reader

**Date:** 2026-12-06  
**Branch audited:** `feature/ios-support` (comparing against `main` baseline `8ddd57c`)  
**Platforms covered:** Windows Desktop (`lirune@6.1.0`), Android (`mobile@5.1.0`, `com.lirune.reader`), iOS (`mobile@5.1.0`, `com.lirune.reader` via Expo CNG)  
**Nature of document:** Technical engineering provenance review — **not a legal opinion, title audit, or formal legal clearance**. Git authorship records indicate who committed code to this repository; they do not by themselves establish exclusive copyright title or absence of unrecorded third-party contributions.

---

## 1. Method & Evidence Sources

- Git commit history (`git shortlog -sn --all`): predominantly `Vasanth Gajavelly` (`vasanthgajavelly5-sys`) plus Dependabot maintenance commits.
- Source inspection across `main.js`, `preload.js`, `index.html`, `js/`, `css/`, `scripts/`, `mobile/app/`, `mobile/components/`, `mobile/services/`, `mobile/plugins/`, `mobile/android/`, `.github/workflows/`.
- Lockfiles, ASAR, signed APK, iOS `.app`, and `release/compliance/ios-Podfile.lock`.
- Contributor policy (`CONTRIBUTING.md`: clarifies `inbound=outbound` contribution licensing under `GPL-3.0-only`, without a separate CLA).

---

## 2. Component Provenance Register

Classification levels: `Creator-declared original` | `Source and license documented` | `Public-domain source documented` | `Third-party licensed` | `Excluded from release` | `Unverified origin`.

| Component / Area | Path(s) | Origin / Author | License / Terms | Distribution Scope | Provenance Classification |
|---|---|---|---|---|---|
| **Desktop Main, Preload & Shell** | `main.js`, `preload.js`, `Launch-Lirune.bat`, `index.html`, `css/`, `js/` | Authored in repository commits (Vasanth Gajavelly); retains `NoveraDB` / `com.novera.reader` compatibility IDs from Lirune's prior name | GPL-3.0-only | Windows ASAR / unpacked EXE | **Creator-declared original** |
| **Mobile App & Services (TS/TSX)** | `mobile/app/**`, `mobile/components/**`, `mobile/services/**`, `mobile/state/**`, `mobile/theme/**` | Authored in repository commits (including AI-assisted maintenance commits verified free of third-party copyright blocks) | GPL-3.0-only | Android APK & iOS `.app` bundle | **Creator-declared original** |
| **Android Native Kotlin & Expo Plugins** | `mobile/plugins/native/**/*.kt`, `mobile/plugins/*.js` | Authored in repository commits (`withLiruneStorage`, `withLiruneScreen`, `withCutoutMode`, `withAndroidConfigChanges`, `withReleaseSigning`, `withLegalNotices`) | GPL-3.0-only | Compiled into Android `classes*.dex` / iOS config | **Creator-declared original** |
| **iOS Build & XCUITest Configuration** | `mobile/app.json`, `mobile/plugins/`, `scripts/ios-*.sh`, `.github/workflows/ios-build.yml` | Authored in repo; CocoaPods resolved on `macos-26` (`release/compliance/ios-Podfile.lock`) | GPL-3.0-only / Pod licenses | `LiruneReader.app` | **Creator-declared original** |
| **Vendored PDF.js Engine (Mobile)** | `mobile/services/pdf/pdfjsAssets.ts` (`mobile/scripts/gen-pdfjs.js`) | Upstream `pdfjs-dist@4.10.38` verbatim build output + Apache-2.0 header | Apache-2.0 | Mobile JS bundle | **Source and license documented** |
| **Bundled Desktop Runtime npm Libraries** | `node_modules/{epubjs,jszip,libarchive-wasm,libheif-js,msg-parser,compound-binary-file-js,pure-uuid,utif,xlsb-parser,cfb,@xmldom/xmldom,localforage}` | Upstream npm packages (`package-lock.json`) | MIT / BSD-2-Clause / Apache-2.0 / ISC / LGPL-3.0 | Windows ASAR | **Source and license documented** |
| **Bundled Android Native `.so` & AARs** | `app-release.apk` (`lib/{arm64-v8a,x86_64}/*.so`, `classes*.dex`) | React Native `0.88.1`, Hermes, Reanimated, Worklets, Screens, Gesture Handler, Expo, AndroidX, OkHttp | MIT / Apache-2.0 | Signed `app-release.apk` | **Source and license documented** |
| **Bundled iOS Native CocoaPods** | `release/compliance/ios-Podfile.lock` (185 entries; `boost`, `DoubleConversion`, `fast_float`, `fmt`, `glog`, `RCT-Folly`, `SocketRocket`, `Yoga`, `hermes-engine`, `Expo*`, `React*`) | Upstream CocoaPods CDN resolved cleanly during CI | BSL-1.0 / BSD-3-Clause / Apache-2.0 / MIT | `LiruneReader.app` | **Source and license documented** |
| **Webster's 1913 Dictionary JSON** | `assets/dictionary.json`, `mobile/assets/dictionary.json` (`4,652,194` B) | Pre-1929 U.S. public-domain Webster's 1913 Unabridged Dictionary text formatted into lookup JSON | Public Domain text | Windows ASAR & Mobile APK/IPA | **Public-domain source documented** |
| **Test Suites & Synthetic Generators** | `test/**`, `mobile/tests/**`, `scripts/**` | Repo test suites & in-memory generators (`Master_EPUB_Library_All/` absent & gitignored) | GPL-3.0-only | Excluded from production builds | **Creator-declared original (Excluded from binaries)** |
| **`pst-parser` (`0.0.7`)** | Formerly `package.json` & `mobile/package.json` | `github.com/IJMacD/pst-parser` (`NOASSERTION` license + 4 bundled sample `.json` files) | Unverified / No License | Removed from dependencies & lockfiles | **Excluded from release** |

---

## 3. Scope Limitations Honest Disclosure

1. **Creator Declaration vs Independent Legal Title:** Original code classifications rely on Git commit history, `COPYRIGHT.md`, `CONTRIBUTING.md`, and code inspection. No external legal IP counsel clearance, copyright registration, or commercial code-similarity scan across prose files (`README.md`, onboarding copy) was conducted.
2. **AI-Assisted Edits:** Maintenance commits co-authored with AI coding assistants were audited for external code pasting or proprietary headers (`0` findings); human creator and project maintainer remain responsible for contribution licensing under `GPL-3.0-only`.
3. **Resolving Earlier Unlicensed Dependency:** `pst-parser@0.0.7` has been completely uninstalled (`Phase 2`), leaving `0` `NOASSERTION` dependencies in Windows, Android, iOS, and Combined SPDX 2.3 SBOMs.
