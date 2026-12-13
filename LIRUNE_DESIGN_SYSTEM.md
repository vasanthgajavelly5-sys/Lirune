# Lirune Reader — Design System Reference

The complete canonical design system specification lives in [`docs/design/LIRUNE_DESIGN_SYSTEM.md`](docs/design/LIRUNE_DESIGN_SYSTEM.md).

Summary of authoritative implementation files:
- **Desktop Tokens & Cascade (`css/`):** `css/tokens.css` (loaded first), `css/base.css`, `css/components.css`, `css/library.css`, `css/reader.css`, `css/panels.css`, `css/design-system.css` (authoritative chrome finish).
- **Mobile Tokens & Dynamic Contrast (`mobile/theme/`):** `Colors.ts` (app light/dark + 11 dedicated reader themes), `Tokens.ts` (4px spacing, border radii, typography scale, shadows, breakpoints), `ThemeContext.tsx` (system theme + custom accent luminance + high-contrast overrides).
- **Approved UI Invariants:** Minimal `Opening book...` spinner-only reader loader, hidden search bar on empty Welcome screen, two-mode Import Queue cancellation (`Stop & load only imported` / `Cancel entirely`) + `Successfully Imported` filter, single-branding About page linked to `https://lirune-reader.web.app`, non-PKI local `pdf-lib` PDF signing preserving original files, and tablet navigation rail hysteresis (`640dp` / `680dp`).
