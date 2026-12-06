# Lirune Ownership, Contribution Policy & Branding Review

**Date:** 2026-12-06  
**Repository:** `https://github.com/vasanthgajavelly5-sys/Lirune`  
**Nature of Review:** Engineering repository governance review — **not formal legal or registered trademark clearance**.

---

## 1. Authorship, Copyright & Contribution Model

- **Repository License:** [`LICENSE`](file:///c:/lirune/LICENSE) (`GNU General Public License v3.0`, `GPL-3.0-only`). `package.json` declares `"license": "GPL-3.0-only"`.
- **Ownership Basis:** [`COPYRIGHT.md`](file:///c:/lirune/COPYRIGHT.md) declares `Copyright © 2026 Vasanth Gajavelly`, matching `package.json` `build.copyright` and the About screens (`Created by Vasanth Gajavelly · Licensed under GNU GPL v3.0`). Commit history shows primary authorship by Vasanth Gajavelly (`vasanthgajavelly5-sys`) with automated `dependabot[bot]` dependency updates. Because Git commit metadata is not formal proof of exclusive title, ownership is accurately classified as **Creator-declared original**.
- **Contributions (`CONTRIBUTING.md`):** Updated [`CONTRIBUTING.md`](file:///c:/lirune/CONTRIBUTING.md) explicitly documents `inbound=outbound` contribution terms under `GPL-3.0-only` (contributors retain their copyright per `COPYRIGHT.md` while licensing contributions under `GPL-3.0-only`) and prohibits unpermitted third-party assets or unlicensed dependencies.

---

## 2. Branding & Trademark Review (`TRADEMARK.md`)

| Brand Asset / Identifier | Observed Usage | Status & Legal Caveat |
|---|---|---|
| **"Lirune" / "Lirune Reader"** | Product titles, icons, `TRADEMARK.md`, website/package metadata | [`TRADEMARK.md`](file:///c:/lirune/TRADEMARK.md) clearly separates `GPL-3.0-only` code rights from project brand identity. Repository shows zero conflict with `Folio`/`Vellune`, **however, no formal legal trademark search or registration screening has been performed** (`Formal Legal Screening Required` before broad commercial/store marketing). |
| **Bundle / App IDs** | `com.lirune.reader` (Android & iOS), `com.novera.reader` (Windows Electron `appId`), `Lirune.LiruneReader` (APPX) | Legacy `com.novera.reader` and `NoveraDB` are retained creator-owned identifiers for upgrade/data continuity. |
| **Sponsorship Link** | `https://buymeacoffee.com/vasanthgajavelly` | External link triggered only by explicit user confirmation (`index.html`, `about.tsx`). |
