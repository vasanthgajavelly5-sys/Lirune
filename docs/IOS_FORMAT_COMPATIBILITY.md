# iOS Format Compatibility

The iOS implementation uses the same Expo React Native application and format registry as Android.
Native iOS compilation is reproducible through Continuous Native Generation and the macOS workflow.

| Format family | iOS status | Notes |
|---|---|---|
| EPUB, KEPUB | Supported target | Shared EPUB/WebView renderer; native runtime verification pending |
| TXT, HTML, Markdown, FB2, FBZ | Supported target | Shared parsers and sanitized WebView rendering |
| PDF | Supported target | PDF.js assets shared with mobile; runtime verification pending |
| DOCX, DOC, ODT, RTF | Supported target | Existing parser/WebView adapters; native runtime verification pending |
| MOBI, AZW3, CHM, DJVU | Partially supported | Shared parser/reader adapters; native runtime verification pending |
| CBZ, CBR, CBT, CB7 | Supported target | Archive adapters; page-by-page and large-archive limits apply |
| XLS, XLSX, XLSB, ODS | Partially supported | Spreadsheet parser; native runtime verification pending |
| PPT, PPTX, ODP | Partially supported | Presentation parser; native runtime verification pending |
| Email, PIM, iWork, XPS | Partially supported | Shared parser/adapters; native runtime verification pending |
| Images | Supported target | Shared image rendering; format support follows Expo/WebView capability |

No format should be reported as iOS runtime-verified until the macOS native build and a simulator/device smoke test succeed.
