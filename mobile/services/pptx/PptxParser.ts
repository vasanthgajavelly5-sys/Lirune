/**
 * Lirune Reader Mobile — Pure TypeScript PPTX (PowerPoint Open XML) Parser
 * Unpacks ECMA-376 PPTX ZIP structure, extracts slide order, text, and images.
 * Models the existing DocxParser.ts pattern exactly.
 * Zero new dependencies — uses bundled jszip.
 *
 * Security:
 * - Only reads declared ZIP entries; no path traversal.
 * - All text is HTML-escaped before embedding.
 * - Images are embedded as data URLs from verified ZIP entries only.
 * - Macro/VBA entries (ppt/vbaProject.bin) are ignored and never executed.
 * - External relationships (non-data URLs, http:// etc.) are stripped.
 */

import JSZip from 'jszip';
import { validateZipArchive } from '../security/archiveBudget.ts';
import { escapeHtml, decodeXmlEntities } from '../security/sanitizeHtml.ts';
import PptxCanvas from '../../../shared/pptxCanvas.js';

export interface PptxMetadata {
  title: string;
  author: string;
  description?: string;
  slideCount: number;
}

export interface PptxSlide {
  index: number;
  /** Rendered safe HTML snippet for this slide */
  html: string;
}

export interface ParsedPptx {
  metadata: PptxMetadata;
  slides: PptxSlide[];
  /** All slides concatenated — used as combined reader HTML */
  html: string;
}

function extractTextRuns(xml: string): string {
  // Collect text from <a:t> (DrawingML text) and <a:r><a:t> run elements
  const runs: string[] = [];
  const tRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi;
  let m: RegExpExecArray | null;
  while ((m = tRegex.exec(xml)) !== null) {
    const text = decodeXmlEntities(m[1]);
    if (text.trim()) runs.push(text.trim());
  }
  return runs.join(' ');
}

