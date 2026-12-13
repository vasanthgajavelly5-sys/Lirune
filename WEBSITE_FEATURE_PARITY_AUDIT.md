# Website Feature Parity Audit (`lirune-reader.web.app`)

Audit Date: 2026-12-12  
Website Commit: `fa2225a` (`vasanthgajavelly5-sys/Lirune-Website`)  
Live Verification: PASS (`scripts/verify-live.mjs` — all 19 routes/assets HTTP 200, expected 404 HTTP 404)

## Feature Parity Matrix

| App Feature / Surface | Desktop (`6.1.1`) | Android (`5.1.1`) | iOS (`5.1.0`) | Website Documentation | Status |
|---|---|---|---|---|---|
| 50+ Format Support (EPUB, PDF, CBZ/CBR, Office, JSON, etc.) | Yes | Yes | Paused | `/formats`, `/features` | MATCH |
| Direct Open vs Permanent Import | Yes (`Open Directly`) | Yes (`Folders`, `Open without importing`) | Paused | `/features`, `/getting-started`, `/faq` | MATCH |
| Two-Option Import Queue Cancel + `Successfully Imported` Filter | Yes | Yes | Paused | `/features`, `/getting-started`, `/faq` | MATCH |
| Offline Visual PDF Signing (`pdf-lib`, non-PKI separate copy) | Yes | Yes | Paused | `/features`, `/faq`, `/legal/privacy` | MATCH |
| Interactive JSON Page Cards + `postMessage` Sanitized Bridge | Yes | Yes | Paused | `/features` | MATCH |
| Streamlined About Screen + External Website & Privacy Links | Yes | Yes | Paused | `/legal`, `/legal/privacy`, `/privacy` | MATCH |
| Legal Hub, Full `THIRD_PARTY_NOTICES.md`, License Texts, SPDX SBOMs | Bundled in ASAR | Bundled in `assets/legal/` | Paused | `/legal`, `/legal/third-party-notices`, `/legal/licenses`, `/licenses` | MATCH |
| Zero Telemetry & Android `INTERNET`-free Manifest | Yes | Yes | Paused | `/privacy`, `/legal/privacy`, `/faq` | MATCH |

## Recurring Parity Gate

1. `.github/workflows/release-gate.yml` checks `WEBSITE_FEATURE_PARITY_AUDIT.md` in Stage 1-3 (`Website Feature Parity Audit Check`).
2. `Lirune-Website` runs `npm run build && npm test` (9 release-sync tests + 358 route/SEO/legal-asset link checks) and `scripts/verify-live.mjs`.
3. Every future user-facing Desktop or Android feature change requires updating `src/data/features.json`, `src/pages/features.astro`, `src/data/faq.json`, `/legal*`, and this matrix prior to release.

