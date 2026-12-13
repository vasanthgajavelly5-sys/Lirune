# Lirune Dev — Brand & Design System Guide

> **Canonical identity specification** for **Lirune Dev** (independent software studio) and its flagship application **Lirune Reader** (Windows & Android).

---

## 1. Brand Hierarchy & Naming

| Concept | Approved Name | Role & Boundaries |
|---|---|---|
| Developer / Studio Umbrella | **Lirune Dev** | Website masthead, publisher metadata, About studio attribution, product showcase umbrella |
| Primary Product | **Lirune Reader** | Offline-first cross-platform document & ebook reader (Windows `v6.1.1+`, Android `v5.1.1+`; iOS frozen at `5.1.0`) |
| Canonical Website Domain | `https://lirune-reader.web.app` | Primary Firebase Hosting URL (`lirune-reader-1aa95`) — must never be altered |
| Source Code & Releases | `github.com/vasanthgajavelly5-sys/Lirune` | GPL-3.0-only application repository; GitHub Releases is the exclusive Android distribution channel |

**Packaging & Identifier Invariants (Do Not Rename):**
- Windows installer/executable/package identifiers (`Lirune`, existing NSIS identity) stay unchanged for in-place upgrades.
- Android `applicationId` and release signing keystore stay unchanged so existing installations upgrade cleanly.

---

## 2. Color Tokens & Contrast Standards

All surface pairings must meet **WCAG 2.2 AA** contrast (`>= 4.5:1` body text, `>= 3.0:1` large display/UI controls).

### Dark Theme (Website Primary / App Dark)
| Token | Hex | Role |
|---|---|---|
| `--bg` | `#0B0F14` | Primary canvas background |
| `--bg-secondary` | `#121820` | Elevated bands, header, footer |
| `--surface` | `#19212B` | Cards, panels, modals, archive drawers |
| `--text` | `#F1F5F9` | Primary headings & body text (`~16.9:1` on `--bg`) |
| `--text-muted` | `#A0B0C2` | Secondary copy, metadata (`~8.2:1` on `--bg`) |
| `--primary` | `#488FB8` | Calm literary slate-blue accent, focus rings |
| `--primary-ink` | `#0B0F14` | Dark foreground on solid `--primary` CTAs (`~5.8:1` contrast) |
| `--border` | `#2A3644` | Hairline 1px structural borders |

### Light Theme (Daylight Paper / App Light)
| Token | Hex | Role |
|---|---|---|
| `--bg` | `#F8FAFC` | Crisp daylight reading background |
| `--bg-secondary` | `#F1F5F9` | Sub-surfaces, header, footer |
| `--surface` | `#FFFFFF` | Cards, modals, popover controls |
| `--text` | `#0F172A` | Primary ink (`~17.1:1` on `--bg`) |
| `--text-muted` | `#475569` | Secondary metadata (`~7.1:1` on `--bg`) |
| `--primary` | `#2F6384` | Deep accessible slate-blue primary CTA (`~6.2:1` against `#FFFFFF`) |
| `--primary-ink` | `#FFFFFF` | Foreground on primary CTA |
| `--border` | `#CBD5E1` | 1px card/container stroke |

---

## 3. Typography & Layout Rhythm

- **Display / Editorial Serif**: `Playfair Display` (fallback Georgia / serif) — hero headlines and literary pull-quotes (`line-height: 1.15–1.2`).
- **UI & Body Sans**: `Inter` (system UI stack fallback on native platforms) — navigation, controls, cards, body prose (`16px` base, `1.5–1.6` line-height).
- **Spacing Scale**: `4, 8, 12, 16, 24, 32, 48, 64, 96 px` (`8px` structural grid).
- **Radii**: `8px` buttons/inputs, `12px–14px` cards/drawers, `16px` hero/media containers, `999px` status badges.
- **Responsive Mobile Constraints (`<= 768px`)**:
  - Strict zero horizontal overflow from `320px` upwards (`documentElement.scrollWidth <= innerWidth`).
  - Navigation drawers MUST sit outside `backdrop-filter` / `transform` ancestor stacking contexts so `position: fixed; inset: 0` fills `100dvh` cleanly.
  - Touch targets minimum `44×44px` web / `48×48dp` Android.

---

## 4. Brand Voice & First-Time Clarity

1. **Calm, Direct, Honest**: Describe exactly what Lirune Reader does today without hype ("100% offline", "no accounts", "reads local files and virtual archive folders directly").
2. **Accurate Platform Claims**: Highlight Windows and Android only; clearly note iOS is paused at `5.1.0`; never misclassify partial/extraction formats as full rich-layout readers.
3. **Clear Hierarchy on Landing**: Visitors immediately understand what **Lirune Dev** is, what **Lirune Reader** opens/does, and can download the verified Windows or Android release in one click.
