/**
 * Lirune Reader — Format Cover & First-Page Preview Generator
 *
 * Produces scaled image thumbnails for raster/vector images and first-page
 * paper preview thumbnails for documents, spreadsheets, presentations,
 * Markdown, JSON/XML/YAML, emails, and image-less books.
 */

const CoverPreview = (() => {
  const MAX_THUMB_EDGE = 420;
  const PAGE_W = 320;
  const PAGE_H = 440;

  const IMAGE_FORMATS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg', 'avif', 'tiff', 'tif', 'heic', 'heif']);
  const IMAGE_MIMES = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif'
  };

  function decodeBytes(bytes) {
    if (!bytes || !bytes.length) return '';
    if (typeof TextAdapter !== 'undefined' && typeof TextAdapter.decodeText === 'function') {
      return TextAdapter.decodeText(bytes);
    }
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function decodeXml(str) {
    if (!str) return '';
    if (typeof Utils !== 'undefined' && typeof Utils.decodeXmlEntities === 'function') {
      return Utils.decodeXmlEntities(str);
    }
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
    return String(str).replace(/&(amp|lt|gt|quot|apos|#39|#x([0-9a-fA-F]+)|#(\d+));/g, (entity, key, hex, dec) => {
      if (key in named) return named[key];
      const cp = hex ? parseInt(hex, 16) : parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : entity;
    });
  }

  function stripTagsSafely(input) {
    let text = String(input || '');
    let prev;
    do {
      prev = text;
      text = text
        .replace(/<style\b[\s\S]*?<\/style\b[^>]*>/gi, ' ')
        .replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, ' ')
        .replace(/<[^>]+>/g, ' ');
    } while (text !== prev);
    return text.replace(/[<>]/g, ' ');
  }

  function stripHtmlToLines(html) {
    let text = String(html || '')
      .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article|br)\s*>/gi, '\n')
      .replace(/<br\b[^>]*\/?>/gi, '\n');
    text = stripTagsSafely(text);
    return decodeXml(text)
      .split(/\r?\n/)
      .map(line => line.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  function cleanTitle(fileName, title) {
    const raw = (title || fileName || 'Document').replace(/\.[A-Za-z0-9]{1,12}$/i, '');
    return raw.replace(/[_-]+/g, ' ').trim() || 'Document';
  }

  function formatBadgeLabel(formatId) {
    const id = String(formatId || 'doc').toLowerCase();
    const MAP = {
      md: 'MARKDOWN', markdown: 'MARKDOWN', txt: 'PLAIN TEXT', log: 'LOG',
      json: 'JSON', xml: 'XML', yaml: 'YAML', yml: 'YAML',
      docx: 'WORD', doc: 'WORD', odt: 'ODT', rtf: 'RTF', wps: 'WPS', pages: 'PAGES',
      xlsx: 'EXCEL', xlsm: 'EXCEL', xltx: 'EXCEL', xltm: 'EXCEL', xls: 'EXCEL', xlsb: 'EXCEL', ods: 'SPREADSHEET',
      csv: 'CSV', tsv: 'TSV', numbers: 'NUMBERS',
      pptx: 'SLIDES', pptm: 'SLIDES', ppsx: 'SLIDES', ppsm: 'SLIDES', potx: 'SLIDES', potm: 'SLIDES',
      ppt: 'SLIDES', pps: 'SLIDES', odp: 'SLIDES', key: 'KEYNOTE',
      html: 'HTML', htm: 'HTML', xhtml: 'HTML', mht: 'WEB ARCHIVE', mhtml: 'WEB ARCHIVE',
      eml: 'EMAIL', msg: 'OUTLOOK', mbox: 'MAILBOX', vcf: 'VCARD', ics: 'CALENDAR',
      pdf: 'PDF', epub: 'EPUB', kepub: 'EPUB', fb2: 'FB2', fbz: 'FBZ',
      mobi: 'MOBI', azw: 'AZW', azw3: 'AZW3', djvu: 'DJVU', chm: 'CHM', xps: 'XPS', oxps: 'XPS'
    };
    return MAP[id] || id.toUpperCase();
  }

  function bitmapToJpegDataUrl(bitmapOrCanvas, width, height, whiteBg = true) {
    if (typeof document === 'undefined') return null;
    const scale = Math.min(1, MAX_THUMB_EDGE / Math.max(width, height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (whiteBg) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmapOrCanvas, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  async function rasterBlobToDataUrl(blob, whiteBg = true) {
    if (!blob || typeof document === 'undefined') return null;
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        const dataUrl = bitmapToJpegDataUrl(bitmap, bitmap.width, bitmap.height, whiteBg);
        bitmap.close?.();
        if (dataUrl) return dataUrl;
      } catch {
        // Fall back to <img> element for formats such as SVG
      }
    }
    if (typeof URL === 'undefined' || !URL.createObjectURL) return null;
    const url = URL.createObjectURL(blob);
    try {
      return await new Promise(resolve => {
        const timer = setTimeout(() => resolve(null), 4000);
        const img = new Image();
        img.onload = () => {
          clearTimeout(timer);
          const w = img.naturalWidth || 320;
          const h = img.naturalHeight || 440;
          resolve(bitmapToJpegDataUrl(img, w, h, whiteBg));
        };
        img.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function extractImageThumbnail(arrayBuffer, ext) {
    if (typeof document === 'undefined' || !arrayBuffer) return null;
    const cleanExt = String(ext || '').toLowerCase();
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    if (!bytes.length) return null;

    try {
      if (cleanExt === 'tiff' || cleanExt === 'tif') {
        if (typeof window !== 'undefined' && !window.pako) {
          await import('../../node_modules/pako/dist/pako_inflate.min.js').catch(() => null);
        }
        const mod = await import('../../node_modules/utif/UTIF.js').catch(() => null);
        const UTIF = (typeof window !== 'undefined' && window.UTIF) || mod?.default || mod;
        if (!UTIF) return null;
        const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const ifd = UTIF.decode(buf)?.[0];
        if (!ifd) return null;
        UTIF.decodeImage(buf, ifd);
        const rgba = UTIF.toRGBA8(ifd);
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = ifd.width;
        srcCanvas.height = ifd.height;
        srcCanvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), ifd.width, ifd.height), 0, 0);
        return bitmapToJpegDataUrl(srcCanvas, ifd.width, ifd.height, true);
      }

      if (cleanExt === 'heic' || cleanExt === 'heif') {
        const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const desktop = typeof window !== 'undefined' ? (window.liruneDesktop || window.noveraDesktop) : null;
        let width;
        let height;
        let rgba;
        if (desktop?.decodeHeif) {
          const result = await desktop.decodeHeif(buf);
          width = result.width;
          height = result.height;
          rgba = new Uint8ClampedArray(result.rgba);
        } else {
          const mod = await import('../../node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs').catch(() => null);
          if (!mod) return null;
          const factory = mod.default || mod;
          const libheif = typeof factory === 'function' ? factory() : factory;
          const decoder = new libheif.HeifDecoder();
          const images = decoder.decode(bytes);
          if (!images?.length) return null;
          const image = images[0];
          width = image.get_width();
          height = image.get_height();
          const imageData = new ImageData(width, height);
          await new Promise((resolve, reject) => image.display(imageData, res => res ? resolve(res) : reject(new Error('HEIF decode failed'))));
          rgba = imageData.data;
        }
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = width;
        srcCanvas.height = height;
        srcCanvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
        return bitmapToJpegDataUrl(srcCanvas, width, height, true);
      }

      const mime = IMAGE_MIMES[cleanExt] || 'image/png';
      return await rasterBlobToDataUrl(new Blob([bytes], { type: mime }), true);
    } catch {
      return null;
    }
  }

  async function extractZipThumbnail(zip) {
    if (!zip) return null;
    const candidates = [
      'Thumbnails/thumbnail.png',
      'Thumbnails/thumbnail.jpg',
      'docProps/thumbnail.jpeg',
      'docProps/thumbnail.jpg',
      'docProps/thumbnail.png',
      'QuickLook/Thumbnail.jpg',
      'QuickLook/Preview.jpg'
    ];
    for (const candidate of candidates) {
      const entry = zip.file(candidate);
      if (entry) {
        const buf = await entry.async('arraybuffer').catch(() => null);
        if (buf && buf.byteLength > 0) {
          const ext = candidate.split('.').pop()?.toLowerCase() || 'png';
          const url = await extractImageThumbnail(buf, ext);
          if (url) return url;
        }
      }
    }
    return null;
  }

  function cleanMarkdownLine(line) {
    return line
      .replace(/^#{1,6}\s+/, '')
      .replace(/^>\s?/, '')
      .replace(/^[-*+]\s+/, '• ')
      .replace(/^\d+\.\s+/, m => m)
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[`*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseDelimitedPreview(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    const sample = text.slice(0, 32 * 1024);
    for (let i = 0; i < sample.length; i++) {
      const ch = sample[i];
      if (ch === '"') {
        if (inQuotes && sample[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (!inQuotes && ch === delimiter) {
        row.push(cell.trim());
        cell = '';
      } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
        if (ch === '\r' && sample[i + 1] === '\n') i++;
        row.push(cell.trim());
        if (row.some(Boolean)) rows.push(row.slice(0, 4));
        row = [];
        cell = '';
        if (rows.length >= 9) break;
      } else {
        cell += ch;
      }
    }
    if (rows.length < 9 && (cell || row.length)) {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row.slice(0, 4));
    }
    return rows;
  }

  function colIdxFromRef(ref) {
    const letters = String(ref || '').match(/[A-Z]+/i)?.[0]?.toUpperCase();
    if (!letters) return -1;
    let idx = 0;
    for (const ch of letters) idx = idx * 26 + ch.charCodeAt(0) - 64;
    return idx - 1;
  }

  function parseSheetXmlPreview(xml, sharedStrings) {
    const rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
      const row = [];
      let nextCol = 0;
      for (const cm of rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
        const attrs = cm[1];
        const refCol = colIdxFromRef(attrs.match(/\br="([A-Z]+\d+)"/i)?.[1]);
        const col = refCol >= 0 ? refCol : nextCol;
        nextCol = col + 1;
        if (col >= 4) continue;
        const val = cm[2].match(/<v>([\s\S]*?)<\/v>/i)?.[1];
        const inline = cm[2].match(/<t\b[^>]*>([\s\S]*?)<\/t>/i)?.[1];
        let text = inline !== undefined ? decodeXml(inline) : decodeXml(val);
        if (attrs.includes('t="s"') && val !== undefined) text = sharedStrings[Number(val)] || '';
        row[col] = String(text || '').trim();
      }
      if (row.some(Boolean)) rows.push([row[0] || '', row[1] || '', row[2] || '', row[3] || '']);
      if (rows.length >= 9) break;
    }
    return rows;
  }

  async function loadZip(arrayBuffer) {
    const ZipCtor = typeof JSZip !== 'undefined' ? JSZip : (typeof require !== 'undefined' ? require('jszip') : null);
    if (!ZipCtor) return null;
    return await ZipCtor.loadAsync(arrayBuffer);
  }

  async function extractPreviewSnippet(arrayBuffer, formatId, record = {}) {
    const fmt = String(formatId || 'doc').toLowerCase();
    const bytes = arrayBuffer ? (arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer)) : new Uint8Array(0);
    const title = record.title || cleanTitle(record.originalName, '');
    const badge = formatBadgeLabel(fmt);
    const snippet = {
      kind: 'document',
      badge,
      title,
      subtitle: '',
      lines: [],
      tableRows: null,
      extracted: {}
    };

    try {
      if (fmt === 'md' || fmt === 'markdown') {
        let raw = decodeBytes(bytes).replace(/\r\n?/g, '\n');
        const trimmed = raw.trimStart();
        if (trimmed.startsWith('---')) {
          const endIdx = trimmed.indexOf('\n---', 3);
          if (endIdx !== -1) {
            const fm = trimmed.slice(3, endIdx);
            const fmTitle = fm.match(/^title\s*:\s*["']?(.+?)["']?$/im)?.[1]?.trim();
            const fmAuthor = fm.match(/^author\s*:\s*["']?(.+?)["']?$/im)?.[1]?.trim();
            if (fmTitle) snippet.extracted.title = fmTitle;
            if (fmAuthor) snippet.extracted.author = fmAuthor;
            raw = trimmed.slice(endIdx + 4);
          }
        }
        const headings = raw.match(/^#{1,6}\s+.+$/gm) || [];
        if (headings.length) snippet.extracted.chapterCount = headings.length;
        const firstHeading = headings[0]?.replace(/^#{1,6}\s+/, '').trim();
        if (!snippet.extracted.title && firstHeading) snippet.extracted.title = firstHeading;
        snippet.title = snippet.extracted.title || title;
        snippet.lines = raw
          .split('\n')
          .map(cleanMarkdownLine)
          .filter(Boolean)
          .slice(0, 16);
        return snippet;
      }

      if (fmt === 'txt' || fmt === 'log') {
        snippet.kind = fmt === 'log' ? 'code' : 'document';
        const lines = decodeBytes(bytes)
          .slice(0, 32 * 1024)
          .split(/\r?\n/)
          .map(l => l.trimEnd())
          .filter(l => l.trim().length > 0 && !/^(the project gutenberg|this ebook is for the use|start of (the|this) project|produced by|end of (the|this) project)/i.test(l.trim()))
          .slice(0, 16);
        snippet.lines = lines.map(l => l.trim());
        return snippet;
      }

      if (fmt === 'json') {
        snippet.kind = 'code';
        const raw = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 1024 * 1024)));
        let formatted = raw;
        try {
          formatted = JSON.stringify(JSON.parse(raw), null, 2);
        } catch {
          formatted = raw.replace(/,"/g, ',\n  "').replace(/\{/g, '{\n  ').replace(/\[/g, '[\n  ');
        }
        snippet.lines = formatted.split(/\r?\n/).map(l => l.trimEnd()).filter(Boolean).slice(0, 18);
        return snippet;
      }

      if (fmt === 'xml' || fmt === 'yaml' || fmt === 'yml') {
        snippet.kind = 'code';
        const raw = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 64 * 1024)));
        snippet.lines = raw
          .replace(/>\s*</g, '>\n<')
          .split(/\r?\n/)
          .map(l => l.trimEnd())
          .filter(Boolean)
          .slice(0, 18);
        return snippet;
      }

      if (fmt === 'csv' || fmt === 'tsv') {
        snippet.kind = 'sheet';
        const text = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 64 * 1024)));
        const firstLine = text.split(/\r?\n/)[0] || '';
        const delimiter = fmt === 'tsv' ? '\t' : (firstLine.split(';').length > firstLine.split(',').length ? ';' : firstLine.split('\t').length > 1 ? '\t' : ',');
        const rows = parseDelimitedPreview(text, delimiter);
        snippet.tableRows = rows;
        snippet.subtitle = `${rows.length} row${rows.length === 1 ? '' : 's'} preview`;
        return snippet;
      }

      if (['xlsx', 'xlsm', 'xltx', 'xltm'].includes(fmt)) {
        snippet.kind = 'sheet';
        const zip = await loadZip(bytes);
        if (zip) {
          const sharedStrings = [];
          const ssEntry = zip.file('xl/sharedStrings.xml');
          if (ssEntry) {
            const ssXml = await ssEntry.async('text');
            for (const item of ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)) {
              sharedStrings.push([...item[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)].map(m => decodeXml(m[1])).join(''));
              if (sharedStrings.length >= 2000) break;
            }
          }
          const sheetNames = [];
          const wbEntry = zip.file('xl/workbook.xml');
          if (wbEntry) {
            const wbXml = await wbEntry.async('text');
            for (const m of wbXml.matchAll(/<sheet\b[^>]*\bname="([^"]+)"/gi)) sheetNames.push(decodeXml(m[1]));
          }
          const sheetFiles = Object.keys(zip.files)
            .filter(n => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n))
            .sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
          if (sheetFiles.length) {
            snippet.extracted.chapterCount = sheetFiles.length;
            snippet.subtitle = sheetNames[0] || 'Sheet 1';
            const firstSheetXml = await zip.file(sheetFiles[0]).async('text');
            snippet.tableRows = parseSheetXmlPreview(firstSheetXml, sharedStrings);
          }
        }
        return snippet;
      }

      if (fmt === 'ods') {
        snippet.kind = 'sheet';
        const zip = await loadZip(bytes);
        const content = zip?.file('content.xml');
        if (content) {
          const xml = await content.async('text');
          const tables = [...xml.matchAll(/<table:table\b[^>]*\btable:name="([^"]+)"[^>]*>([\s\S]*?)<\/table:table>/gi)];
          if (tables.length) {
            snippet.extracted.chapterCount = tables.length;
            snippet.subtitle = decodeXml(tables[0][1]);
            const rows = [];
            for (const rm of tables[0][2].matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/gi)) {
              const row = [];
              for (const cm of rm[1].matchAll(/<table:table-cell\b[^>]*>([\s\S]*?)<\/table:table-cell>/gi)) {
                const cellTxt = [...cm[1].matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi)].map(p => decodeXml(stripTagsSafely(p[1]))).join(' ').trim();
                row.push(cellTxt);
                if (row.length >= 4) break;
              }
              if (row.some(Boolean)) rows.push([row[0] || '', row[1] || '', row[2] || '', row[3] || '']);
              if (rows.length >= 9) break;
            }
            snippet.tableRows = rows;
          }
        }
        return snippet;
      }

      if (['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm'].includes(fmt)) {
        snippet.kind = 'slide';
        const zip = await loadZip(bytes);
        if (zip) {
          const slideFiles = Object.keys(zip.files)
            .filter(n => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
            .sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
          if (slideFiles.length) {
            snippet.extracted.pageCount = slideFiles.length;
            snippet.extracted.chapterCount = slideFiles.length;
            snippet.subtitle = `Slide 1 of ${slideFiles.length}`;
            const xml = await zip.file(slideFiles[0]).async('text');
            snippet.lines = [...xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi)]
              .map(p => [...p[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)].map(t => decodeXml(t[1])).join('').trim())
              .filter(Boolean)
              .slice(0, 12);
          }
        }
        return snippet;
      }

      if (fmt === 'odp') {
        snippet.kind = 'slide';
        const zip = await loadZip(bytes);
        const content = zip?.file('content.xml');
        if (content) {
          const xml = await content.async('text');
          const pages = [...xml.matchAll(/<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/gi)];
          if (pages.length) {
            snippet.extracted.pageCount = pages.length;
            snippet.extracted.chapterCount = pages.length;
            snippet.subtitle = `Slide 1 of ${pages.length}`;
            snippet.lines = [...pages[0][1].matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi)]
              .map(p => decodeXml(stripTagsSafely(p[1])).trim())
              .filter(Boolean)
              .slice(0, 12);
          }
        }
        return snippet;
      }

      if (fmt === 'docx') {
        const zip = await loadZip(bytes);
        const docEntry = zip?.file('word/document.xml');
        if (docEntry) {
          const xml = await docEntry.async('text');
          snippet.lines = [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi)]
            .map(p => [...p[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gi)].map(t => decodeXml(t[1])).join('').trim())
            .filter(Boolean)
            .slice(0, 15);
        }
        return snippet;
      }

      if (fmt === 'odt') {
        const zip = await loadZip(bytes);
        const content = zip?.file('content.xml');
        if (content) {
          const xml = await content.async('text');
          snippet.lines = [...xml.matchAll(/<text:(?:h|p)\b[^>]*>([\s\S]*?)<\/text:(?:h|p)>/gi)]
            .map(p => decodeXml(stripTagsSafely(p[1])).trim())
            .filter(Boolean)
            .slice(0, 15);
        }
        return snippet;
      }

      if (fmt === 'html' || fmt === 'htm' || fmt === 'xhtml' || fmt === 'mht' || fmt === 'mhtml') {
        const text = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 128 * 1024)));
        snippet.lines = stripHtmlToLines(text).slice(0, 15);
        return snippet;
      }

      if (fmt === 'rtf') {
        const raw = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 128 * 1024)));
        const stripped = raw
          .replace(/\{\\\*?[^{}]*\}/g, ' ')
          .replace(/\\par\b/g, '\n')
          .replace(/\\[a-z]+-?\d*\s?/gi, '')
          .replace(/[{}]/g, '');
        snippet.lines = stripped.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 15);
        return snippet;
      }

      if (fmt === 'eml' || fmt === 'mbox') {
        snippet.kind = 'mail';
        const raw = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 64 * 1024)));
        const subj = raw.match(/^Subject:\s*(.+)$/im)?.[1]?.trim();
        const from = raw.match(/^From:\s*(.+)$/im)?.[1]?.trim();
        if (subj) {
          snippet.extracted.title = subj;
          snippet.title = subj;
        }
        if (from) snippet.extracted.author = from;
        if (from) snippet.subtitle = `From: ${from}`;
        const splitIdx = raw.search(/\r?\n\r?\n/);
        const body = splitIdx >= 0 ? raw.slice(splitIdx).trim() : raw;
        snippet.lines = stripHtmlToLines(body).slice(0, 14);
        return snippet;
      }

      if (fmt === 'xps' || fmt === 'oxps') {
        const zip = await loadZip(bytes);
        if (zip) {
          const pages = Object.keys(zip.files)
            .filter(n => /\.fpage$/i.test(n))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          if (pages.length) {
            snippet.extracted.pageCount = pages.length;
            snippet.extracted.chapterCount = pages.length;
            const xml = await zip.file(pages[0]).async('text');
            snippet.lines = [...xml.matchAll(/UnicodeString="([^"]+)"/g)]
              .map(m => decodeXml(m[1]).trim())
              .filter(Boolean)
              .slice(0, 15);
          }
        }
        return snippet;
      }

      if (fmt === 'vcf' || fmt === 'ics') {
        const raw = decodeBytes(bytes.subarray(0, Math.min(bytes.length, 32 * 1024)));
        const fn = raw.match(/^(?:FN|SUMMARY)\s*:(.+)$/im)?.[1]?.trim();
        if (fn) {
          snippet.extracted.title = fn;
          snippet.title = fn;
        }
        snippet.lines = raw
          .split(/\r?\n/)
          .filter(l => /^(FN|ORG|EMAIL|TEL|SUMMARY|DTSTART|LOCATION|DESCRIPTION)/i.test(l))
          .map(l => l.replace(/;[^:]*:/, ': ').replace(/^([A-Z]+):/i, '$1: ').trim())
          .slice(0, 12);
        return snippet;
      }

      // Generic printable text run extraction for binary/legacy docs (DOC, WPS, PPT, XLS, MSG, DJVU, CHM, etc.)
      if (record.description) {
        snippet.lines = String(record.description).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 12);
      } else {
        const sample = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 64 * 1024)));
        const runs = sample.match(/[A-Za-z0-9][A-Za-z0-9 ,.;:!?'"()\-/%]{8,120}/g) || [];
        snippet.lines = runs
          .map(r => r.replace(/\s+/g, ' ').trim())
          .filter(r => !/^(Microsoft|Root Entry|WordDocument|SummaryInformation|Workbook|PowerPoint)/i.test(r))
          .slice(0, 12);
      }
    } catch {
      // Non-fatal: still render clean title/metadata paper page card
    }
    return snippet;
  }

  function wrapCanvasLines(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const out = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) out.push(current);
        current = word;
        if (out.length >= maxLines) break;
      }
    }
    if (current && out.length < maxLines) out.push(current);
    return out;
  }

  function renderPagePreviewDataUrl(snippet) {
    if (typeof document === 'undefined' || !snippet) return null;
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const ACCENTS = {
      slide: '#C25B28',
      sheet: '#1E7145',
      code: '#3F4B9B',
      mail: '#2B5B84',
      document: '#4A5568'
    };
    const accent = ACCENTS[snippet.kind] || ACCENTS.document;

    // Paper background
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, PAGE_W - 2, PAGE_H - 2);

    // Top accent strip
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, PAGE_W, 6);

    // Header badge + subtitle
    const padX = 20;
    const maxW = PAGE_W - padX * 2;
    let y = 32;

    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(String(snippet.badge || 'DOC'), padX, y);
    if (snippet.subtitle) {
      ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#6B7280';
      const subText = snippet.subtitle.length > 28 ? `${snippet.subtitle.slice(0, 27)}…` : snippet.subtitle;
      const subW = ctx.measureText(subText).width;
      ctx.fillText(subText, Math.max(padX + 64, PAGE_W - padX - subW), y);
    }
    y += 18;

    if (snippet.kind === 'slide') {
      // Mini 16:9 slide frame
      const slideH = 152;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(padX, y, maxW, slideH);
      ctx.strokeStyle = '#D1D5DB';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, y, maxW, slideH);
      ctx.fillStyle = accent;
      ctx.fillRect(padX, y, maxW, 24);
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      const slideHead = (snippet.lines[0] || snippet.title || 'Slide 1').slice(0, 34);
      ctx.fillText(slideHead, padX + 10, y + 16);

      ctx.font = '400 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#374151';
      let sy = y + 42;
      const bodyLines = (snippet.lines.length > 1 ? snippet.lines.slice(1) : [snippet.title]).slice(0, 6);
      for (const line of bodyLines) {
        for (const wrapped of wrapCanvasLines(ctx, `• ${line}`, maxW - 20, 2)) {
          if (sy > y + slideH - 12) break;
          ctx.fillText(wrapped, padX + 10, sy);
          sy += 16;
        }
      }
      y += slideH + 20;
    }

    // Document title
    ctx.font = snippet.kind === 'code' ? '700 13px Consolas, monospace' : '700 15px Georgia, serif';
    ctx.fillStyle = '#111827';
    for (const line of wrapCanvasLines(ctx, snippet.title || 'Document', maxW, 2)) {
      ctx.fillText(line, padX, y);
      y += 19;
    }
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y - 6);
    ctx.lineTo(PAGE_W - padX, y - 6);
    ctx.stroke();
    y += 10;

    if (snippet.kind === 'sheet' && Array.isArray(snippet.tableRows) && snippet.tableRows.length > 0) {
      const cols = Math.max(2, Math.min(4, Math.max(...snippet.tableRows.map(r => r.length))));
      const colW = maxW / cols;
      const rowH = 24;
      snippet.tableRows.slice(0, 9).forEach((row, rIdx) => {
        if (y + rowH > PAGE_H - 42) return;
        ctx.fillStyle = rIdx === 0 ? '#ECFDF5' : (rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
        ctx.fillRect(padX, y, maxW, rowH);
        ctx.strokeStyle = '#E2E8F0';
        ctx.strokeRect(padX, y, maxW, rowH);
        ctx.font = rIdx === 0 ? '700 9.5px "Segoe UI", sans-serif' : '400 9.5px "Segoe UI", sans-serif';
        ctx.fillStyle = rIdx === 0 ? '#065F46' : '#334155';
        for (let c = 0; c < cols; c++) {
          const val = String(row[c] || '');
          if (c > 0) {
            ctx.beginPath();
            ctx.moveTo(padX + c * colW, y);
            ctx.lineTo(padX + c * colW, y + rowH);
            ctx.stroke();
          }
          const maxChars = Math.max(4, Math.floor((colW - 8) / 5.5));
          const clipped = val.length > maxChars ? `${val.slice(0, maxChars - 1)}…` : val;
          ctx.fillText(clipped, padX + c * colW + 4, y + 15);
        }
        y += rowH;
      });
    } else {
      const lines = (snippet.lines && snippet.lines.length)
        ? snippet.lines
        : ['Offline document ready to read in Lirune Reader.'];
      ctx.font = snippet.kind === 'code'
        ? '400 10px Consolas, "Courier New", monospace'
        : '400 10.5px "Segoe UI", system-ui, sans-serif';
      for (const rawLine of lines) {
        if (y > PAGE_H - 42) break;
        const wrappedList = snippet.kind === 'code'
          ? [rawLine.slice(0, 40)]
          : wrapCanvasLines(ctx, rawLine, maxW, 3);
        for (const wLine of wrappedList) {
          if (y > PAGE_H - 42) break;
          ctx.fillStyle = snippet.kind === 'code' && wLine.includes(':') ? '#1E3A8A' : '#374151';
          ctx.fillText(wLine, padX, y);
          y += 16;
        }
      }
    }

    return canvas.toDataURL('image/jpeg', 0.84);
  }

  async function generateForBook(arrayBuffer, fileName, formatId, record = {}) {
    const ext = (String(fileName || '').match(/\.([a-z0-9]{1,12})$/i)?.[1] || formatId || '').toLowerCase();
    const fmt = String(formatId || ext || 'doc').toLowerCase();

    if (IMAGE_FORMATS.has(fmt) || IMAGE_FORMATS.has(ext)) {
      const coverDataUrl = await extractImageThumbnail(arrayBuffer, IMAGE_FORMATS.has(ext) ? ext : fmt);
      return { coverDataUrl, pageCount: 1, chapterCount: 1 };
    }

    if (['docx', 'odt', 'xlsx', 'xlsm', 'ods', 'pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'odp', 'pages', 'numbers', 'key'].includes(fmt)) {
      const zip = await loadZip(arrayBuffer).catch(() => null);
      const thumbUrl = await extractZipThumbnail(zip);
      const snippet = await extractPreviewSnippet(arrayBuffer, fmt, record);
      return {
        coverDataUrl: thumbUrl || renderPagePreviewDataUrl(snippet),
        ...(snippet.extracted || {})
      };
    }

    if (['cbz', 'cbr', 'cbt', 'cb7'].includes(fmt)) {
      if (typeof CbrAdapter !== 'undefined' && typeof CbrAdapter.parseMetadata === 'function') {
        const res = await CbrAdapter.parseMetadata(arrayBuffer, { ...record }).catch(() => null);
        if (res?.coverDataUrl) return { coverDataUrl: res.coverDataUrl, chapterCount: res.chapterCount, pageCount: res.pageCount };
      }
      return { coverDataUrl: null };
    }

    if (fmt === 'pdf' && typeof PdfAdapter !== 'undefined' && typeof PdfAdapter.loadPdfJs === 'function' && typeof document !== 'undefined') {
      try {
        const pdfjs = await PdfAdapter.loadPdfJs().catch(() => null);
        if (pdfjs) {
          const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
          const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
          const page = await doc.getPage(1);
          const viewport = page.getViewport({ scale: 0.45 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          const coverDataUrl = canvas.toDataURL('image/jpeg', 0.8);
          await doc.destroy?.();
          if (coverDataUrl) return { coverDataUrl, pageCount: doc.numPages };
        }
      } catch {
        // Fall through to metadata paper card
      }
    }

    const snippet = await extractPreviewSnippet(arrayBuffer, fmt, record);
    return {
      coverDataUrl: renderPagePreviewDataUrl(snippet),
      ...(snippet.extracted || {})
    };
  }

  return {
    IMAGE_FORMATS,
    extractImageThumbnail,
    extractZipThumbnail,
    extractPreviewSnippet,
    renderPagePreviewDataUrl,
    generateForBook
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CoverPreview;
}
