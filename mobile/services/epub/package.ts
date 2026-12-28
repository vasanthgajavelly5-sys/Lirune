/**
 * Lirune Reader Mobile — EPUB package document parsing
 *
 * Reads `META-INF/container.xml`, the OPF manifest, the spine, and the table of
 * contents (EPUB 3 `nav` first, EPUB 2 NCX second).
 *
 * This lives outside the React component for two reasons: the parsing is the part
 * that has to be exercised by the automated EPUB corpus harness, and the reader
 * needs spine-index → chapter-title resolution in more than one place.
 */

import type { EpubArchive } from './archive.ts';
import { resolveZipHref, resolveZipPath, normalizeEntryPath, archiveDirname } from './zipPaths.ts';
import { createSpineTarget, buildLogicalNavigationModel, type LogicalChapterInfo } from './navigation.ts';
import { scanTokens, parseAttributes, toPlainText, elementInner, findElementEnd } from './markup.ts';
import type { TOCItem } from '../../models/Book.ts';

export interface EpubManifestItem {
  id: string;
  href: string;
  mediaType: string;
  properties?: string;
  /** Archive path of the item. */
  path: string;
}

export interface EpubSpineItem {
  idref: string;
  /** Archive path of the content document. */
  path: string;
  linear: boolean;
}

export interface EpubPackage {
  opfPath: string;
  opfDir: string;
  manifest: Map<string, EpubManifestItem>;
  spine: EpubSpineItem[];
  /** Table of contents with hrefs rewritten to `spine:N[:anchor:x]` targets. */
  toc: TOCItem[];
  /** Chapter title per spine index, already resolved from nav/NCX/headings. */
  chapterTitles: string[];
  /** Logical reading unit and story chapter model per spine index. */
  logicalChapters: LogicalChapterInfo[];
  publicationTitle: string;
  coverPath: string | null;
  /** Full Dublin Core metadata, shared with import and with the Files screen. */
  metadata: OpfMetadata;
}

export interface OpfMetadata {
  title: string;
  /** Every `dc:creator`, in document order, already decoded. */
  authors: string[];
  description?: string;
  language?: string;
  publisher?: string;
  identifier?: string;
  date?: string;
  /** `calibre:series` / `belongs-to-collection` series name. */
  series?: string;
  /** Calibre reading order within the series, when present. */
  seriesIndex?: number;
  /** Subject/tag labels declared in OPF metadata. */
  subjects?: string[];
  /** Href of the manifest item marked as the cover, already archive-relative. */
  coverHref?: string;
}

