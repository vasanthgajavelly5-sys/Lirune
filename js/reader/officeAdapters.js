/**
 * Lirune Reader - Office Document Adapters (DOCX, ODT, RTF)
 * All extend DocumentAdapter.Adapter so scroll/paginate/search work out of the box.
 */

// ─────────────────────────────────────────────── DOCX ──────────
// ─────────────────────────────────────────────── DOCX ──────────
const DocxAdapter = (() => {
  function nodeNameLocal(node) {
    if (!node) return '';
    return node.localName || (node.nodeName ? node.nodeName.split(':').pop() : '');
  }

  function getAttr(el, localAttrName) {
    if (!el) return '';
    const targetLower = localAttrName.toLowerCase();
    if (el.attributes) {
      for (let i = 0; i < el.attributes.length; i++) {
        const attr = el.attributes[i];
        const aName = (attr.localName || attr.name.split(':').pop() || '').toLowerCase();
        if (aName === targetLower) return attr.value;
      }
    }
    return el.getAttribute?.(localAttrName) || '';
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function sanitizeDocxHyperlink(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    const trimmed = rawUrl.trim();
    try {
      const parsed = new URL(trimmed);
      const protocol = parsed.protocol.toLowerCase();
      if (protocol === 'http:' || protocol === 'https:') {
        return parsed.href;
      }
      if (protocol === 'mailto:') {
        if (/^mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmed)) {
          return trimmed;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async function loadImageRelationships(zip) {
    const imageMap = new Map();
    const linkMap = new Map();
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (!relsFile) return { imageMap, linkMap };

    try {
      const xml = await relsFile.async('text');
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const allRels = doc.getElementsByTagName('*');
      for (const rel of allRels) {
        if (nodeNameLocal(rel).toLowerCase() !== 'relationship') continue;
        const id = getAttr(rel, 'id');
        const type = getAttr(rel, 'type');
        const target = getAttr(rel, 'target');
        if (!id || !target) continue;

        if (type.includes('/hyperlink') || /^https?:\/\//i.test(target)) {
          const safeLink = sanitizeDocxHyperlink(target);
          if (safeLink) linkMap.set(id, safeLink);
        } else if (type.includes('/image') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(target)) {
          let cleanTarget = target.replace(/^\.\.\//, '').replace(/^\//, '');
          let zipPath = cleanTarget.startsWith('word/') ? cleanTarget : `word/${cleanTarget}`;
          let file = zip.file(zipPath);
          if (!file) {
            const baseName = target.split('/').pop();
            const found = Object.keys(zip.files).find(n => n.endsWith(baseName));
            if (found) file = zip.file(found);
          }
          if (file) {
            try {
              const ext = (target.split('.').pop() || 'png').toLowerCase();
              const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
                : ext === 'png' ? 'image/png'
                : ext === 'gif' ? 'image/gif'
                : ext === 'webp' ? 'image/webp'
                : ext === 'svg' ? 'image/svg+xml'
                : 'image/png';
              const base64 = await file.async('base64');
              imageMap.set(id, `data:${mime};base64,${base64}`);
            } catch (err) {
              console.warn('Could not decode DOCX image:', target, err);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Could not parse DOCX relationships:', e);
    }
    return { imageMap, linkMap };
  }

  function parseRun(runNode, imageMap) {
    let isBold = false;
    let isItalic = false;
    let isUnderline = false;
    let isStrike = false;
    let html = '';

    for (const child of runNode.children || []) {
      const tag = nodeNameLocal(child);
      if (tag === 'rPr') {
        for (const prop of child.children || []) {
          const pTag = nodeNameLocal(prop);
          const val = getAttr(prop, 'val');
          const isEnabled = val === '' || (val !== '0' && val !== 'false' && val !== 'off' && val !== 'none');
          if (pTag === 'b' && isEnabled) isBold = true;
          if (pTag === 'i' && isEnabled) isItalic = true;
          if (pTag === 'u' && isEnabled) isUnderline = true;
          if ((pTag === 'strike' || pTag === 'dstrike') && isEnabled) isStrike = true;
        }
      } else if (tag === 't') {
        html += escapeHtml(child.textContent || '');
      } else if (tag === 'br') {
        const brType = getAttr(child, 'type');
        if (brType === 'page') {
          html += '<!--PAGE_BREAK-->';
        } else {
          html += '<br>';
        }
      } else if (tag === 'lastRenderedPageBreak') {
        html += '<!--PAGE_BREAK-->';
      } else if (tag === 'tab') {
        html += '&emsp;';
      } else if (tag === 'drawing') {
        html += parseDrawing(child, imageMap);
      }
    }

    if (!html) return '';
    if (isBold) html = `<strong>${html}</strong>`;
    if (isItalic) html = `<em>${html}</em>`;
    if (isUnderline) html = `<u>${html}</u>`;
    if (isStrike) html = `<s>${html}</s>`;
    return html;
  }

  function parseDrawing(drawingNode, imageMap) {
    const all = drawingNode.getElementsByTagName('*');
    for (const el of all) {
      const tag = nodeNameLocal(el);
      if (tag === 'blip' || tag === 'imagedata') {
        const rId = getAttr(el, 'embed') || getAttr(el, 'id');
        if (rId && imageMap.has(rId)) {
          return `<img src="${imageMap.get(rId)}" alt="Document Image" class="doc-image" style="max-width:100%;height:auto;margin:1em auto;display:block;border-radius:4px;" />`;
        }
      }
    }
    return '';
  }

  function parseHyperlink(linkNode, imageMap, linkMap) {
    const rId = getAttr(linkNode, 'id');
    const rawTarget = rId && linkMap.has(rId) ? linkMap.get(rId) : '';
    let inner = '';
    for (const child of linkNode.children || []) {
      const tag = nodeNameLocal(child);
      if (tag === 'r') inner += parseRun(child, imageMap);
      else if (tag === 'drawing') inner += parseDrawing(child, imageMap);
    }
    if (!inner) return '';
    const safeHref = sanitizeDocxHyperlink(rawTarget);
    if (safeHref) {
      return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    }
    return inner;
  }

  function parseParagraph(pNode, imageMap, linkMap) {
    let styleId = '';
    let outlineLevel = -1;
    let isListItem = false;
    let listLevel = 0;
    let align = '';
    let contentHtml = '';

    for (const child of pNode.children || []) {
      const tag = nodeNameLocal(child);
      if (tag === 'pPr') {
        for (const prop of child.children || []) {
          const pTag = nodeNameLocal(prop);
          const val = getAttr(prop, 'val');
          if (pTag === 'pStyle') styleId = val;
          if (pTag === 'outlineLvl') outlineLevel = parseInt(val, 10);
          if (pTag === 'jc') align = val;
          if (pTag === 'numPr') {
            isListItem = true;
            for (const nChild of prop.children || []) {
              if (nodeNameLocal(nChild) === 'ilvl') {
                listLevel = parseInt(getAttr(nChild, 'val') || '0', 10);
              }
            }
          }
        }
      } else if (tag === 'r') {
        contentHtml += parseRun(child, imageMap);
      } else if (tag === 'hyperlink') {
        contentHtml += parseHyperlink(child, imageMap, linkMap);
      } else if (tag === 'drawing') {
        contentHtml += parseDrawing(child, imageMap);
      }
    }

    let level = 0;
    const m = /Heading(\d)/i.exec(styleId);
    if (m) {
      level = Math.min(6, Math.max(1, Number(m[1])));
    } else if (outlineLevel >= 0 && outlineLevel <= 5) {
      level = outlineLevel + 1;
    } else if (/^Title$/i.test(styleId)) {
      level = 1;
    } else if (/^Subtitle$/i.test(styleId)) {
      level = 2;
    }

    const plainText = (typeof Utils !== 'undefined' && Utils.stripTagsToText)
      ? Utils.stripTagsToText(contentHtml)
      : contentHtml.replace(/[<>]/g, '').trim();
    return { level, isListItem, listLevel, align, contentHtml, plainText };
  }

  function parseTable(tblNode, imageMap, linkMap) {
    let rowsHtml = '';
    for (const row of tblNode.children || []) {
      if (nodeNameLocal(row) !== 'tr') continue;
      let cellsHtml = '';
      for (const cell of row.children || []) {
        if (nodeNameLocal(cell) !== 'tc') continue;
        let cellContent = '';
        for (const child of cell.children || []) {
          const tag = nodeNameLocal(child);
          if (tag === 'p') {
            const pRes = parseParagraph(child, imageMap, linkMap);
            if (pRes.contentHtml) {
              cellContent += `<p style="margin:0.25em 0;">${pRes.contentHtml}</p>`;
            }
          } else if (tag === 'tbl') {
            cellContent += parseTable(child, imageMap, linkMap);
          }
        }
        cellsHtml += `<td style="border:1px solid var(--border-subtle, #ccc);padding:6px 10px;vertical-align:top;">${cellContent || '&nbsp;'}</td>`;
      }
      if (cellsHtml) rowsHtml += `<tr>${cellsHtml}</tr>`;
    }
    if (!rowsHtml) return '';
    return `<div class="doc-table-wrapper" style="overflow-x:auto;margin:1.2em 0;"><table class="doc-table" style="width:100%;border-collapse:collapse;border:1px solid var(--border-subtle, #ccc);">${rowsHtml}</table></div>`;
  }

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.format = 'docx';
      this.formatLabel = 'Word document';
      this.flow = 'scrolled';
    }

    _mount() {
      super._mount();
      this.element?.classList.add('is-word-document');
      this.viewport?.classList.add('is-word-document');
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (typeof JSZip === 'undefined') throw new Error('JSZip is required to open DOCX files.');
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const xmlFile = zip.file('word/document.xml');
      if (!xmlFile) throw new Error('This DOCX file is missing word/document.xml.');
      const xml = await xmlFile.async('text');
      const doc = new DOMParser().parseFromString(xml, 'application/xml');

      let body = null;
      for (const el of doc.documentElement?.children || []) {
        if (nodeNameLocal(el) === 'body') { body = el; break; }
      }
      if (!body) {
        const all = doc.getElementsByTagName('*');
        for (const el of all) {
          if (nodeNameLocal(el) === 'body') { body = el; break; }
        }
      }
      if (!body) body = doc.documentElement;
      if (!body) throw new Error('This Word document has no readable body.');

      const { imageMap, linkMap } = await loadImageRelationships(zip);

      const pages = [];
      let currentPageHtml = '';
      let currentPageChars = 0;
      let pageNum = 1;

      function startNewPage() {
        if (currentPageHtml.trim()) {
          pages.push({
            num: pageNum,
            html: `<article class="word-page-card" data-page-number="${pageNum}"><div class="word-page-content">${currentPageHtml}</div><div class="word-page-footer">Page ${pageNum}</div></article>`
          });
          pageNum++;
          currentPageHtml = '';
          currentPageChars = 0;
        }
      }

      for (const node of body.children || []) {
        const tag = nodeNameLocal(node);
        if (tag === 'p') {
          const res = parseParagraph(node, imageMap, linkMap);
          if (!res.contentHtml && !res.plainText) continue;

          let paraHtml = '';
          if (res.level > 0) {
            paraHtml = `<h${res.level}>${res.contentHtml}</h${res.level}>`;
          } else if (res.isListItem) {
            const indent = res.listLevel * 1.5 + 1.2;
            paraHtml = `<p class="doc-list-item" style="padding-left:${indent}em;margin:0.35em 0;">• ${res.contentHtml}</p>`;
          } else {
            const alignStyle = res.align ? ` style="text-align:${res.align};"` : '';
            paraHtml = `<p${alignStyle}>${res.contentHtml}</p>`;
          }

          if (paraHtml.includes('<!--PAGE_BREAK-->')) {
            const parts = paraHtml.split('<!--PAGE_BREAK-->');
            for (let i = 0; i < parts.length; i++) {
              if (parts[i]) {
                currentPageHtml += parts[i];
                currentPageChars += parts[i].length;
              }
              if (i < parts.length - 1) {
                startNewPage();
              }
            }
          } else {
            // Budget typical page height: ~2400 chars or when page gets full
            if (currentPageChars > 2400) {
              startNewPage();
            }
            currentPageHtml += paraHtml;
            currentPageChars += (res.plainText || '').length + 50;
          }
        } else if (tag === 'tbl') {
          const tblHtml = parseTable(node, imageMap, linkMap);
          if (tblHtml) {
            if (currentPageChars > 1600) {
              startNewPage();
            }
            currentPageHtml += tblHtml;
            currentPageChars += 800;
          }
        }
      }

      startNewPage();

      if (!pages.length) throw new Error('This Word document has no readable content.');

      return pages.map(p => ({
        id: `page-${p.num}`,
        label: `Page ${p.num}`,
        depth: 0,
        html: p.html
      }));
    }
  }

  return { Adapter, sanitizeDocxHyperlink, parseHyperlink };
})();

// ─────────────────────────────────────────────────── ODT ──────────
const OdtAdapter = (() => {
  const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const mimeFromExt = p => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' }[p.split('.').pop()?.toLowerCase()] || 'image/png');

  function renderInline(node, imageMap) {
    let out = '';
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        out += esc(child.textContent);
        continue;
      }
      if (child.nodeType !== 1) continue;
      const local = child.localName;
      if (local === 's') out += ' ';
      else if (local === 'tab') out += '&emsp;';
      else if (local === 'line-break') out += '<br>';
      else if (local === 'a') {
        const href = child.getAttribute('xlink:href') || child.getAttribute('href') || '';
        const inner = renderInline(child, imageMap);
        out += /^https?:|^mailto:/i.test(href) ? `<a href="${Utils.escapeAttr(href)}">${inner}</a>` : inner;
      } else if (local === 'frame' || local === 'image') {
        const href = local === 'image' ? child.getAttribute('xlink:href') : child.querySelector('image')?.getAttribute('xlink:href');
        const resolved = href ? imageMap.get(href.replace(/^\.\//, '')) : null;
        if (resolved) out += `<img src="${resolved}" alt="">`;
      } else {
        out += renderInline(child, imageMap);
      }
    }
    return out;
  }

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.format = 'odt';
      this.formatLabel = 'OpenDocument text';
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (typeof JSZip === 'undefined') throw new Error('JSZip is required to open ODT files.');
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const xmlFile = zip.file('content.xml');
      if (!xmlFile) throw new Error('This ODT file is missing content.xml.');
      const imageMap = new Map();
      for (const pic of Object.keys(zip.files).filter(name => /^Pictures\//i.test(name) && !zip.files[name].dir)) {
        imageMap.set(pic, `data:${mimeFromExt(pic)};base64,${await zip.files[pic].async('base64')}`);
      }
      const xml = await xmlFile.async('text');
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const body = doc.querySelector('body');
      const textRoot = body?.querySelector('text') || body;
      if (!textRoot) throw new Error('This ODT file has no readable body.');

      const sections = [];
      let currentSection = null;
      const appendHtml = chunk => {
        if (!currentSection) currentSection = { id: 'sec-1', label: this.record.title || 'Document', depth: 0, html: '' };
        currentSection.html += chunk;
      };

      for (const node of [...textRoot.children]) {
        const local = node.localName;
        if (local === 'h') {
          const text = node.textContent.trim();
          const inline = renderInline(node, imageMap);
          if (!text && !inline) continue;
          const level = Math.min(6, Number(node.getAttribute('text:outline-level') || node.getAttribute('outline-level') || 1));
          if (currentSection) sections.push(currentSection);
          currentSection = { id: `sec-${sections.length + 1}`, label: text || `Section ${sections.length + 1}`, depth: level - 1, html: `<h${level}>${inline}</h${level}>` };
        } else if (local === 'p') {
          const inline = renderInline(node, imageMap).trim();
          if (inline) appendHtml(`<p>${inline}</p>`);
        } else if (local === 'list') {
          const items = [...node.querySelectorAll('list-item')].map(li => `<li>${renderInline(li, imageMap)}</li>`).join('');
          if (items) appendHtml(`<ul>${items}</ul>`);
        } else if (local === 'table') {
          const rows = [...node.querySelectorAll('table-row')].map(tr => {
            const cells = [...tr.children].filter(el => el.localName === 'table-cell').map(td => `<td>${renderInline(td, imageMap)}</td>`).join('');
            return cells ? `<tr>${cells}</tr>` : '';
          }).filter(Boolean).join('');
          if (rows) appendHtml(`<div class="expansion-table-wrap"><table class="expansion-table"><tbody>${rows}</tbody></table></div>`);
        }
      }

      if (currentSection) sections.push(currentSection);
      if (!sections.length) throw new Error('This OpenDocument file has no readable content.');
      return sections;
    }
  }

  return { Adapter };
})();

// ─────────────────────────────────────────────────── RTF ──────────
const RtfAdapter = (() => {
  function hexToBase64(hex) {
    const clean = hex.replace(/[^0-9a-f]/gi, '');
    const bytes = new Uint8Array(Math.floor(clean.length / 2));
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function rtfToHtml(rtf) {
    const images = [];
    let body = String(rtf || '').replace(/\{\\pict[\s\S]*?\}/gi, block => {
      const mime = /\\pngblip/i.test(block) ? 'image/png' : /\\jpegblip/i.test(block) ? 'image/jpeg' : '';
      const hex = mime ? block.match(/[0-9a-f\s]{64,}/i)?.[0] : '';
      if (mime && hex) {
        const token = `\u0001IMG${images.length}\u0001`;
        images.push(`<img src="data:${mime};base64,${hexToBase64(hex)}" alt="Embedded image">`);
        return token;
      }
      return '';
    });

    body = body.replace(/\{\\\*[^{}]*(?:\{[^{}]*\})*[^{}]*\}/g, ' ')
      .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|header|footer|pict|object)[^{}]*(?:\{[^{}]*\})*[^{}]*\}/gi, ' ')
      .replace(/\\([\\{}])/g, (_m, ch) => `\u0003${ch.charCodeAt(0)}\u0003`)
      .replace(/\\u(-?\d+)\s*\??/gi, (_m, n) => {
        const code = Number(n);
        return String.fromCodePoint(code < 0 ? code + 65536 : code);
      })
      .replace(/\\'([0-9a-f]{2})/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\(b0?|i0?|ul0?|ulnone|par|line|tab)\b ?/gi, (_m, cmd) => `\u0002${cmd.toLowerCase()}\u0002`)
      .replace(/\\[a-z]+[-\d]* ?/gi, '');
    while (/\{[^{}]*\}/.test(body)) {
      body = body.replace(/\{([^{}]*)\}/g, (_m, inner) => inner);
    }
    body = body.replace(/\u0003(\d+)\u0003/g, (_m, code) => String.fromCharCode(Number(code)));

    let escaped = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    escaped = escaped
      .replace(/\u0002b\u0002/g, '<strong>').replace(/\u0002b0\u0002/g, '</strong>')
      .replace(/\u0002i\u0002/g, '<em>').replace(/\u0002i0\u0002/g, '</em>')
      .replace(/\u0002ul\u0002/g, '<u>').replace(/\u0002(?:ul0|ulnone)\u0002/g, '</u>')
      .replace(/\u0002tab\u0002/g, ' &emsp; ')
      .replace(/\u0002(?:par|line)\u0002/g, '\n');

    const paragraphs = escaped.split(/\n{1,}/).map(line => line.trim()).filter(Boolean)
      .map(line => `<p>${line.replace(/\u0001IMG(\d+)\u0001/g, (_m, i) => images[Number(i)] || '')}</p>`);
    return paragraphs.join('\n');
  }

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.format = 'rtf';
      this.formatLabel = 'Rich text';
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      const raw = new TextDecoder('windows-1252', { fatal: false }).decode(bytes);
      const html = rtfToHtml(raw);
      if (!html.trim()) {
        return [{ id: 'sec-1', label: this.record.title || 'Document', depth: 0, html: '<p class="empty-document-notice"><em>(Empty document)</em></p>' }];
      }
      return [{ id: 'sec-1', label: this.record.title || 'Document', depth: 0, html }];
    }
  }

  return { Adapter };
})();
