/**
 * Lirune Reader - XPS/OpenXPS fixed-page text adapter.
 * Reads FixedPage glyph text from the ZIP package and ignores active content.
 */
const XpsAdapter = (() => {
  const escape = value => Utils.escapeHTML(String(value ?? ''));
  const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };

  function groupGlyphLines(xml) {
    const items = [];
    for (const match of xml.matchAll(/<Glyphs\b([^>]*)>/gi)) {
      const attrs = match[1];
      const text = Utils.decodeXmlEntities(attrs.match(/\bUnicodeString="([^"]*)"/i)?.[1] || '').trim();
      if (!text) continue;
      const y = Number(attrs.match(/\bOriginY="([^"]+)"/i)?.[1]);
      const x = Number(attrs.match(/\bOriginX="([^"]+)"/i)?.[1]);
      items.push({ y: Number.isFinite(y) ? y : 0, x: Number.isFinite(x) ? x : 0, text });
    }
    items.sort((a, b) => (Math.abs(a.y - b.y) > 8 ? a.y - b.y : a.x - b.x));
    const lines = [];
    let currentY = null;
    for (const item of items) {
      if (currentY === null || Math.abs(item.y - currentY) > 8) {
        lines.push([item.text]);
        currentY = item.y;
      } else {
        lines[lines.length - 1].push(item.text);
      }
    }
    return lines.map(parts => parts.join(' '));
  }

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.flow = 'scrolled';
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const pages = Object.keys(zip.files).filter(name => /\.fpage$/i.test(name)).sort((a, b) => {
        const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
        const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
        return na - nb;
      });
      if (!pages.length) throw new Error('Invalid XPS document: no FixedPage entries found.');
      return Promise.all(pages.map(async (name, index) => {
        const file = zip.file(name);
        const xml = file ? await file.async('text') : '';
        const paragraphs = groupGlyphLines(xml);
        const images = [];
        for (const match of xml.matchAll(/\bImageSource="([^"]+)"/gi)) {
          const entryName = match[1].replace(/^\/+/, '');
          const ext = entryName.split('.').pop()?.toLowerCase();
          const mime = MIME_BY_EXT[ext];
          const imgFile = mime ? (zip.file(entryName) || zip.file(entryName.replace(/^Documents\/\d+\//i, ''))) : null;
          if (imgFile) images.push(`<img src="data:${mime};base64,${await imgFile.async('base64')}" alt="Page illustration">`);
        }
        return {
          id: `page-${index + 1}`,
          label: `Page ${index + 1}`,
          depth: 0,
          html: `<article class="xps-page"><h3>Page ${index + 1} of ${pages.length}</h3>${images.join('')}${paragraphs.map(line => `<p>${escape(line)}</p>`).join('')}</article>`
        };
      }));
    }
  }

  return { Adapter };
})();
