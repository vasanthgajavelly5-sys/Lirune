# Lirune Reader — UI Tooling & Plugin Inventory

**Inventory Date:** 2026-12-13  
**Host RAM Limit:** `8.3 GB` total (`~1.0–1.8 GB` free) — lightweight tools prioritized; no local Docker SonarQube server started.

---

| Tool / Plugin | Scope & Install Path | Status & Auth | Capabilities Tested / Used | Limitations / Blockers |
|---|---|---|---|---|
| **Chrome DevTools (`chrome-devtools-plugin` / Electron CDP)** | Antigravity plugin + Electron `--remote-debugging-port` | **Operational** | Real Electron & Astro inspection, DOM/CSS evaluation, focus/contrast checks, responsive screenshots | Does not replace native Electron window/IPC tests |
| **Figma (`figma` / `figma_figma` MCP)** | Antigravity MCP plugin | **Operational & Authenticated** (`whoami`: Vasanth Gajavelly, `vasanth.gajavelly5@gmail.com`, starter `View` seat) | Auth verified; `get_libraries` / design context ready | No Lirune Figma design file URL exists — reference design not fabricated |
| **Maestro (`2.11.0`)** | System CLI (`C:\maestro\maestro\bin\maestro.bat`) | **Installed & Verified** (`maestro --version` -> `2.11.0`) | Automated Android emulator UI tap/scroll/assert journeys on `emulator-5554` | None |
| **Android SDK (`adb`, `uiautomator`, `apksigner`) + `android-cli-plugin`** | Plugin installed + Android SDK system tools | **SDK Operational / `android.exe` absent** | AVD boot (`lirune_test_avd`), APK install, `uiautomator dump`, live screenshots, logcat verification | `android` standalone CLI binary not installed on `PATH`; native `adb` + `maestro` cover all device tests |
| **Qodo (`qodo` plugin)** | Installed Antigravity plugin | **Skills Loaded / `qodo` CLI absent** | `qodo-setup` inspected; independent code review patterns available | `qodo` CLI (`>=2.0.0`) & Qodo account login absent locally |
| **SonarQube (`sonarqube` plugin)** | Installed Antigravity plugin | **Installed / CLI Skipped** | Verified install; `sonar.exe` & Docker/Podman/Nerdctl absent | Skipped by user confirmation on `8.3 GB` RAM machine in favor of CodeQL + ESLint |
| **ESLint (`10.17.0` root / `9.39.5` mobile) + Perfectionist** | Project `devDependencies` | **Operational** | Desktop + Mobile lint rules and import ordering | Fixed ESM module config for `pdfjs-loader.js` |
| **Dependency Cruiser (`18.9.1`)** | Project `devDependency` | **Operational** | `264` modules analyzed; `0` circular dependencies | `2` shared-module imports from `js/` documented |
| **Knip (`6.55.0`) & Prettier (`3.10.2`)** | Project `devDependencies` | **Operational** | Dead-code audit & formatting checks | No blanket reformatting |
| **TypeDoc (`0.28.20`)** | Project `devDependency` | **Under Remediation (Phase 4.A)** | Diagnosed `minimatch@11.0.10` override vs `minimatch@^10.2.5` requirement | Resolved in Phase 4 without dropping root `minimatch` protection |
| **CodeQL & GitHub CLI (`gh`)** | GitHub CI + Authenticated local CLI | **Operational** | Live PR `#50` checks, alert APIs, review thread inspection | None |
