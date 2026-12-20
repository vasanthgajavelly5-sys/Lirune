'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PptxCanvas = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const EMU_PER_PT = 12700;
  const DEFAULT_SLIDE_W = 9144000;
  const DEFAULT_SLIDE_H = 6858000;

  const DEFAULT_THEME_COLORS = {
    dk1: '#000000',
    lt1: '#ffffff',
    dk2: '#1f497d',
    lt2: '#eeece1',
    accent1: '#4f81bd',
    accent2: '#c0504d',
    accent3: '#9bbb59',
    accent4: '#8064a2',
    accent5: '#4bacc6',
    accent6: '#f79646',
    hlink: '#0000ff',
    folHlink: '#800080',
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeXmlEntities(str) {
    return String(str || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
      });
  }

  function getAttr(tagOpen, attrName) {
    const re = new RegExp(`(?:^|\\s)${attrName}="([^"]*)"`, 'i');
    const m = tagOpen.match(re);
    return m ? decodeXmlEntities(m[1]) : null;
  }

  function findMatchingClose(xml, tagName, searchStart) {
    const openRe = new RegExp(`<${tagName}(?=[\\s>/])`, 'g');
    const closeTag = `</${tagName}>`;
    let depth = 1;
    let pos = searchStart;
    while (depth > 0 && pos < xml.length) {
      const nextClose = xml.indexOf(closeTag, pos);
      if (nextClose === -1) return -1;
      openRe.lastIndex = pos;
      let nextOpen = -1;
      let om;
      while ((om = openRe.exec(xml)) !== null) {
        if (om.index >= nextClose) break;
        const gt = xml.indexOf('>', om.index);
        if (gt === -1) break;
        if (xml[gt - 1] !== '/') {
          nextOpen = om.index;
          break;
        }
      }
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        pos = xml.indexOf('>', nextOpen) + 1;
      } else {
        depth--;
        if (depth === 0) return nextClose;
        pos = nextClose + closeTag.length;
      }
    }
    return -1;
  }

  function readDirectTag(xml, tagName) {
    const openRe = new RegExp(`<${tagName}(?=[\\s>/])[^>]*>`, 'i');
    const m = openRe.exec(xml);
    if (!m) return null;
    const openTag = m[0];
    if (openTag.endsWith('/>')) return { attrs: openTag, body: '', full: openTag };
    const start = m.index + openTag.length;
    const closeIdx = findMatchingClose(xml, tagName, start);
    if (closeIdx === -1) return null;
    return {
      attrs: openTag,
      body: xml.slice(start, closeIdx),
      full: xml.slice(m.index, closeIdx + `</${tagName}>`.length),
    };
  }

  function readAllTags(xml, tagName) {
    const out = [];
    const openRe = new RegExp(`<${tagName}(?=[\\s>/])[^>]*>`, 'g');
    let m;
    while ((m = openRe.exec(xml)) !== null) {
      const openTag = m[0];
      if (openTag.endsWith('/>')) {
        out.push({ attrs: openTag, body: '' });
        continue;
      }
      const start = m.index + openTag.length;
      const closeIdx = findMatchingClose(xml, tagName, start);
      if (closeIdx === -1) continue;
      out.push({ attrs: openTag, body: xml.slice(start, closeIdx) });
      openRe.lastIndex = closeIdx + `</${tagName}>`.length;
    }
    return out;
  }

  function readDirectTreeChildren(spTreeBody) {
    const items = [];
    const allowed = new Set(['p:sp', 'p:pic', 'p:graphicFrame', 'p:cxnSp', 'p:grpSp']);
    let pos = 0;
    while (pos < spTreeBody.length) {
      const lt = spTreeBody.indexOf('<', pos);
      if (lt === -1) break;
      const m = spTreeBody.slice(lt).match(/^<([a-z0-9_:-]+)(?=[\s>/])/i);
      if (!m) {
        pos = lt + 1;
        continue;
      }
      const tagName = m[1];
      const gt = spTreeBody.indexOf('>', lt);
      if (gt === -1) break;
      const openTag = spTreeBody.slice(lt, gt + 1);
      if (openTag.endsWith('/>')) {
        if (allowed.has(tagName)) items.push({ type: tagName, attrs: openTag, body: '' });
        pos = gt + 1;
        continue;
      }
      const closeIdx = findMatchingClose(spTreeBody, tagName, gt + 1);
      if (closeIdx === -1) {
        pos = gt + 1;
        continue;
      }
      const endPos = closeIdx + tagName.length + 3;
      if (allowed.has(tagName)) {
        items.push({ type: tagName, attrs: openTag, body: spTreeBody.slice(gt + 1, closeIdx) });
      }
      pos = endPos;
    }
    return items;
  }

  function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(n)));
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }

  function applyColorTransforms(rgb, innerXml) {
    let [r, g, b] = rgb;
    let alpha = 1;
    if (innerXml) {
      const tint = innerXml.match(/<a:tint\b[^>]*\bval="(\d+)"/i);
      if (tint) {
        const f = Number(tint[1]) / 100000;
        r = r + (255 - r) * (1 - f);
        g = g + (255 - g) * (1 - f);
        b = b + (255 - b) * (1 - f);
      }
      const shade = innerXml.match(/<a:shade\b[^>]*\bval="(\d+)"/i);
      if (shade) {
        const f = Number(shade[1]) / 100000;
        r *= f;
        g *= f;
        b *= f;
      }
      const lumMod = innerXml.match(/<a:lumMod\b[^>]*\bval="(\d+)"/i);
      const lumOff = innerXml.match(/<a:lumOff\b[^>]*\bval="(\d+)"/i);
      if (lumMod || lumOff) {
        const mod = lumMod ? Number(lumMod[1]) / 100000 : 1;
        const off = lumOff ? (Number(lumOff[1]) / 100000) * 255 : 0;
        r = r * mod + off;
        g = g * mod + off;
        b = b * mod + off;
      }
      const alphaM = innerXml.match(/<a:alpha\b[^>]*\bval="(\d+)"/i);
      if (alphaM) {
        alpha = Math.max(0, Math.min(1, Number(alphaM[1]) / 100000));
      }
    }
    const R = clampByte(r);
    const G = clampByte(g);
    const B = clampByte(b);
    if (alpha < 0.999) return `rgba(${R},${G},${B},${alpha.toFixed(3)})`;
    return `#${((1 << 24) + (R << 16) + (G << 8) + B).toString(16).slice(1)}`;
  }

  function parseThemeColors(themeXml) {
    const map = { ...DEFAULT_THEME_COLORS };
    if (themeXml) {
      const scheme = readDirectTag(themeXml, 'a:clrScheme');
      const scope = scheme ? scheme.body : themeXml;
      for (const key of Object.keys(DEFAULT_THEME_COLORS)) {
        const node = readDirectTag(scope, `a:${key}`);
        if (!node) continue;
        const srgb = node.body.match(/<a:srgbClr\b[^>]*\bval="([0-9a-fA-F]{6})"/i);
        const sys = node.body.match(/<a:sysClr\b[^>]*\blastClr="([0-9a-fA-F]{6})"/i);
        if (srgb) map[key] = `#${srgb[1].toLowerCase()}`;
        else if (sys) map[key] = `#${sys[1].toLowerCase()}`;
      }
    }
    map.tx1 = map.dk1;
    map.bg1 = map.lt1;
    map.tx2 = map.dk2;
    map.bg2 = map.lt2;
    return map;
  }

  function parseSlideSize(presXml) {
    const m = String(presXml || '').match(/<p:sldSz\b[^>]*>/i);
    if (!m) return { cx: DEFAULT_SLIDE_W, cy: DEFAULT_SLIDE_H };
    const cx = Number(getAttr(m[0], 'cx'));
    const cy = Number(getAttr(m[0], 'cy'));
    return {
      cx: Number.isFinite(cx) && cx > 0 ? cx : DEFAULT_SLIDE_W,
      cy: Number.isFinite(cy) && cy > 0 ? cy : DEFAULT_SLIDE_H,
    };
  }

  function resolveColor(xmlFragment, themeColors) {
    if (!xmlFragment) return null;
    const srgbTag = readDirectTag(xmlFragment, 'a:srgbClr');
    if (srgbTag) {
      const hex = getAttr(srgbTag.attrs, 'val');
      const rgb = hexToRgb(hex);
      return rgb ? applyColorTransforms(rgb, srgbTag.body) : null;
    }
    const schemeTag = readDirectTag(xmlFragment, 'a:schemeClr');
    if (schemeTag) {
      const key = getAttr(schemeTag.attrs, 'val');
      const mapped = (themeColors && themeColors[key]) || DEFAULT_THEME_COLORS[key];
      const rgb = hexToRgb(mapped);
      return rgb ? applyColorTransforms(rgb, schemeTag.body) : null;
    }
    const sysTag = readDirectTag(xmlFragment, 'a:sysClr');
    if (sysTag) {
      const hex = getAttr(sysTag.attrs, 'lastClr');
      const rgb = hexToRgb(hex);
      return rgb ? applyColorTransforms(rgb, sysTag.body) : null;
    }
    return null;
  }

  function resolveFillCss(spPrBody, styleBody, isTextBox, themeColors) {
    if (/<a:noFill\s*\/>|<a:noFill\b[^>]*><\/a:noFill>/i.test(spPrBody)) {
      return 'transparent';
    }
    const solid = readDirectTag(spPrBody, 'a:solidFill');
    if (solid) {
      const color = resolveColor(solid.body, themeColors);
      if (color) return color;
    }
    const grad = readDirectTag(spPrBody, 'a:gradFill');
    if (grad) {
      const stops = readAllTags(grad.body, 'a:gs')
        .map(gs => {
          const pos = Number(getAttr(gs.attrs, 'pos') || 0) / 1000;
          const clr = resolveColor(gs.body, themeColors);
          return clr ? `${clr} ${Math.max(0, Math.min(100, pos)).toFixed(1)}%` : null;
        })
        .filter(Boolean);
      if (stops.length >= 2) {
        const lin = grad.body.match(/<a:lin\b[^>]*\bang="(\d+)"/i);
        const deg = lin ? Math.round(Number(lin[1]) / 60000) + 90 : 180;
        return `linear-gradient(${deg}deg, ${stops.join(', ')})`;
      }
      if (stops.length === 1) return stops[0].split(' ')[0];
    }
    if (styleBody && !isTextBox) {
      const fillRef = readDirectTag(styleBody, 'a:fillRef');
      if (fillRef) {
        const idx = Number(getAttr(fillRef.attrs, 'idx') || 0);
        if (idx > 0) {
          const color = resolveColor(fillRef.body, themeColors);
          if (color) return color;
        }
      }
    }
    return 'transparent';
  }

  function resolveSlideBackground(slideXml, layoutXml, masterXml, themeColors) {
    for (const docXml of [slideXml, layoutXml, masterXml]) {
      if (!docXml) continue;
      const bg = readDirectTag(docXml, 'p:bg');
      if (!bg) continue;
      const bgPr = readDirectTag(bg.body, 'p:bgPr');
      if (bgPr) {
        const fill = resolveFillCss(bgPr.body, '', false, themeColors);
        if (fill && fill !== 'transparent') return fill;
      }
      const bgRef = readDirectTag(bg.body, 'p:bgRef');
      if (bgRef) {
        const clr = resolveColor(bgRef.body, themeColors);
        if (clr) return clr;
      }
    }
    return '#ffffff';
  }

  function resolveLineCss(spPrBody, styleBody, slideW, themeColors) {
    const ln = readDirectTag(spPrBody, 'a:ln');
    if (ln) {
      if (/<a:noFill\s*\/>/i.test(ln.body)) return null;
      const wEmu = Number(getAttr(ln.attrs, 'w') || EMU_PER_PT);
      const widthCqw = Math.max(0.06, (wEmu / slideW) * 100);
      const dashM = ln.body.match(/<a:prstDash\b[^>]*\bval="([^"]+)"/i);
      const dashVal = dashM ? dashM[1].toLowerCase() : 'solid';
      const styleWord = dashVal.includes('dot') ? 'dotted' : (dashVal.includes('dash') ? 'dashed' : 'solid');
      let color = resolveColor(ln.body, themeColors);
      if (!color && styleBody) {
        const lnRef = readDirectTag(styleBody, 'a:lnRef');
        if (lnRef && Number(getAttr(lnRef.attrs, 'idx') || 0) > 0) {
          color = resolveColor(lnRef.body, themeColors);
        }
      }
      if (!color) return null;
      return { widthCqw, styleWord, color };
    }
    if (styleBody) {
      const lnRef = readDirectTag(styleBody, 'a:lnRef');
      if (lnRef && Number(getAttr(lnRef.attrs, 'idx') || 0) > 0) {
        const color = resolveColor(lnRef.body, themeColors);
        if (color) return { widthCqw: (EMU_PER_PT / slideW) * 100, styleWord: 'solid', color };
      }
    }
    return null;
  }

  function parseTransform(xmlBody) {
    const xfrm = readDirectTag(xmlBody, 'a:xfrm');
    if (!xfrm) return null;
    const offM = xfrm.body.match(/<a:off\b[^>]*>/i);
    const extM = xfrm.body.match(/<a:ext\b[^>]*>/i);
    if (!offM || !extM) return null;
    const x = Number(getAttr(offM[0], 'x'));
    const y = Number(getAttr(offM[0], 'y'));
    const cx = Number(getAttr(extM[0], 'cx'));
    const cy = Number(getAttr(extM[0], 'cy'));
    if (![x, y, cx, cy].every(Number.isFinite)) return null;
    const chOffM = xfrm.body.match(/<a:chOff\b[^>]*>/i);
    const chExtM = xfrm.body.match(/<a:chExt\b[^>]*>/i);
    return {
      x,
      y,
      cx,
      cy,
      rot: Number(getAttr(xfrm.attrs, 'rot') || 0) / 60000,
      flipH: getAttr(xfrm.attrs, 'flipH') === '1',
      flipV: getAttr(xfrm.attrs, 'flipV') === '1',
      chX: chOffM ? Number(getAttr(chOffM[0], 'x') || 0) : 0,
      chY: chOffM ? Number(getAttr(chOffM[0], 'y') || 0) : 0,
      chCx: chExtM ? Number(getAttr(chExtM[0], 'cx') || cx) : cx,
      chCy: chExtM ? Number(getAttr(chExtM[0], 'cy') || cy) : cy,
    };
  }

  function transformBox(box, parentTransform) {
    if (!parentTransform) return box;
    const scaleX = parentTransform.chCx ? parentTransform.cx / parentTransform.chCx : 1;
    const scaleY = parentTransform.chCy ? parentTransform.cy / parentTransform.chCy : 1;
    return {
      ...box,
      x: parentTransform.x + (box.x - parentTransform.chX) * scaleX,
      y: parentTransform.y + (box.y - parentTransform.chY) * scaleY,
      cx: box.cx * scaleX,
      cy: box.cy * scaleY,
      rot: (box.rot || 0) + (parentTransform.rot || 0),
    };
  }

  function safeFontFamily(raw) {
    const clean = String(raw || '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
    if (!clean) return 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
    return `${clean},system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif`;
  }

  function renderRichTextHtml(txBody, slideW, styleBody, themeColors) {
    if (!txBody) return { bodyStyle: '', html: '' };
    const bodyPr = readDirectTag(txBody, 'a:bodyPr');
    const anchor = bodyPr ? getAttr(bodyPr.attrs, 'anchor') : 't';
    const wrap = bodyPr ? getAttr(bodyPr.attrs, 'wrap') : 'square';
    const lIns = bodyPr && getAttr(bodyPr.attrs, 'lIns') !== null ? Number(getAttr(bodyPr.attrs, 'lIns')) : 91440;
    const rIns = bodyPr && getAttr(bodyPr.attrs, 'rIns') !== null ? Number(getAttr(bodyPr.attrs, 'rIns')) : 91440;
    const tIns = bodyPr && getAttr(bodyPr.attrs, 'tIns') !== null ? Number(getAttr(bodyPr.attrs, 'tIns')) : 45720;
    const bIns = bodyPr && getAttr(bodyPr.attrs, 'bIns') !== null ? Number(getAttr(bodyPr.attrs, 'bIns')) : 45720;

    const justify = anchor === 'ctr' ? 'center' : (anchor === 'b' ? 'flex-end' : 'flex-start');
    const padT = ((tIns / slideW) * 100).toFixed(3);
    const padR = ((rIns / slideW) * 100).toFixed(3);
    const padB = ((bIns / slideW) * 100).toFixed(3);
    const padL = ((lIns / slideW) * 100).toFixed(3);
    const bodyStyle = `display:flex;flex-direction:column;justify-content:${justify};padding:${padT}cqw ${padR}cqw ${padB}cqw ${padL}cqw;${wrap === 'none' ? 'white-space:nowrap;' : ''}`;

    const slideWPt = slideW / EMU_PER_PT;
    const fontRef = styleBody ? readDirectTag(styleBody, 'a:fontRef') : null;
    const defaultFontColor = (fontRef && resolveColor(fontRef.body, themeColors)) || themeColors.dk1 || '#111827';

    const paragraphs = readAllTags(txBody, 'a:p');
    const pHtml = [];
    for (const p of paragraphs) {
      const pPr = readDirectTag(p.body, 'a:pPr');
      const algn = pPr ? getAttr(pPr.attrs, 'algn') : null;
      const textAlign = algn === 'ctr' ? 'center' : (algn === 'r' ? 'right' : (algn === 'just' ? 'justify' : 'left'));
      const marL = pPr && getAttr(pPr.attrs, 'marL') !== null ? (Number(getAttr(pPr.attrs, 'marL')) / slideW) * 100 : 0;
      const indent = pPr && getAttr(pPr.attrs, 'indent') !== null ? (Number(getAttr(pPr.attrs, 'indent')) / slideW) * 100 : 0;
      const pStyle = [
        `text-align:${textAlign}`,
        marL ? `margin-left:${marL.toFixed(3)}cqw` : '',
        indent ? `text-indent:${indent.toFixed(3)}cqw` : '',
      ].filter(Boolean).join(';');

      const buCharM = pPr && !/<a:buNone\s*\/>/i.test(pPr.body) ? pPr.body.match(/<a:buChar\b[^>]*\bchar="([^"]+)"/i) : null;
      const bulletHtml = buCharM ? `<span class="pptx-bullet">${escapeHtml(decodeXmlEntities(buCharM[1]))} </span>` : '';

      const defRPr = pPr ? readDirectTag(pPr.body, 'a:defRPr') : null;
      const defSz = defRPr && getAttr(defRPr.attrs, 'sz') ? Number(getAttr(defRPr.attrs, 'sz')) / 100 : 14;

      const pieces = [];
      const tokenRe = /<a:r(?=\s|>)[\s\S]*?<\/a:r>|<a:br\b[^>]*\/>|<a:br\b[^>]*><\/a:br>/gi;
      let tm;
      while ((tm = tokenRe.exec(p.body)) !== null) {
        const chunk = tm[0];
        if (/^<a:br/i.test(chunk)) {
          pieces.push('<br>');
          continue;
        }
        const tM = chunk.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/i);
        if (!tM) continue;
        const rawText = decodeXmlEntities(tM[1]);
        const rPr = readDirectTag(chunk, 'a:rPr');
        const szAttr = rPr ? getAttr(rPr.attrs, 'sz') : null;
        const ptSize = szAttr ? Number(szAttr) / 100 : defSz;
        const sizeCqw = ((ptSize / slideWPt) * 100).toFixed(3);
        const bold = rPr && getAttr(rPr.attrs, 'b') === '1';
        const italic = rPr && getAttr(rPr.attrs, 'i') === '1';
        const underline = rPr && getAttr(rPr.attrs, 'u') && getAttr(rPr.attrs, 'u') !== 'none';
        const strike = rPr && getAttr(rPr.attrs, 'strike') && getAttr(rPr.attrs, 'strike') !== 'noStrike';
        const runFill = rPr ? readDirectTag(rPr.body, 'a:solidFill') : null;
        const runColor = (runFill && resolveColor(runFill.body, themeColors)) || defaultFontColor;
        const latinM = rPr ? rPr.body.match(/<a:latin\b[^>]*\btypeface="([^"]+)"/i) : null;
        const fontFam = safeFontFamily(latinM ? latinM[1] : '');
        const decorations = [underline ? 'underline' : '', strike ? 'line-through' : ''].filter(Boolean).join(' ');
        const runStyle = [
          `font-size:${sizeCqw}cqw`,
          `color:${runColor}`,
          `font-family:${fontFam}`,
          bold ? 'font-weight:700' : 'font-weight:400',
          italic ? 'font-style:italic' : '',
          decorations ? `text-decoration:${decorations}` : '',
        ].filter(Boolean).join(';');
        const escaped = escapeHtml(rawText).replace(/\r?\n/g, '<br>');
        pieces.push(`<span class="pptx-run" style="${runStyle}">${escaped}</span>`);
      }

      if (!pieces.length) {
        const emptySz = ((defSz / slideWPt) * 100).toFixed(3);
        pHtml.push(`<div class="pptx-p pptx-p-empty" style="${pStyle};font-size:${emptySz}cqw"><br></div>`);
      } else {
        pHtml.push(`<div class="pptx-p" style="${pStyle}">${bulletHtml}${pieces.join('')}</div>`);
      }
    }
    return { bodyStyle, html: pHtml.join('') };
  }

  function renderTableIntoFrame(tblXml, boxStyle, slideW, themeColors) {
    const slideWPt = slideW / EMU_PER_PT;
    const rows = [];
    for (const tr of readAllTags(tblXml, 'a:tr')) {
      const cells = [];
      for (const tc of readAllTags(tr.body, 'a:tc')) {
        const tcPr = readDirectTag(tc.body, 'a:tcPr');
        const bg = tcPr ? resolveFillCss(tcPr.body, '', false, themeColors) : 'transparent';
        const tx = readDirectTag(tc.body, 'a:txBody');
        const rich = tx ? renderRichTextHtml(tx.body, slideW, '', themeColors) : { bodyStyle: '', html: '' };
        const cellStyle = [
          bg !== 'transparent' ? `background:${bg}` : '',
          `font-size:${((12 / slideWPt) * 100).toFixed(3)}cqw`,
        ].filter(Boolean).join(';');
        cells.push(`<td style="${cellStyle}">${rich.html}</td>`);
      }
      if (cells.length) rows.push(`<tr>${cells.join('')}</tr>`);
    }
    if (!rows.length) return '';
    return `<div class="pptx-shape pptx-table-frame" style="${boxStyle}"><table class="pptx-table"><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function renderTreeItems(items, slideW, slideH, slideImageMap, themeColors, parentTransform) {
    const html = [];
    for (const item of items) {
      if (item.type === 'p:grpSp') {
        const grpSpPr = readDirectTag(item.body, 'p:grpSpPr');
        const rawGrpXfrm = grpSpPr ? parseTransform(grpSpPr.body) : null;
        const grpXfrm = rawGrpXfrm ? transformBox(rawGrpXfrm, parentTransform) : parentTransform;
        const children = readDirectTreeChildren(item.body);
        html.push(...renderTreeItems(children, slideW, slideH, slideImageMap, themeColors, grpXfrm));
        continue;
      }

      if (item.type === 'p:graphicFrame') {
        const xfrm = parseTransform(item.body);
        const box = xfrm ? transformBox(xfrm, parentTransform) : null;
        const tbl = readDirectTag(item.body, 'a:tbl');
        if (box && tbl) {
          const left = ((box.x / slideW) * 100).toFixed(3);
          const top = ((box.y / slideH) * 100).toFixed(3);
          const width = ((box.cx / slideW) * 100).toFixed(3);
          const height = ((box.cy / slideH) * 100).toFixed(3);
          html.push(renderTableIntoFrame(tbl.body, `left:${left}%;top:${top}%;width:${width}%;height:${height}%;`, slideW, themeColors));
        }
        continue;
      }

      const spPr = readDirectTag(item.body, 'p:spPr');
      if (!spPr) continue;
      const rawBox = parseTransform(spPr.body);
      if (!rawBox) continue;
      const box = transformBox(rawBox, parentTransform);

      const left = ((box.x / slideW) * 100).toFixed(3);
      const top = ((box.y / slideH) * 100).toFixed(3);
      const width = ((box.cx / slideW) * 100).toFixed(3);
      const height = ((box.cy / slideH) * 100).toFixed(3);

      const rotTransforms = [];
      if (box.rot) rotTransforms.push(`rotate(${box.rot.toFixed(2)}deg)`);
      if (box.flipH) rotTransforms.push('scaleX(-1)');
      if (box.flipV) rotTransforms.push('scaleY(-1)');
      const transformCss = rotTransforms.length ? `transform:${rotTransforms.join(' ')};` : '';

      if (item.type === 'p:pic') {
        const blipM = item.body.match(/<a:blip\b[^>]*\br:embed="([^"]+)"/i);
        const src = blipM && slideImageMap ? slideImageMap[blipM[1]] : null;
        if (src) {
          const style = `left:${left}%;top:${top}%;width:${width}%;height:${height}%;${transformCss}`;
          html.push(`<div class="pptx-shape pptx-pic" style="${style}"><img class="pptx-img" src="${src}" alt=""></div>`);
        }
        continue;
      }

      const nvSpPr = readDirectTag(item.body, 'p:nvSpPr');
      const isTextBox = Boolean(nvSpPr && /txBox="1"/i.test(nvSpPr.body));
      const styleNode = readDirectTag(item.body, 'p:style');
      const styleBody = styleNode ? styleNode.body : '';

      const prstM = spPr.body.match(/<a:prstGeom\b[^>]*\bprst="([^"]+)"/i);
      const prst = prstM ? prstM[1] : 'rect';

      const line = resolveLineCss(spPr.body, styleBody, slideW, themeColors);
      if (item.type === 'p:cxnSp' || prst === 'line' || box.cx === 0 || box.cy === 0) {
        if (!line) continue;
        const borderProp = box.cy <= box.cx ? 'border-top' : 'border-left';
        const lineStyle = `left:${left}%;top:${top}%;width:${width}%;height:${height}%;${borderProp}:max(1px,${line.widthCqw.toFixed(3)}cqw) ${line.styleWord} ${line.color};${transformCss}`;
        html.push(`<div class="pptx-shape pptx-line" style="${lineStyle}"></div>`);
        continue;
      }

      const fill = resolveFillCss(spPr.body, styleBody, isTextBox, themeColors);
      let radiusCss = '';
      if (prst === 'ellipse') {
        radiusCss = 'border-radius:50%;';
      } else if (prst === 'roundRect') {
        const adjM = spPr.body.match(/<a:gd\b[^>]*\bname="adj"[^>]*\bfmla="val\s+(\d+)"/i);
        const adj = adjM ? Math.max(0, Math.min(50000, Number(adjM[1]))) : 16667;
        const radCqw = ((Math.min(box.cx, box.cy) * (adj / 100000)) / slideW) * 100;
        radiusCss = `border-radius:${radCqw.toFixed(3)}cqw;`;
      }

      const borderCss = line
        ? `border:max(1px,${line.widthCqw.toFixed(3)}cqw) ${line.styleWord} ${line.color};`
        : '';

      const txBody = readDirectTag(item.body, 'p:txBody');
      const rich = txBody ? renderRichTextHtml(txBody.body, slideW, styleBody, themeColors) : { bodyStyle: '', html: '' };
      const bgCss = fill !== 'transparent' ? `background:${fill};` : '';
      const hasVisualText = Boolean(rich.html && /class="pptx-run"/.test(rich.html));
      if (!bgCss && !borderCss && !hasVisualText) continue;

      const shapeStyle = `left:${left}%;top:${top}%;width:${width}%;height:${height}%;${bgCss}${borderCss}${radiusCss}${transformCss}${hasVisualText ? rich.bodyStyle : ''}`;
      html.push(`<div class="pptx-shape" style="${shapeStyle}">${hasVisualText ? rich.html : ''}</div>`);
    }
    return html;
  }

  function hasPositionedLayout(slideXml) {
    return /<p:(?:sp|pic|cxnSp|graphicFrame)\b/i.test(String(slideXml || '')) && /<a:xfrm\b/i.test(String(slideXml || ''));
  }

  function renderSlideHtml(options) {
    const {
      slideXml,
      slideSize,
      themeColors,
      slideImageMap = {},
      layoutXml = '',
      masterXml = '',
    } = options || {};

    if (!hasPositionedLayout(slideXml)) return null;
    const spTree = readDirectTag(slideXml, 'p:spTree');
    if (!spTree) return null;

    const slideW = (slideSize && slideSize.cx) || DEFAULT_SLIDE_W;
    const slideH = (slideSize && slideSize.cy) || DEFAULT_SLIDE_H;
    const bgCss = resolveSlideBackground(slideXml, layoutXml, masterXml, themeColors || DEFAULT_THEME_COLORS);
    const items = readDirectTreeChildren(spTree.body);
    const childrenHtml = renderTreeItems(items, slideW, slideH, slideImageMap, themeColors || DEFAULT_THEME_COLORS, null);

    const aspect = `${slideW} / ${slideH}`;
    return `<div class="pptx-stage" style="aspect-ratio:${aspect};background:${bgCss};">${childrenHtml.join('')}</div>`;
  }

  return {
    parseThemeColors,
    parseSlideSize,
    hasPositionedLayout,
    renderSlideHtml,
  };
});
