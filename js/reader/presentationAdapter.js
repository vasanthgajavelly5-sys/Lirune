/**
 * Lirune Reader - read-only presentation adapter.
 * Extracts slide order, text, and internal images from PPTX-family packages
 * and ODP without executing macros, relationships, or external resources.
 */
const PresentationAdapter = (() => {
  const MAX_SLIDES = 1000;
  const escape = value => Utils.escapeHTML(String(value ?? ''));
  const decode = value => Utils.decodeXmlEntities(value);

  function safeRasterMime(path) {
    const ext = String(path || '').split('.').pop()?.toLowerCase();
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' }[ext] || null;
  }

  function extractPptxParagraphs(xml) {
    const paragraphs = [...xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi)]
      .map(p => [...p[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)].map(t => decode(t[1])).join('').trim())
      .filter(Boolean);
    if (paragraphs.length) return paragraphs;
    return [...xml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)].map(m => decode(m[1]).trim()).filter(Boolean);
  }

  function normalizeZipPath(targetPath) {
    const parts = [];
    for (const part of String(targetPath || '').split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') parts.pop();
      else parts.push(part);
    }
    return parts.join('/');
  }

  function renderTablesHtml(xml, rowTag, cellTag, textTag) {
    const tables = [];
    for (const tableMatch of xml.matchAll(new RegExp(`<${rowTag === 'a:tr' ? 'a:tbl' : 'table:table'}\\b[^>]*>([\\s\\S]*?)<\\/${rowTag === 'a:tr' ? 'a:tbl' : 'table:table'}>`, 'gi'))) {
      const rows = [...tableMatch[1].matchAll(new RegExp(`<${rowTag}\\b[^>]*>([\\s\\S]*?)<\\/${rowTag}>`, 'gi'))].map(row => {
        const cells = [...row[1].matchAll(new RegExp(`<${cellTag}\\b[^>]*>([\\s\\S]*?)<\\/${cellTag}>`, 'gi'))].map(cell => {
          const text = [...cell[1].matchAll(new RegExp(`<${textTag}\\b[^>]*>([\\s\\S]*?)<\\/${textTag}>`, 'gi'))]
            .map(item => decode(Utils.stripTagsToText(item[1]))).filter(Boolean).join(' ');
          return `<td>${escape(text)}</td>`;
        });
        return cells.length ? `<tr>${cells.join('')}</tr>` : '';
      }).filter(Boolean);
      if (rows.length) tables.push(`<div class="expansion-table-wrap"><table class="expansion-table"><tbody>${rows.join('')}</tbody></table></div>`);
    }
    return tables.join('');
  }

  async function parsePptx(zip) {
    const rels = zip.file('ppt/_rels/presentation.xml.rels');
    const presentation = zip.file('ppt/presentation.xml');
    if (!presentation) throw new Error('Invalid presentation: missing presentation.xml.');
    const presXml = await presentation.async('text');
    const relsXml = rels ? await rels.async('text') : '';
    const relMap = {};
    for (const relTag of relsXml.matchAll(/<Relationship\b[^>]*>/gi)) {
      const idM = relTag[0].match(/\bId="([^"]+)"/i);
      const tgtM = relTag[0].match(/\bTarget="([^"]+)"/i);
      if (!idM || !tgtM) continue;
      const target = tgtM[1].startsWith('/') ? tgtM[1].slice(1) : `ppt/${tgtM[1]}`;
      relMap[idM[1]] = normalizeZipPath(target);
    }
    const canvas = typeof PptxCanvas !== 'undefined' ? PptxCanvas : null;
    const themeFile = zip.file('ppt/theme/theme1.xml');
    const themeColors = canvas && themeFile ? canvas.parseThemeColors(await themeFile.async('text')) : null;
    const slideSize = canvas ? canvas.parseSlideSize(presXml) : null;
    const ids = [...presXml.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/gi)].map(match => match[1]);
    const slides = [];
    for (let index = 0; index < Math.min(ids.length, MAX_SLIDES); index++) {
      const path = relMap[ids[index]];
      const file = path && zip.file(path);
      if (!file) continue;
      const xml = await file.async('text');
      const tablesHtml = renderTablesHtml(xml, 'a:tr', 'a:tc', 'a:t');
      const xmlWithoutTables = xml.replace(/<a:tbl\b[\s\S]*?<\/a:tbl>/gi, '');
      const text = extractPptxParagraphs(xmlWithoutTables);
      const images = [];
      const slideImageMap = {};
      let layoutPath = '';
      let notesText = [];
      const slideDir = path.replace(/[^/]+$/, '');
      const slideRels = zip.file(path.replace(/([^/]+)$/, '_rels/$1.rels'));
      if (slideRels) {
        for (const relTag of (await slideRels.async('text')).matchAll(/<Relationship\b[^>]*>/gi)) {
          const idM = relTag[0].match(/\bId="([^"]+)"/i);
          const tgtM = relTag[0].match(/\bTarget="([^"]+)"/i);
          if (!tgtM) continue;
          const target = tgtM[1];
          if (/^(https?:|data:|\/\/)/i.test(target)) continue;
          const resolved = normalizeZipPath(target.startsWith('/') ? target.slice(1) : `${slideDir}${target}`);
          if (/slideLayouts\/slideLayout/i.test(resolved)) {
            layoutPath = resolved;
            continue;
          }
          if (/notesSlides\/notesSlide/i.test(resolved)) {
            const notesFile = zip.file(resolved);
            if (notesFile) {
              const notesXml = await notesFile.async('text');
              notesText = [...notesXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)]
                .map(item => decode(item[1]).trim()).filter(v => v && !/^\d+$/.test(v));
            }
            continue;
          }
          const media = zip.file(resolved) || zip.file(`ppt/media/${target.split('/').pop()}`);
          const mime = media && safeRasterMime(media.name);
          if (mime) {
            const dataUri = `data:${mime};base64,${(await media.async('base64')).replace(/\s+/g, '')}`;
            images.push(dataUri);
            if (idM) slideImageMap[idM[1]] = dataUri;
          }
        }
      }
      let layoutXml = '';
      let masterXml = '';
      if (canvas && layoutPath && zip.file(layoutPath)) {
        layoutXml = await zip.file(layoutPath).async('text');
        const layoutRels = zip.file(layoutPath.replace(/([^/]+)$/, '_rels/$1.rels'));
        if (layoutRels) {
          const mRel = (await layoutRels.async('text')).match(/\bTarget="([^"]*slideMaster[^"]*)"/i);
          if (mRel) {
            const masterPath = normalizeZipPath(mRel[1].startsWith('/') ? mRel[1].slice(1) : `${layoutPath.replace(/[^/]+$/, '')}${mRel[1]}`);
            if (zip.file(masterPath)) masterXml = await zip.file(masterPath).async('text');
          }
        }
      }
      const notesHtml = notesText.length ? `<div class="slide-notes"><strong>Speaker Notes:</strong> ${escape(notesText.join(' '))}</div>` : '';
      const heading = text[0] ? `Slide ${index + 1}: ${text[0].slice(0, 60)}` : `Slide ${index + 1}`;
      const stageHtml = canvas ? canvas.renderSlideHtml({ slideXml: xml, slideSize, themeColors, slideImageMap, layoutXml, masterXml }) : null;
      slides.push({
        label: heading,
        html: stageHtml
          ? `<section class="presentation-slide presentation-slide-canvas"><div class="pptx-slide-caption">Slide ${index + 1}</div>${stageHtml}${notesHtml}</section>`
          : `<section class="presentation-slide"><h3>Slide ${index + 1}</h3>${text.map(value => `<p>${escape(value)}</p>`).join('')}${tablesHtml}${images.map(src => `<img src="${src}" alt="Slide image">`).join('')}${notesHtml}</section>`
      });
    }
    if (!slides.length) throw new Error('This presentation contains no readable slides.');
    return slides;
  }

  async function parseOdp(zip) {
    const file = zip.file('content.xml');
    if (!file) throw new Error('Invalid ODP: missing content.xml.');
    const pictureMap = new Map();
    for (const picPath of Object.keys(zip.files).filter(name => /^Pictures\//i.test(name) && !zip.files[name].dir)) {
      const mime = safeRasterMime(picPath);
      if (mime) pictureMap.set(picPath, `data:${mime};base64,${(await zip.files[picPath].async('base64')).replace(/\s+/g, '')}`);
    }
    const xml = await file.async('text');
    const slides = [];
    for (const match of xml.matchAll(/<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/gi)) {
      if (slides.length >= MAX_SLIDES) break;
      const body = match[1];
      const notesMatch = body.match(/<presentation:notes\b[^>]*>([\s\S]*?)<\/presentation:notes>/i);
      const slideMain = notesMatch ? body.replace(notesMatch[0], '') : body;
      const tablesHtml = renderTablesHtml(slideMain, 'table:table-row', 'table:table-cell', 'text:p');
      const mainWithoutTables = slideMain.replace(/<table:table\b[\s\S]*?<\/table:table>/gi, '');
      const text = [...mainWithoutTables.matchAll(/<text:(?:h|p)\b[^>]*>([\s\S]*?)<\/text:(?:h|p)>/gi)]
        .map(item => decode(Utils.stripTagsToText(item[1]))).filter(Boolean);
      const images = [...slideMain.matchAll(/<draw:image\b[^>]*\bxlink:href="([^"]+)"/gi)]
        .map(img => pictureMap.get(normalizeZipPath(img[1])))
        .filter(Boolean);
      const notes = notesMatch
        ? [...notesMatch[1].matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi)].map(n => decode(Utils.stripTagsToText(n[1]))).filter(Boolean)
        : [];
      const notesHtml = notes.length ? `<aside class="slide-notes"><strong>Speaker Notes:</strong> ${escape(notes.join(' '))}</aside>` : '';
      const heading = text[0] ? `Slide ${slides.length + 1}: ${text[0].slice(0, 60)}` : `Slide ${slides.length + 1}`;
      slides.push({
        label: heading,
        html: `<section class="presentation-slide"><h3>Slide ${slides.length + 1}</h3>${text.map(value => `<p>${escape(value)}</p>`).join('')}${tablesHtml}${images.map(src => `<img src="${src}" alt="Slide image">`).join('')}${notesHtml}</section>`
      });
    }
    if (!slides.length) throw new Error('This presentation contains no readable slides.');
    return slides;
  }

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.format = record.format;
      this.flow = 'scrolled';
      this.capabilities = { ...this.capabilities, paginate: false };
    }

    _mount() {
      super._mount();
      this.viewport?.classList.add('is-presentation-deck');
    }

    _applyTypography() {
      super._applyTypography();
      this.element?.style.setProperty('--pptx-zoom', String((Number(this.zoom) || 100) / 100));
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (bytes.length > 64 * 1024 * 1024) throw new Error('This presentation exceeds the safe 64 MB limit.');
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const slides = this.format === 'odp' ? await parseOdp(zip) : await parsePptx(zip);
      return slides.map((slide, index) => ({ id: `slide-${index + 1}`, label: slide.label, depth: 0, html: slide.html }));
    }
  }

  return { Adapter };
})();
