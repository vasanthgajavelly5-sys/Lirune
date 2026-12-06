# Lirune Original IP Ownership & Branding Review

**Date:** 2026-12-06  
**Repository:** `https://github.com/vasanthgajavelly5-sys/Lirune`  
**Owner / Primary Author:** Vasanth Gajavelly (`360` commits by `Vasanth Gajavelly`, `1` commit by `vasanthgajavelly5-sys`, `19` commits by `dependabot[bot]`)  
**Scope:** Engineering ownership, copyright headers, license consistency, and preliminary brand/trademark review (not formal legal clearance).

---

## 1. Original Project License & Attribution Surface

- **Root License:** `LICENSE` contains the verbatim GNU General Public License v3.0 (674 lines).
- **Declared License:** `"license": "GPL-3.0-only"` in `package.json`. Note `mobile/package.json` sets `"private": true` without an explicit `"license"` field (inherits root repository `LICENSE` GPL-3.0-only unless separated).
- **Copyright Notice:** `COPYRIGHT.md` (`Copyright © 2026 Vasanth Gajavelly.`), `package.json` `build.copyright` (`Copyright © 2026 Vasanth Gajavelly`), `About` modal (`Created by Vasanth Gajavelly · Licensed under GNU GPL v3.0`).
- **Contributor Policy:** `CONTRIBUTING.md` exists and invites open-source contributions under GPL-3.0, while `README.md` attributes copyright to `"Lirune Reader contributors"` — minor wording difference noted previously; recommended adding an explicit contributor licensing note (inbound=outbound under GPL-3.0-only) in `CONTRIBUTING.md`.

---

## 2. Original Lirune Intellectual Property Inventory

- **Windows Electron Architecture:** `main.js`, `preload.js`, `Launch-Lirune.bat`, `scripts/{lint,check-types,check-modernization,validate-release,validate-format-catalogue,build-win,build-store}.js`.
- **UI & Design System:** Custom CSS design system (`css/{tokens,base,components,design-system,library,panels,reader}.css`), `index.html`, settings controllers (`js/settingsUI.js`, `js/appPrefs.js`, `js/themes.js`, `js/greeting.js`), library state (`js/library.js`, `js/db.js`).
- **Format Registry & Reader Controllers:** Desktop adapters (`js/formats.js`, `js/reader/*.js`), Mobile services (`mobile/services/**/*.ts`), native Android Kotlin modules (`LiruneStorage*`, `LiruneScreen*` in `mobile/plugins/native/`).
- **Brand Assets:** Custom Lirune Reader book-emblem app icon (`assets/icon.{ico,png}`, `mobile/assets/*icon*.png`, splash assets).

---

## 3. Branding & Trademark Preliminary Review (`TRADEMARK.md`)

| Brand Element | Observed Usage | Notes | Legal Status |
|---|---|---|---|
| **Product Names ("Lirune", "Lirune Reader")** | `package.json` `productName`, `mobile/app.json` `name`, `index.html`, `TRADEMARK.md` | Clear policy separating GPL-3.0 source rights from Lirune trademark/brand identity (`TRADEMARK.md`) | **UNVERIFIED (Preliminary only — no trademark registry clearance performed)** |
| **Package / Store Identifiers** | `com.lirune.reader` (Android & iOS), `com.novera.reader` (Windows Electron `appId`), `Lirune.LiruneReader` (Windows APPX identity) | `com.novera.reader` & `NoveraDB` are retained legacy project identifiers for upgrade/data continuity (confirmed project-owned) | **VERIFIED PROJECT-OWNED** |
| **Sponsorship / Support Link** | `https://buymeacoffee.com/vasanthgajavelly` (`index.html`, `mobile/app/(tabs)/about.tsx`) | Optional external browser link only | **VERIFIED** |

> **Recommendation:** No third-party trademarks are misused, and `Folio`/`Vellune` appear nowhere in the tree. However, an absence of repository conflicts is **not** trademark clearance; conduct formal trademark screening for "Lirune" in target jurisdictions prior to broad commercial/app-store marketing.