/** Decodes CDATA wrappers and the XML entities a publisher can legally use. */
export function decodeXmlText(raw: string): string {
  // CDATA first: `toPlainText` sees `<![CDATA[…]]>` as a tag and would drop it.
  return toPlainText(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

function firstTagText(xml: string, tag: string): string {
  const pattern = new RegExp(`<(?:(?:\\w+):)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:\\w+):)?${tag}\\s*>`, 'i');
  const match = pattern.exec(xml);
  if (!match) return '';
  return decodeXmlText(match[1]).trim();
}

function allTagTexts(xml: string, tag: string): string[] {
  const pattern = new RegExp(`<(?:(?:\\w+):)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:\\w+):)?${tag}\\s*>`, 'gi');
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    const value = decodeXmlText(match[1]).trim();
    if (value) results.push(value);
  }
  return results;
}

/**
 * Reads the Dublin Core metadata out of an OPF document.
 *
 * Shared by the reader (which has the archive open), by import and by discovery
 * (which has two ZIP entries to hand), so the file list and the imported book can
 * never disagree about a title or an author.
 */
// OPF elements can use a namespace prefix as well as a default namespace.
export function normalizeOpfElements(xml: string): string {
  return xml.replace(/(<\/?)(?:[\w.-]+:)(package|metadata|manifest|item|spine|itemref|meta|guide|reference)(?=[\s/>])/gi, '$1$2');
}

export function parseOpfMetadata(opfXml: string, opfPath?: string): OpfMetadata {
  opfXml = normalizeOpfElements(opfXml);
  const metadataBlock = /<metadata\b[^>]*>([\s\S]*?)<\/metadata\s*>/i.exec(opfXml);
  const metadataXml = metadataBlock ? metadataBlock[1] : opfXml;
  const manifestBlock = /<manifest\b[^>]*>([\s\S]*?)<\/manifest\s*>/i.exec(opfXml);
  const manifestXml = manifestBlock ? manifestBlock[1] : '';
  const baseDir = opfPath && opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

  // EPUB 2 names the cover with <meta name="cover" content="id">; EPUB 3 marks the
  // manifest item with properties="cover-image".
  let coverHref: string | undefined;
  const coverMeta =
    /<meta\b[^>]*\bname\s*=\s*["']cover["'][^>]*\bcontent\s*=\s*["']([^"']+)["']/i.exec(metadataXml) ||
    /<meta\b[^>]*\bcontent\s*=\s*["']([^"']+)["'][^>]*\bname\s*=\s*["']cover["']/i.exec(metadataXml);
  if (coverMeta) {
    const itemPattern = new RegExp(
      `<item\\b[^>]*\\bid\\s*=\\s*["']${coverMeta[1].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`,
      'i'
    );
    const item = itemPattern.exec(manifestXml);
    const href = item ? parseAttributes(item[0]).find((a) => a.name === 'href')?.value : undefined;
    if (href) coverHref = resolveZipPath(baseDir, href);
  }
  if (!coverHref) {
    const propsItem = /<item\b[^>]*\bproperties\s*=\s*["'][^"']*cover-image[^"']*["'][^>]*>/i.exec(manifestXml);
    const href = propsItem ? parseAttributes(propsItem[0]).find((a) => a.name === 'href')?.value : undefined;
    if (href) coverHref = resolveZipPath(baseDir, href);
  }

  const seriesMetaTag = /<meta\b[^>]*\bname\s*=\s*["']calibre:series["'][^>]*>/i.exec(metadataXml);
  const calibreSeries = (seriesMetaTag ? attribute(seriesMetaTag[0], 'content') : null) || firstTagText(metadataXml, 'calibre:series');
  const seriesIndexTag = /<meta\b[^>]*\bname\s*=\s*["']calibre:series_index["'][^>]*>/i.exec(metadataXml);
  const seriesIndexContent = seriesIndexTag
    ? attribute(seriesIndexTag[0], 'content')
    : null;
  const seriesIndex = seriesIndexContent && Number.isFinite(Number(seriesIndexContent))
    ? Number(seriesIndexContent)
    : undefined;
  const belongsTo = /<belongs-to-collection\b[^>]*>([\s\S]*?)<\/belongs-to-collection\s*>/i.exec(metadataXml);
  const collectionName = belongsTo ? firstTagText(belongsTo[1], 'collection-name') : '';
  const subjects = [...new Set(allTagTexts(metadataXml, 'subject').map((s) => s.trim()).filter(Boolean))].slice(0, 50);

  return {
    title: firstTagText(metadataXml, 'title'),
    authors: allTagTexts(metadataXml, 'creator'),
    description: firstTagText(metadataXml, 'description') || undefined,
    language: firstTagText(metadataXml, 'language') || undefined,
    publisher: firstTagText(metadataXml, 'publisher') || undefined,
    identifier: firstTagText(metadataXml, 'identifier') || undefined,
    date: firstTagText(metadataXml, 'date') || undefined,
    series: calibreSeries || collectionName || undefined,
    seriesIndex,
    subjects: subjects.length > 0 ? subjects : undefined,
    coverHref,
  };
}

/** Attribute-order agnostic attribute reader for XML start tags. */
function attribute(raw: string, name: string): string | null {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(raw);
  if (!match) return null;
  return match[1] ?? match[2] ?? '';
}

function parseFullPath(containerXml: string): string | null {
  const rootFile = /<(?:[\w.-]+:)?rootfile\b([^>]*)>/i.exec(containerXml);
  if (rootFile) {
    const fullPath = attribute(rootFile[1], 'full-path');
    if (fullPath) return fullPath;
  }
  const legacy = /full-path\s*=\s*["']([^"']+)["']/i.exec(containerXml);
  return legacy ? legacy[1] : null;
}

function parseMetadataTitle(opfXml: string): string {
  const dcTitle = /<dc:title\b[^>]*>([\s\S]{0,300}?)<\/dc:title\s*>/i.exec(opfXml);
  if (dcTitle) {
    const text = toPlainText(dcTitle[1]);
    if (text) return text;
  }
  const legacy = /<title\b[^>]*>([\s\S]{0,300}?)<\/title\s*>/i.exec(opfXml);
  return legacy ? toPlainText(legacy[1]) : '';
}

/**
 * Resolves the cover image path from the OPF, using the same priority order as
 * MetadataExtractor so library cards and the in-reader cover always agree.
 *
 * Priority:
 *  1. EPUB 2 `<meta name="cover" content="id">` → manifest id lookup
 *  2. EPUB 3 `properties="cover-image"` manifest item
 *  3. Manifest item whose `id` is exactly "cover" (image media type)
 *  4. Any manifest image item whose id contains "cover"
 *  5. EPUB 2 `<guide><reference type="cover" href="..."/></guide>`
 *  6. Any image manifest item whose href contains "cover" or "titlepage"
 */
function resolveCover(
  opfXml: string,
  opfDir: string,
  manifest: Map<string, EpubManifestItem>
): string | null {
  // 1. EPUB 2 <meta name="cover" content="id">
  const metaCover = /<meta\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaCover.exec(opfXml)) !== null) {
    const name = attribute(match[1], 'name');
    if (name?.toLowerCase() !== 'cover') continue;
    const content = attribute(match[1], 'content');
    const item = content ? manifest.get(content) : undefined;
    if (item) return item.path;
    if (content) {
      const candidate = resolveZipPath(opfDir, content);
      if (candidate) return candidate;
    }
  }

  // 2. EPUB 3 properties="cover-image"
  for (const item of manifest.values()) {
    if (item.properties?.split(/\s+/).includes('cover-image')) return item.path;
  }

  // 3. Manifest item with id exactly "cover" (must be an image)
  const exactCover = manifest.get('cover');
  if (exactCover && /^image\//i.test(exactCover.mediaType)) return exactCover.path;

  // 4. Any image item whose id contains "cover"
  for (const [id, item] of manifest.entries()) {
    if (/\bcover\b/i.test(id) && /^image\//i.test(item.mediaType)) return item.path;
  }

  // 5. EPUB 2 guide <reference type="cover" ...>
  const guideRef = /<reference\b[^>]*\btype\s*=\s*["']cover["'][^>]*>/i.exec(opfXml);
  if (guideRef) {
    const href = attribute(guideRef[0], 'href');
    if (href) return resolveZipPath(opfDir, href.split('#')[0]);
  }

  // 6. Heuristic: image item with "cover" or "titlepage" in its href
  for (const item of manifest.values()) {
    if (/^image\//i.test(item.mediaType) && /cover|titlepage/i.test(item.href)) {
      return item.path;
    }
  }

  // 7. Fallback: first image item in the manifest (matches MetadataExtractor step F)
  for (const item of manifest.values()) {
    if (/^image\//i.test(item.mediaType) || /\.(jpe?g|png|webp|gif|svg)$/i.test(item.href)) {
      return item.path;
    }
  }

  return null;
}

interface NavEntry {
  label: string;
  /** Archive path of the target, already resolved against the nav document's directory. */
  path: string;
  /** Element id inside the target, when the href carried a `#fragment`. */
  fragment?: string;
  depth: number;
}

/**
 * EPUB 3 navigation document.
 *
 * Prefers the `epub:type="toc"` nav; falls back to the whole document, which is
 * what most EPUB 3 files use anyway. `<ol>` nesting is counted while walking so
 * a nested entry indents under its parent instead of flattening to the left.
 */
function parseNavDocument(navXhtml: string, navPath: string): NavEntry[] {
  const tokens = scanTokens(navXhtml);
  const tocNavs: number[] = [];
  const navs: number[] = [];
  tokens.forEach((token, index) => {
    if (token.lower !== 'nav' || token.closing) return;
    if (
      token.attrs.match(/\bepub:type\s*=\s*["']toc["']/i) ||
      token.attrs.match(/\brole\s*=\s*["']doc-toc["']/i)
    ) {
      tocNavs.push(index);
    } else {
      navs.push(index);
    }
  });

  const scopeIndexes = tocNavs.length > 0 ? tocNavs : navs;
  const entries: NavEntry[] = [];

  for (const scopeIndex of scopeIndexes) {
    const end = findElementEnd(tokens, scopeIndex);
    let olDepth = 0;
    for (let i = scopeIndex + 1; i < (end === -1 ? tokens.length : end); i++) {
      const token = tokens[i];
      if (token.lower === 'ol') {
        if (!token.closing && !token.selfClosing) olDepth++;
        else if (token.closing) olDepth = Math.max(0, olDepth - 1);
        continue;
      }
      if (token.lower !== 'a' || token.closing) continue;
      const href = parseAttributes(token.attrs).find((a) => a.name === 'href')?.value;
      if (!href) continue;
      const label = toPlainText(elementInner(navXhtml, tokens, i));
      if (!label) continue;
      const target = href.startsWith('#') ? { path: navPath, fragment: decodeXmlText(href.slice(1)) } : resolveZipHref(archiveDirname(navPath), decodeXmlText(href));
      if (!target.path) continue;
      entries.push({ label, path: target.path, fragment: target.fragment, depth: Math.max(0, olDepth - 1) });
    }
    if (entries.length > 0) break;
  }

  return entries;
}

/**
 * EPUB 2 NCX: nested `navPoint` elements, flattened in document order.
 *
 * `src` is relative to the directory holding the NCX (usually the same directory
 * as the OPF), never to the archive root — resolving it against the archive root
 * is why NCX entries in `OEBPS/toc.ncx` used to point at nothing.
 */
function parseNcxDocument(ncxXml: string, ncxPath: string): NavEntry[] {
  const tokens = scanTokens(ncxXml);
  const stack: { label?: string; src?: string; depth: number; order: number }[] = [];
  const ordered: { order: number; entry: NavEntry }[] = [];
  let order = 0;
  const local = (name: string) => name.split(':').pop();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const name = local(token.lower);
    if (name === 'navpoint') {
      if (token.closing) {
        const point = stack.pop();
        if (point?.label && point.src) {
          const src = decodeXmlText(point.src);
          const target = src.startsWith('#') ? { path: ncxPath, fragment: decodeXmlText(src.slice(1)) } : resolveZipHref(archiveDirname(ncxPath), src);
          if (target.path) ordered.push({ order: point.order, entry: { label: point.label, path: target.path, fragment: target.fragment, depth: point.depth } });
        }
      } else if (!token.selfClosing) {
        const point = { depth: stack.length, order: order++ };
        // Keep parent entries ahead of their children in document order.
        stack.push(point);
      }
    } else if (stack.length && !token.closing) {
      const point = stack[stack.length - 1];
      if (name === 'text' && !point.label) point.label = toPlainText(elementInner(ncxXml, tokens, i));
      if (name === 'content' && !point.src) point.src = parseAttributes(token.attrs).find(a => a.name === 'src')?.value || undefined;
    }
  }
  return ordered.sort((a, b) => a.order - b.order).map(item => item.entry);
}

/**
 * Reads the whole package structure for one archive.
 *
 * Every lookup goes through the archive's normalized index, so manifest hrefs
 * that disagree with the archive's own file names still resolve.
 */
export async function readEpubPackage(archive: EpubArchive): Promise<EpubPackage> {
  const containerXml = await archive.readText('META-INF/container.xml');
  if (!containerXml) throw new Error('Missing META-INF/container.xml in EPUB archive.');

  const opfPath = parseFullPath(containerXml) || 'OEBPS/content.opf';
  const rawOpfXml = await archive.readText(opfPath);
  const opfXml = rawOpfXml ? normalizeOpfElements(rawOpfXml) : null;
  if (!opfXml) throw new Error(`Missing OPF manifest at ${opfPath}`);

  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

  // Manifest
  const manifest = new Map<string, EpubManifestItem>();
  const itemTag = /<item\b([^>]*?)\/?>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemTag.exec(opfXml)) !== null) {
    const raw = itemMatch[1];
    const id = attribute(raw, 'id');
    const href = attribute(raw, 'href');
    if (!id || !href) continue;
    manifest.set(id, {
      id,
      href,
      mediaType: (attribute(raw, 'media-type') || 'application/xhtml+xml').toLowerCase(),
      properties: attribute(raw, 'properties') || undefined,
      path: resolveZipPath(opfDir, href),
    });
  }

  // Spine
  const spine: EpubSpineItem[] = [];
  const itemref = /<itemref\b([^>]*?)\/?>/gi;
  let itemrefMatch: RegExpExecArray | null;
  while ((itemrefMatch = itemref.exec(opfXml)) !== null) {
    const raw = itemrefMatch[1];
    const idref = attribute(raw, 'idref');
    if (!idref) continue;
    const item = manifest.get(idref);
    if (!item) continue;
    spine.push({
      idref,
      path: item.path,
      linear: (attribute(raw, 'linear') || 'yes').toLowerCase() !== 'no',
    });
  }

  // Only when a legacy/malformed OPF omits spine itemrefs altogether, fall back
  // to readable manifest HTML items in document order (preferring non-nav items).
  if (spine.length === 0) {
    const htmlItems = [...manifest.values()].filter(
      (item) =>
        item.mediaType.includes('xhtml') ||
        item.mediaType.includes('html') ||
        /\.(?:xhtml|html|htm)$/i.test(item.href)
    );
    const contentItems = htmlItems.filter((item) => !item.properties?.split(/\s+/).includes('nav'));
    const fallbackItems = contentItems.length > 0 ? contentItems : htmlItems;
    for (const item of fallbackItems) {
      spine.push({ idref: item.id, path: item.path, linear: true });
    }
  }

  if (spine.length === 0) {
    throw new Error('This EPUB publication contains no readable chapter items.');
  }

  // Match exact archive paths first. A unique basename is useful for publishers
  // whose navigation repeats a directory prefix. Ambiguous names never match.
  const spineIndexByPath = new Map<string, number>();
  const uniqueBasenames = new Map<string, number | null>();
  spine.forEach((item, index) => {
    const key = normalizeEntryPath(item.path);
    if (!spineIndexByPath.has(key)) spineIndexByPath.set(key, index);
    const name = key.split('/').pop() || '';
    uniqueBasenames.set(name, uniqueBasenames.has(name) ? null : index);
  });
  const spineIndexFor = (archivePath: string): number | null => {
    const key = normalizeEntryPath(archivePath);
    return spineIndexByPath.get(key) ?? uniqueBasenames.get(key.split('/').pop() || '') ?? null;
  };

  // Table of contents
  let entries: NavEntry[] = [];
  const navItem = [...manifest.values()].find(item => item.properties?.split(/\s+/).includes('nav'))
    || [...manifest.values()].find(item => /(?:nav|toc)\.xhtml$/i.test(item.href));
  if (navItem) {
    const navXhtml = await archive.readText(navItem.path);
    if (navXhtml) {
      entries = parseNavDocument(navXhtml, navItem.path);
    }
  }
  if (entries.length === 0) {
    const ncxItem = [...manifest.values()].find(
      (item) => item.mediaType === 'application/x-dtbncx+xml' || /\.ncx$/i.test(item.href)
    );
    if (ncxItem) {
      const ncxXml = await archive.readText(ncxItem.path);
      if (ncxXml) {
        entries = parseNcxDocument(ncxXml, ncxItem.path);
      }
    }
  }

  const toc: TOCItem[] = [];
  const chapterTitleByIndex = new Map<number, string>();
  entries.forEach((entry, order) => {
    // `entry.path` is already an archive path (resolved against the navigation
    // document for nav, against the NCX directory for NCX), so it must not be
    // resolved again.
    const index = spineIndexFor(entry.path);
    const id = `toc_${order}`;
    // An entry that does not land on a spine item (a standalone TOC page, an
    // external link) stays in the list — dropping it would hide real chapters —
    // but carries no target.
    const href = index === null ? undefined : createSpineTarget(index, entry.fragment);
    if (index !== null && !chapterTitleByIndex.has(index)) {
      // The book's own navigation metadata is the best chapter title there is.
      chapterTitleByIndex.set(index, entry.label);
    }
    toc.push({ id, label: entry.label, href, depth: entry.depth, ...(index === null ? { unavailable: true } : {}) });
  });

  /**
   * No nav match means the book never named this spine item. Returning '' instead
   * of `Chapter N` keeps a fabricated number out of the UI: the caller substitutes
   * the title resolved from the chapter document once it has been loaded, and only
   * falls back to a positional label when even that is empty.
   */
  const chapterTitles = spine.map((_, index) => chapterTitleByIndex.get(index) || '');
  const logicalChapters = buildLogicalNavigationModel(spine, chapterTitles);

  return {
    opfPath,
    opfDir,
    manifest,
    spine,
    toc,
    chapterTitles,
    logicalChapters,
    publicationTitle: parseMetadataTitle(opfXml),
    coverPath: resolveCover(opfXml, opfDir, manifest),
    metadata: parseOpfMetadata(opfXml, opfPath),
  };
}
