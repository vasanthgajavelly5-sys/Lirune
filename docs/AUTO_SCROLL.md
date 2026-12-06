# Lirune Reader — Auto-Scroll Guide & Compatibility Matrix

Auto-Scroll provides continuous, elapsed-time-based vertical scrolling for comfortable hands-free reading across Windows and Android, strictly offline and without cloud dependencies or telemetry.

## How to Activate & Control

### Windows Desktop
- **Toolbar Button:** Click the **Auto-Scroll** button (`auto-scroll-btn`) in the reader top actions bar.
- **Keyboard Shortcuts:**
  - `G`: Toggle Auto-Scroll / show or hide the Auto-Scroll controller bar.
  - `[` / `]`: Decrease / increase scroll speed while the bar or session is active.
  - Any manual scroll key (`↑`, `↓`, `PgUp`, `PgDn`, `Space`, `Home`, `End`, `J`, `K`), mouse wheel scroll, touch drag, link click, text selection, or opening Search / TOC / Annotations / Settings / Read Aloud pauses Auto-Scroll while preserving your exact reading position.
- **Control Bar:** Bottom-center floating panel matching the active reader theme containing status (`Scrolling`, `Step mode`, `Paused`, `Ready`), **Play/Pause**, **Stop**, **Speed slider**, **Current speed readout (`px/s`)**, **Slower (`-`) / Faster (`+`)**, and **Dismiss (`✕`)**. Dismissing hides the bar without stopping an active session.

### Android Mobile
- **Toolbar Button:** Tap the **Auto-Scroll** button (`chevrons-down` icon) in the bottom reader bar inside `ReaderControls`.
- **Control Panel:** Responsive floating bar (`AutoScrollBar`) positioned above the bottom controls/safe area (or near the bottom edge when reader chrome is hidden) with status badge, `44×44+` touch targets, **Play/Pause**, **Stop**, touch + accessible **Speed Slider**, **Slower / Faster**, and **Dismiss**.
- **Interaction & Lifecycle:** Swiping manually, selecting text, tapping links, activating Read Aloud (TTS), opening sheets/dialogs, pressing Android Back while the bar is visible, or moving Lirune to the background automatically pauses or dismisses safely without losing your place.

## Speed Behaviour & Accessibility

- **Scale:** `10 px/s` (minimum) to `300 px/s` (maximum), defaulting to `55 px/s`, adjustable in `5–10 px/s` increments without restarting an active loop.
- **Refresh-Rate Independence:** Uses `performance.now()` elapsed delta timing capped at `100 ms` per frame plus a subpixel carry accumulator so speed remains consistent at 60 Hz, 90 Hz, 120 Hz, and higher refresh rates without frame stalls or jumps.
- **End-of-Document Stop:** Automatically stops at the bottom of the document without wrapping back to the beginning.
- **Reduced Motion Support:** Respects `AppPrefs.reduceMotion` / OS `prefers-reduced-motion` (Windows) and `AccessibilitySettings.reduceMotion` / Android `AccessibilityInfo.isReduceMotionEnabled()` (Android), switching from continuous frame animation to gentle timed discrete viewport steps (`Step mode`).

## Settings & Persistence

- **`autoScrollSpeed`** (`10–300`, default `55`): Stored in `readerSettings` on Windows (`NoveraDB`) and Android (`SQLiteBookRepository` `readerSettings` + backup allowlist).
- **`autoScrollRememberSpeed`** (`boolean`, default `true`): When enabled, live speed adjustments persist across reading sessions; when disabled, sessions start from the configured default speed. Active `running` / `paused` playback state is never auto-started on app restart.

## Format Compatibility Matrix