export class PptxParser {
  static async parse(buffer: ArrayBuffer | Uint8Array | string): Promise<ParsedPptx> {
    const zip =
      typeof buffer === 'string'
        ? await JSZip.loadAsync(buffer, { base64: true })
        : await JSZip.loadAsync(buffer);
    validateZipArchive(zip);

    // 1. Metadata from docProps/core.xml
    let title = 'Untitled Presentation';
    let author = 'Unknown Author';
    let description: string | undefined;

    const coreFile = zip.file('docProps/core.xml');
    if (coreFile) {
      const coreXml = await coreFile.async('text');
      const titleMatch = coreXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
      if (titleMatch?.[1]?.trim()) title = titleMatch[1].trim();

      const creatorMatch = coreXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
      if (creatorMatch?.[1]?.trim()) author = creatorMatch[1].trim();

      const descMatch = coreXml.match(/<dc:description[^>]*>([\s\S]*?)<\/dc:description>/i);
      if (descMatch?.[1]?.trim()) description = descMatch[1].trim();
    }

    // 2. Slide order from ppt/presentation.xml
    const presFile = zip.file('ppt/presentation.xml');
    if (!presFile) throw new Error('Invalid PPTX: missing ppt/presentation.xml');

    const presXml = await presFile.async('text');
    const themeFile = zip.file('ppt/theme/theme1.xml');
    const themeColors = themeFile ? PptxCanvas.parseThemeColors(await themeFile.async('text')) : undefined;
    const slideSize = PptxCanvas.parseSlideSize(presXml);

    // Extract slide IDs in order: <p:sldIdLst><p:sldId id="..." r:id="rId2"/></p:sldIdLst>
    const rIds: string[] = [];
    const sldIdRegex = /<p:sldId\b[^>]*\br:id="([^"]+)"[^>]*>/gi;
    let sldIdMatch: RegExpExecArray | null;
    while ((sldIdMatch = sldIdRegex.exec(presXml)) !== null) {
      rIds.push(sldIdMatch[1]);
    }

    // 3. Resolve rIds → slide paths via ppt/_rels/presentation.xml.rels
    const relsFile = zip.file('ppt/_rels/presentation.xml.rels');
    const slidePathMap: Record<string, string> = {};
    if (relsFile) {
      const relsXml = await relsFile.async('text');
      const relRegex = /<Relationship\b[^>]*>/gi;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const idM = relMatch[0].match(/\bId="([^"]+)"/i);
        const tgtM = relMatch[0].match(/\bTarget="([^"]+)"/i);
        if (!idM || !tgtM) continue;
        // Target is relative to ppt/ — normalize
        const target = tgtM[1].startsWith('/')
          ? tgtM[1].slice(1)
          : `ppt/${tgtM[1]}`;
        slidePathMap[idM[1]] = normalizeZipPath(target);
      }
    }

    const slidePaths = rIds
      .map(id => slidePathMap[id])
      .filter(Boolean) as string[];

    // If we could not resolve via presentation.xml.rels, fall back to listing slide files
    if (slidePaths.length === 0) {
      const allKeys = Object.keys(zip.files);
      const fallback = allKeys
        .filter(k => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort((a, b) => {
          const na = parseInt(a.match(/\d+/)?.[0] ?? '0');
          const nb = parseInt(b.match(/\d+/)?.[0] ?? '0');
          return na - nb;
        });
      slidePaths.push(...fallback);
    }

    // 4. Parse each slide
    const slides: PptxSlide[] = [];

    for (let i = 0; i < slidePaths.length; i++) {
      const slidePath = slidePaths[i];
      const slideFile = zip.file(slidePath);
      if (!slideFile) continue;

      const slideXml = await slideFile.async('text');
      const slideIndex = i + 1;
      const htmlParts: string[] = [
        `<div class="lirune-slide" data-slide="${slideIndex}">`,
        `<div class="lirune-slide-number">Slide ${slideIndex}</div>`,
      ];

      // Build image map for this slide via _rels/slide{N}.xml.rels
      const slideRelPath = slidePath.replace(
        /slides\/slide(\d+)\.xml/,
        'slides/_rels/slide$1.xml.rels'
      );
      const slideRelsFile = zip.file(slideRelPath);
      const slideImageMap: Record<string, string> = {};
      let layoutPath = '';
      let notesText: string[] = [];
      if (slideRelsFile) {
        const relsXml = await slideRelsFile.async('text');
        const relRegex = /<Relationship\b[^>]*>/gi;
        let rm: RegExpExecArray | null;
        while ((rm = relRegex.exec(relsXml)) !== null) {
          const idM = rm[0].match(/\bId="([^"]+)"/i);
          const tgtM = rm[0].match(/\bTarget="([^"]+)"/i);
          if (!tgtM) continue;
          const target = tgtM[1];
          // Only embed internal media entries
          if (!target.startsWith('http') && !target.startsWith('//')) {
            const mediaPath = target.startsWith('/')
              ? target.slice(1)
              : normalizeZipPath(slidePath.replace(/[^/]+$/, '') + target);
            if (/slideLayouts\/slideLayout/i.test(mediaPath)) {
              layoutPath = mediaPath;
              continue;
            }
            if (/notesSlides\/notesSlide/i.test(mediaPath)) {
              const notesFile = zip.file(mediaPath);
              if (notesFile) {
                const notesXml = await notesFile.async('text');
                notesText = [...notesXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)]
                  .map((m) => decodeXmlEntities(m[1]).trim())
                  .filter((v) => v && !/^\d+$/.test(v));
              }
              continue;
            }
            const mediaFile = zip.file(mediaPath);
            if (mediaFile && idM) {
              const ext = mediaPath.split('.').pop()?.toLowerCase() ?? '';
              const mimeMap: Record<string, string> = {
                png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
                gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
                svg: 'image/svg+xml', avif: 'image/avif',
              };
              const mime = mimeMap[ext];
              if (mime) {
                try {
                  const b64 = (await mediaFile.async('base64')).replace(/\s+/g, '');
                  slideImageMap[idM[1]] = `data:${mime};base64,${b64}`;
                } catch {
                  // skip
                }
              }
            }
          }
        }
      }

      let layoutXml = '';
      let masterXml = '';
      if (layoutPath) {
        const layoutFile = zip.file(layoutPath);
        if (layoutFile) {
          layoutXml = await layoutFile.async('text');
          const layoutRelsFile = zip.file(layoutPath.replace(/([^/]+)$/, '_rels/$1.rels'));
          if (layoutRelsFile) {
            const mRel = (await layoutRelsFile.async('text')).match(/\bTarget="([^"]*slideMaster[^"]*)"/i);
            if (mRel) {
              const masterPath = normalizeZipPath(
                mRel[1].startsWith('/')
                  ? mRel[1].slice(1)
                  : `${layoutPath.replace(/[^/]+$/, '')}${mRel[1]}`
              );
              const masterFile = zip.file(masterPath);
              if (masterFile) masterXml = await masterFile.async('text');
            }
          }
        }
      }

      const stageHtml = PptxCanvas.renderSlideHtml({
        slideXml,
        slideSize,
        themeColors,
        slideImageMap,
        layoutXml,
        masterXml,
      });

      if (stageHtml) {
        htmlParts.length = 0;
        htmlParts.push(
          `<div class="lirune-slide lirune-slide-canvas" data-slide="${slideIndex}">`,
          `<div class="lirune-slide-caption">Slide ${slideIndex}</div>`,
          stageHtml
        );
        if (notesText.length) {
          htmlParts.push(`<aside class="lirune-slide-notes"><strong>Speaker Notes:</strong> ${escapeHtml(notesText.join(' '))}</aside>`);
        }
        htmlParts.push('</div>');
        slides.push({ index: slideIndex, html: htmlParts.join('\n') });
        continue;
      }

      // Extract structured tables <a:tbl> before paragraphs
      for (const tblMatch of slideXml.matchAll(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/gi)) {
        const rowsHtml: string[] = [];
        for (const rowMatch of tblMatch[1].matchAll(/<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/gi)) {
          const cellsHtml: string[] = [];
          for (const cellMatch of rowMatch[1].matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/gi)) {
            const cellText = extractTextRuns(cellMatch[1]);
            cellsHtml.push(`<td>${escapeHtml(cellText)}</td>`);
          }
          if (cellsHtml.length) rowsHtml.push(`<tr>${cellsHtml.join('')}</tr>`);
        }
        if (rowsHtml.length) {
          htmlParts.push(`<table class="lirune-slide-table"><tbody>${rowsHtml.join('')}</tbody></table>`);
        }
      }

      const slideWithoutTables = slideXml.replace(/<a:tbl\b[\s\S]*?<\/a:tbl>/gi, '');
      // Extract paragraphs <a:p> → title/body text
      const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi;
      let pm: RegExpExecArray | null;
      let isFirst = true;
      while ((pm = pRegex.exec(slideWithoutTables)) !== null) {
        const text = extractTextRuns(pm[1]);
        if (!text) continue;
        if (isFirst) {
          htmlParts.push(`<h3 class="lirune-slide-title">${escapeHtml(text)}</h3>`);
          isFirst = false;
        } else {
          htmlParts.push(`<p class="lirune-slide-text">${escapeHtml(text)}</p>`);
        }
      }

      // Embedded images: <p:blipFill><a:blip r:embed="rIdN"/>
      const blipRegex = /<a:blip\b[^>]*\br:embed="([^"]+)"[^>]*>/gi;
      let blipMatch: RegExpExecArray | null;
      while ((blipMatch = blipRegex.exec(slideXml)) !== null) {
        const src = slideImageMap[blipMatch[1]];
        if (src) {
          htmlParts.push(
            `<img class="lirune-slide-image" src="${src}" alt="" loading="lazy" />`
          );
        }
      }
      if (notesText.length) {
        htmlParts.push(`<aside class="lirune-slide-notes"><strong>Speaker Notes:</strong> ${escapeHtml(notesText.join(' '))}</aside>`);
      }

      htmlParts.push('</div>');
      slides.push({ index: slideIndex, html: htmlParts.join('\n') });
    }

    const html = slides.map(s => s.html).join('\n');

    return {
      metadata: { title, author, description, slideCount: slides.length },
      slides,
      html,
    };
  }
}

function normalizeZipPath(path: string): string {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}