| Format Family | Windows Engine | Android Engine | Scrolling Container | Auto-Scroll Support (Win / And) | Notes / Limitations |
|---|---|---|---|---|---|
| **EPUB / KEPUB** | `EpubReaderAdapter` (`EpubLoader`) | `EpubReaderView` | `epub.js` scroll box / WebView `window` | **Scrol. Only / Scrol. Only** | Enabled when Layout = **Scrolled**; honestly disabled in **Paginated** mode. |
| **TXT** | `TextAdapter` (`DocumentAdapter`) | `TxtReaderView` | `.doc-viewport` / RN `ScrollView` | **Scrol. Only / Yes** | Android TXT automatically advances across chunks until real EOF. |
| **HTML / HTM** | `HtmlAdapter` (`DocumentAdapter`) | `HtmlReaderView` | `.doc-viewport` / WebView `window` | **Scrol. Only / Yes** | Continuous vertical reading; paginated layout disables on Windows. |
| **Markdown (`md`)** | `MarkdownAdapter` | `MdReaderView` | `.doc-viewport` / WebView `window` | **Scrol. Only / Yes** | Uses elapsed-time RAF loop inside scroll box. |
| **FB2 / FBZ** | `Fb2Adapter` | `Fb2ReaderView` | `.doc-viewport` / WebView `window` | **Scrol. Only / Yes** | Pauses on selection or swipe. |
| **DOCX / ODT / RTF** | `DocxAdapter`, `OdtAdapter`, `RtfAdapter` | `DocxReaderView`, `OdtReaderView`, `RtfReaderView` | `.doc-viewport` / WebView `window` | **Scrol. Only / Yes** | Default flow on Windows text adapters is Scrolled. |
| **MOBI / AZW / AZW3** | `MobiAdapter` | `MobiReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Reflowable continuous WebView scrolling. |
| **Legacy Office (`doc`, `ppt`, `pps`, `wps`)** | `DocAdapter`, `LegacyOfficeAdapter` | `DocReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Continuous document surface. |
| **CHM** | `ChmAdapter` | `ChmReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Continuous HTML view. |
| **PDF** | `PdfAdapter` | `PdfReaderView` | `.pdf-viewport` / Single Canvas | **Scrol. Only / Disabled** | Windows scrolls continuously in Scrolled flow; Android PDF is discrete page-by-page so Auto-Scroll is disabled. |
| **DjVu** | `DjvuAdapter` | `DjvuReaderView` | `.doc-viewport` / Single Page | **Yes / Disabled** | Windows renders scrolled document sections; Android DjVu is page-by-page so Auto-Scroll is disabled. |
| **Comics (`cbz`, `cbr`)** | `CbzAdapter` / `CbrAdapter` | `CbzReaderView` / `CbrReaderView` | `.cbz-viewport` (Webtoon) / Single Page | **Webtoon Only / Disabled** | Windows enables Auto-Scroll in **Webtoon strip** mode; discrete comic page modes disable it. |
| **TAR/7z Archives (`cbt`, `cb7`)** | `ArchiveComicAdapter` | `CbrReaderView` | `.doc-viewport` / Single Page | **Yes / Disabled** | Continuous on Windows; single-page on Android. |
| **Spreadsheets (`csv`, `tsv`, `xlsx`, `xls`, `ods`, etc.)** | `SpreadsheetAdapter`, `LegacySpreadsheetAdapter`, `ExpansionAdapters` | `SpreadsheetReaderView`, `StructuredTextReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Scrolls active sheet vertically. |
| **Presentations (`pptx`, `odp`, etc.)** | `PresentationAdapter` | `PresentationReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Scrolls slide stack vertically. |
| **iWork (`pages`, `numbers`, `key`)** | `IWorkAdapter` | `IWorkReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Scrolls preview/content stream vertically. |
| **XPS / OXPS** | `XpsAdapter` | `XpsReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Scrolls page stream vertically. |
| **Email & PIM (`eml`, `msg`, `mbox`, `mht`, `vcf`, `ics`)** | `MsgAdapter`, `ExpansionAdapters` | `EmailReaderView`, `VCardCalendarReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Scrolls messages/entries vertically (`pst`/`ost` explicitly unsupported). |
| **Structured Text (`json`, `xml`, `yaml`, `log`)** | `ExpansionAdapters` | `StructuredTextReaderView` | `.doc-viewport` / WebView `window` | **Yes / Yes** | Works with both formatted tree and minified views. |
| **Images (`jpg`, `png`, `webp`, `svg`, `heic`, etc.)** | `ImageAdapter` | `ImageReaderView` | Single image container | **Disabled / Disabled** | Fixed single image has no continuous vertical document scroll. |

## Verification Coverage

- **Windows Unit & Integration Tests (`test/unit/auto-scroll.test.js`):** Speed bounds/clamping, 60Hz vs 120Hz elapsed-time equivalence, `100 ms` dt spike clamp, reduced-motion step cadence, `ReaderSettings` validation, single-RAF enforcement, pause/resume position preservation, manual/overlay interruption, end-of-document stop, unsupported renderer rejection, and DOM/CSS tokens.
- **Windows Real Electron E2E (`test/e2e/desktop-e2e.test.mjs`):** Live CDP test opening a real TXT file in Electron (`AutoScroll.start()`, speed change, actual `.doc-viewport.scrollTop` progression, pause/dismiss preservation, stop, and verifying paginated EPUB disables `#auto-scroll-btn`).
- **Android Unit & Script Tests (`mobile/tests/autoScroll.test.ts`):** Speed helpers, elapsed-time equivalence, reduced-motion timing, `validateReaderSettings`, full `getAndroidAutoScrollCapability` format matrix, WebView script single-loop/swipe/selection/end-of-doc `vm` simulation, and UI accessibility wiring.
