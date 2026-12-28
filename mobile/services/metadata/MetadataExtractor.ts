/**
 * Lirune Reader Mobile — Format-Specific Metadata Extractor
 * Extracts title, author, description, and cover image for EPUB, PDF, TXT, HTML, FB2, CBZ.
 */

import JSZip from 'jszip';
import * as FileSystem from 'expo-file-system/legacy';
import { BookFormat } from '@/models/Book';
import { COVERS_DIR, fileStorage } from '@/services/storage/FileStorage';
import { nativeStorage } from '@/services/storage/NativeStorageBridge';
import { resolveZipPath } from '@/services/epub/zipPaths';
import { normalizeOpfElements, parseOpfMetadata } from '@/services/epub/package';
import { MobiParser } from '@/services/mobi/MobiParser';
import { DocxParser } from '@/services/docx/DocxParser';
import { OdtParser } from '@/services/odt/OdtParser';
import { RtfParser } from '@/services/rtf/RtfParser';
import { DocParser } from '@/services/doc/DocParser';
import { ChmParser } from '@/services/chm/ChmParser';
import { DjvuParser } from '@/services/djvu/DjvuParser';
import { readArchiveEntries } from '@/services/archive/LibArchive';
import { TarExtractor } from '@/services/archive/TarExtractor';
import { logger } from '@/utils/logger';
import { validateZipArchive } from '../security/archiveBudget.ts';

const TAG = 'MetadataExtractor';

export interface ExtractedMetadata {
  title: string;
  author: string;
  description?: string;
  coverUrl?: string;
  coverColor: string;
  chapterCount?: number;
  metadata?: Record<string, unknown>;
}

// Harmonious palette colors for cover fallbacks (Lirune design language)
const PALETTE_COLORS = [
  '#2C2D35',
  '#352B3C',
  '#22323D',
  '#2A362E',
  '#382E26',
  '#33242B',
  '#252E38',
  '#3A3050',
];

export function getCoverColorForTitle(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash << 5) - hash + title.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % PALETTE_COLORS.length;
  return PALETTE_COLORS[index];
}

/**
 * Decodes a base64 range read back into text.
 *
 * A range read is a byte range, so it can start mid-character in a UTF-8
 * sequence; the replacement character from that split byte is stripped so a
 * `/Title (…)` value is not polluted by it.
 */
function base64ToText(base64: string): string {
  try {
    const raw = atob(base64);
    let binary = '';
    for (let i = 0; i < raw.length; i++) binary += raw.charCodeAt(i);
    // A range read can start mid-character; drop the replacement character that
    // the split byte decodes to.
    const SPLIT_CHAR = String.fromCharCode(0xfffd);
    return binary.split(SPLIT_CHAR).join('');
  } catch {
    return '';
  }
}

/**
 * Reads a string out of the PDF Info dictionary.
 *
 * Handles both encodings a producer may use: PDFDocEncoding/PDF literal strings
 * with escapes, and UTF-16BE with a byte-order mark.
 */
function readPdfInfoString(window: string, key: string): string | undefined {
  const literal = new RegExp(`/${key}\\s*\\(((?:\\\\.|[^\\\\()])*)\\)`).exec(window);
  const hex = new RegExp(`/${key}\\s*<([0-9A-Fa-f\\s]+)>`).exec(window);
  let value: string | undefined;

  if (hex && hex[1]) {
    const bytes: number[] = [];
    const digits = hex[1].replace(/\s+/g, '');
    for (let i = 0; i + 1 < digits.length; i += 2) bytes.push(parseInt(digits.substr(i, 2), 16));
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      // UTF-16BE with a BOM.
      let text = '';
      for (let i = 2; i + 1 < bytes.length; i += 2) text += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      value = text;
    } else {
      value = String.fromCharCode(...bytes.slice(0, 512));
    }
  } else if (literal && literal[1] !== undefined) {
    value = literal[1]
      .replace(/\\([nrtbf()\\])/g, (_, c: string) =>
        c === 'n' ? '\n' : c === 'r' ? '\r' : c === 't' ? '\t' : c === 'b' || c === 'f' ? '' : c
      )
      .replace(/\\([0-7]{1,3})/g, (_, oct: string) => String.fromCharCode(parseInt(oct, 8)));
  }

  const cleaned = (value || '').trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

export function cleanTitleFromFilename(fileName: string): string {  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  // Replace underscores and extra dashes
  return withoutExt.replace(/[_-]+/g, ' ').trim() || 'Untitled Book';
}


function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function stripTagsSafely(input: string): string {
  let text = String(input || '');
  let prev: string;
  do {
    prev = text;
    text = text
      .replace(/<style\b[\s\S]*?<\/style\b[^>]*>/gi, ' ')
      .replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
  } while (text !== prev);
  return text.replace(/[<>]/g, ' ');
}

function decodeXmlBasic(str: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
  return String(str || '').replace(/&(amp|lt|gt|quot|apos|#39|#x([0-9a-fA-F]+)|#(\d+));/g, (entity, key: string, hex?: string, dec?: string) => {
    if (key in named) return named[key];
    const cp = hex ? parseInt(hex, 16) : parseInt(dec || '', 10);
    return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : entity;
  });
}

function readComicInfoTag(xml: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}\\s*>`, 'i').exec(xml);
  if (!match) return undefined;
  const value = decodeXmlBasic(stripTagsSafely(match[1])).trim();
  return value || undefined;
}

function stripMarkupLines(html: string): string[] {
  const text = decodeXmlBasic(
    stripTagsSafely(
      String(html || '')
        .replace(/<\/(p|div|h[1-6]|li|tr|br|section)\s*>/gi, '\n')
        .replace(/<br\b[^>]*\/?>/gi, '\n')
    )
  );
  return text.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function formatPreviewText(lines: string[], maxLines = 10, maxChars = 420): string | undefined {
  const cleaned = lines
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, maxLines);
  if (cleaned.length === 0) return undefined;
  const joined = cleaned.join('\n').slice(0, maxChars).trim();
  return joined || undefined;
}

export class MetadataExtractor {
  /**
   * Main metadata extraction entry point for all supported formats.
   */
  static async extract(
    filePath: string,
    format: BookFormat,
    originalName: string,
    fileId: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    const coverColor = getCoverColorForTitle(fallbackTitle);

    try {
      switch (format) {
        case 'epub':
          return await this.extractEpub(filePath, originalName, fileId, coverColor);
        case 'fb2':
          return await this.extractFb2(filePath, originalName, fileId, coverColor);
        case 'cbz':
          return await this.extractCbz(filePath, originalName, fileId, coverColor);
        case 'cbr':
          return await this.extractCbr(filePath, originalName, fileId, coverColor);
        case 'cbt':
          return await this.extractCbt(filePath, originalName, fileId, coverColor);
        case 'cb7':
          return await this.extractCbr(filePath, originalName, fileId, coverColor);
        case 'jpg':
        case 'png':
        case 'webp':
        case 'gif':
        case 'bmp':
        case 'heic':
        case 'heif':
        case 'tiff':
        case 'avif':
        case 'svg':
          return await this.extractImage(filePath, originalName, fileId, coverColor);
        case 'html':
        case 'mht':
        case 'mhtml':
          return await this.extractHtml(filePath, originalName, coverColor);
        case 'txt':
        case 'log':
          return await this.extractTxt(filePath, format, originalName, coverColor);
        case 'md':
          return await this.extractMarkdown(filePath, originalName, coverColor);
        case 'json':
        case 'xml':
        case 'yaml':
        case 'yml':
          return await this.extractStructuredText(filePath, format, originalName, coverColor);
        case 'csv':
        case 'tsv':
        case 'xlsx':
        case 'xlsm':
        case 'xltx':
        case 'xltm':
        case 'ods':
          return await this.extractSpreadsheet(filePath, format, originalName, fileId, coverColor);
        case 'pptx':
        case 'pptm':
        case 'ppsx':
        case 'ppsm':
        case 'potx':
        case 'potm':
        case 'odp':
          return await this.extractPresentation(filePath, format, originalName, fileId, coverColor);
        case 'eml':
        case 'mbox':
        case 'vcf':
        case 'ics':
          return await this.extractMailOrCard(filePath, format, originalName, coverColor);
        case 'xps':
        case 'oxps':
          return await this.extractXps(filePath, originalName, coverColor);
        case 'pdf':
          return await this.extractPdf(filePath, originalName, fileId, coverColor);
        case 'mobi':
        case 'azw':
        case 'azw3':
          return await this.extractMobi(filePath, originalName, fileId, coverColor);
        case 'docx':
          return await this.extractDocx(filePath, originalName, fileId, coverColor);
        case 'odt':
          return await this.extractOdt(filePath, originalName, fileId, coverColor);
        case 'rtf':
          return await this.extractRtf(filePath, originalName, coverColor);
        case 'doc':
          return await this.extractDoc(filePath, originalName, coverColor);
        case 'chm':
          return await this.extractChm(filePath, originalName, coverColor);
        case 'djvu':
          return await this.extractDjvu(filePath, originalName, coverColor);
        default:
          return {
            title: fallbackTitle,
            author: 'Unknown Author',
            coverColor,
          };
      }
    } catch (err) {
      logger.warn(TAG, `Metadata extraction failed for ${originalName}, using fallback`, err);
      return {
        title: fallbackTitle,
        author: 'Unknown Author',
        coverColor,
      };
    }
  }

  // ================= EPUB =================
  private static async extractEpub(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      // Bytes, not base64: the whole publication was being held as a base64
      // string plus its decoded copy, which is what made importing a large EPUB
      // look like a hang.
      const bytes = await fileStorage.readAsArrayBuffer(filePath);
      const zip = await JSZip.loadAsync(bytes);
      validateZipArchive(zip);

      // 1. Read container.xml to find OPF file path
      const containerFile = zip.file('META-INF/container.xml');
      if (!containerFile) {
        return { title: fallbackTitle, author: 'Unknown Author', coverColor };
      }

      const containerXml = await containerFile.async('text');
      const opfPathMatch = containerXml.match(/full-path=["']([^"']+)["']/i);
      const opfPath = opfPathMatch ? opfPathMatch[1] : 'OEBPS/content.opf';

      // 2. Read OPF
      const opfFile = zip.file(opfPath);
      if (!opfFile) {
        return { title: fallbackTitle, author: 'Unknown Author', coverColor };
      }

      const rawOpfXml = await opfFile.async('text');
      // Normalize prefixed tags (<ns0:item>, <ns0:meta>, etc.) so all EPUB cover strategies match.
      const opfXml = normalizeOpfElements(rawOpfXml);

      // Title, every author, description and the rest of the Dublin Core set come
      // from the shared parser, so an imported book can never disagree with what
      // the Files screen showed before the import. The regexes this replaces broke
      // on CDATA, nested tags and `&amp;`, and stopped at the first creator.
      const opfMetadata = parseOpfMetadata(opfXml, opfPath);
      const title = opfMetadata.title || fallbackTitle;
      const author = opfMetadata.authors.length > 0 ? opfMetadata.authors.join(', ') : 'Unknown Author';
      const description = opfMetadata.description;

      // Count chapters/items in spine
      const spineItems = opfXml.match(/<itemref\b[^>]*>/gi) || [];
      const chapterCount = spineItems.length;

      // Parse all manifest items (agnostic to attribute order)
      interface ManifestItem {
        id: string;
        href: string;
        mediaType: string;
        properties?: string;
      }
      const manifest: ManifestItem[] = [];
      const itemTagRegex = /<item\b([^>]+)\/?>/gi;
      let itemTagMatch;
      while ((itemTagMatch = itemTagRegex.exec(opfXml)) !== null) {
        const rawAttrs = itemTagMatch[1];
        const idMatch = rawAttrs.match(/\bid=["']([^"']+)["']/i);
        const hrefMatch = rawAttrs.match(/\bhref=["']([^"']+)["']/i);
        const mediaTypeMatch = rawAttrs.match(/\bmedia-type=["']([^"']+)["']/i);
        const propMatch = rawAttrs.match(/\bproperties=["']([^"']+)["']/i);
        if (idMatch && hrefMatch) {
          manifest.push({
            id: idMatch[1],
            href: hrefMatch[1],
            mediaType: mediaTypeMatch ? mediaTypeMatch[1] : '',
            properties: propMatch ? propMatch[1] : undefined,
          });
        }
      }

      // 3. Find cover image
      let coverUrl: string | undefined;
      const opfDir = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/') + 1) : '';
      let coverHref: string | null = null;

      // A. Check for <meta name="cover" content="..."/> OR <meta content="..." name="cover"/>
      const metaCoverMatch =
        opfXml.match(/<meta\b[^>]*\bname=["']cover["'][^>]*\bcontent=["']([^"']+)["']/i) ||
        opfXml.match(/<meta\b[^>]*\bcontent=["']([^"']+)["'][^>]*\bname=["']cover["']/i);
      const coverManifestId = metaCoverMatch ? metaCoverMatch[1] : null;

      if (coverManifestId) {
        const item = manifest.find((m) => m.id === coverManifestId);
        if (item) coverHref = item.href;
      }

      // B. EPUB 3 cover-image property
      if (!coverHref) {
        const item = manifest.find((m) => m.properties && m.properties.toLowerCase().includes('cover-image'));
        if (item) coverHref = item.href;
      }

      // C. Manifest item with id "cover" or "cover-image" (or containing "cover")
      if (!coverHref) {
        const item = manifest.find((m) => {
          const idLower = m.id.toLowerCase();
          return idLower === 'cover' || idLower === 'cover-image' || idLower === 'cover_image';
        }) || manifest.find((m) => {
          const mt = (m.mediaType || '').toLowerCase();
          const h = m.href.toLowerCase();
          return m.id.toLowerCase().includes('cover') && (mt.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(h));
        });
        if (item) coverHref = item.href;
      }

      // D. Check <guide><reference type="cover" href="..."/></guide>
      if (!coverHref) {
        const guideCoverMatch =
          opfXml.match(/<reference\b[^>]*\btype=["']cover["'][^>]*\bhref=["']([^"']+)["']/i) ||
          opfXml.match(/<reference\b[^>]*\bhref=["']([^"']+)["'][^>]*\btype=["']cover["']/i);
        if (guideCoverMatch) {
          const refHref = guideCoverMatch[1];
          if (/\.(jpg|jpeg|png|webp|gif|svg)$/i.test(refHref)) {
            coverHref = refHref;
          } else {
            // It references a cover XHTML document. Try to find the image inside it
            const coverDocPath = resolveZipPath(opfDir, refHref);
            const coverDocFile =
              zip.file(coverDocPath) ||
              Object.values(zip.files).find((f) => f.name.toLowerCase() === coverDocPath.toLowerCase());
            if (coverDocFile) {
              const coverDocHtml = await coverDocFile.async('text');
              const docImgMatch = coverDocHtml.match(/<(?:img|image)\b[^>]*\b(?:src|xlink:href|href)=["']([^"']+)["']/i);
              if (docImgMatch) {
                const docDir = coverDocPath.includes('/') ? coverDocPath.substring(0, coverDocPath.lastIndexOf('/') + 1) : '';
                coverHref = resolveZipPath(docDir, docImgMatch[1]);
              }
            }
          }
        }
      }

      // E. Manifest item with href containing "cover" or "titlepage" or "front"
      if (!coverHref) {
        const item = manifest.find((m) => {
          const h = m.href.toLowerCase();
          const mt = (m.mediaType || '').toLowerCase();
          return (
            (mt.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(h)) &&
            (h.includes('cover') || h.includes('titlepage') || h.includes('jacket') || h.includes('front'))
          );
        });
        if (item) coverHref = item.href;
      }

      // F. Fallback: first image item in the manifest
      if (!coverHref) {
        const firstImg = manifest.find((m) => {
          const mt = (m.mediaType || '').toLowerCase();
          const h = m.href.toLowerCase();
          return mt.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(h);
        });
        if (firstImg) coverHref = firstImg.href;
      }

      if (coverHref) {
        const resolvedPath = coverHref.startsWith('/')
          ? coverHref.slice(1)
          : (coverHref.includes('/') && opfDir && coverHref.startsWith(opfDir))
            ? resolveZipPath('', coverHref)
            : resolveZipPath(opfDir, coverHref);

        const decodedPath = (() => {
          try {
            return decodeURIComponent(resolvedPath);
          } catch {
            return resolvedPath;
          }
        })();

        const coverEntry =
          zip.file(resolvedPath) ||
          zip.file(decodedPath) ||
          Object.values(zip.files).find(
            (f) =>
              f.name.toLowerCase() === resolvedPath.toLowerCase() ||
              f.name.toLowerCase() === decodedPath.toLowerCase() ||
              f.name.toLowerCase().endsWith(resolvedPath.toLowerCase()) ||
              f.name.toLowerCase().endsWith(decodedPath.toLowerCase())
          );

        if (coverEntry) {
          const coverBase64 = await coverEntry.async('base64');
          const ext = (resolvedPath.split('.').pop() || 'jpg').toLowerCase();
          coverUrl = await fileStorage.saveCoverImage(fileId, coverBase64, ext);
        }
      }

      return {
        title,
        author,
        description,
        coverUrl,
        coverColor: getCoverColorForTitle(title),
        chapterCount,
        metadata: {
          language: opfMetadata.language,
          publisher: opfMetadata.publisher,
          publishedDate: opfMetadata.date,
          identifier: opfMetadata.identifier,
          series: opfMetadata.series,
          seriesIndex: opfMetadata.seriesIndex,
          ...(opfMetadata.subjects?.length ? { tags: opfMetadata.subjects } : {}),
          authors: opfMetadata.authors,
        },
      };
    } catch (err) {
      logger.warn(TAG, `EPUB metadata extraction error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Unknown Author', coverColor };
    }
  }

  // ================= FB2 =================
  private static async extractFb2(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const xml = await fileStorage.readAsString(filePath);

      // Title
      const titleMatch = xml.match(/<book-title[^>]*>([^<]+)<\/book-title>/i);
      const title = titleMatch ? titleMatch[1].trim() : fallbackTitle;

      // Author (first-name + last-name)
      const firstNameMatch = xml.match(/<first-name[^>]*>([^<]+)<\/first-name>/i);
      const lastNameMatch = xml.match(/<last-name[^>]*>([^<]+)<\/last-name>/i);
      const author = [firstNameMatch?.[1], lastNameMatch?.[1]].filter(Boolean).join(' ') || 'Unknown Author';

      // Annotation
      const annotMatch = xml.match(/<annotation[^>]*>([\s\S]*?)<\/annotation>/i);
      let description: string | undefined;
      if (annotMatch) {
        description = stripTagsSafely(annotMatch[1]).trim();
      }

      // Cover image binary
      let coverUrl: string | undefined;
      const coverpageMatch = xml.match(/<coverpage>[\s\S]*?<image[^>]+href=["']#?([^"']+)["']/i);
      if (coverpageMatch) {
        const coverId = coverpageMatch[1];
        const binaryRegex = new RegExp(`<binary[^>]+id=["']${coverId}["'][^>]*>([\\s\\S]*?)<\\/binary>`, 'i');
        const binaryMatch = xml.match(binaryRegex);
        if (binaryMatch) {
          const base64Data = binaryMatch[1].replace(/\s+/g, '');
          coverUrl = await fileStorage.saveCoverImage(fileId, base64Data, 'jpg');
        }
      }

      // Count sections
      const sections = xml.match(/<section\b[^>]*>/gi) || [];

      return {
        title,
        author,
        description,
        coverUrl,
        coverColor: getCoverColorForTitle(title),
        chapterCount: sections.length || 1,
      };
    } catch (err) {
      logger.warn(TAG, `FB2 metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Unknown Author', coverColor };
    }
  }

  // ================= CBZ =================
  private static async extractCbz(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const zip = await JSZip.loadAsync(buffer);
      validateZipArchive(zip);

      const comicInfoFile = Object.keys(zip.files).find((name) => /(^|\/)ComicInfo\.xml$/i.test(name));
      const comicInfo = comicInfoFile ? await zip.file(comicInfoFile)?.async('text') : undefined;
      const info = comicInfo || '';
      const title = readComicInfoTag(info, 'Title') || fallbackTitle;
      const author = readComicInfoTag(info, 'Writer') || readComicInfoTag(info, 'Author') || 'Comic Archive';
      const series = readComicInfoTag(info, 'Series');
      const seriesNumber = readComicInfoTag(info, 'Number');
      const publisher = readComicInfoTag(info, 'Publisher');
      const year = readComicInfoTag(info, 'Year');
      const genre = readComicInfoTag(info, 'Genre');
      const rawTags = readComicInfoTag(info, 'Tags');
      const combinedTags = [...new Set(
        [...(rawTags ? rawTags.split(/[,;]+/) : []), ...(genre ? genre.split(/[,;]+/) : [])]
          .map((t) => t.trim())
          .filter(Boolean)
      )].slice(0, 50);
      const seriesIndex = seriesNumber && Number.isFinite(Number(seriesNumber)) ? Number(seriesNumber) : undefined;

      const imageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
      const imageFiles = Object.keys(zip.files)
        .filter((name) => {
          const ext = name.split('.').pop()?.toLowerCase();
          return ext && imageExtensions.includes(ext) && !zip.files[name].dir;
        })
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

      let coverUrl: string | undefined;
      if (imageFiles.length > 0) {
        const firstImage = zip.file(imageFiles[0]);
        if (firstImage) {
          const coverBase64 = await firstImage.async('base64');
          const ext = imageFiles[0].split('.').pop() || 'jpg';
          coverUrl = await fileStorage.saveCoverImage(fileId, coverBase64, ext);
        }
      }

      return {
        title,
        author,
        coverUrl,
        coverColor: getCoverColorForTitle(title),
        chapterCount: imageFiles.length,
        metadata: {
          ...(series ? { series } : {}),
          ...(seriesNumber ? { seriesNumber } : {}),
          ...(seriesIndex !== undefined ? { seriesIndex } : {}),
          ...(publisher ? { publisher } : {}),
          ...(year ? { year } : {}),
          ...(genre ? { genre } : {}),
          ...(combinedTags.length > 0 ? { tags: combinedTags } : {}),
        },
      };
    } catch (err) {
      logger.warn(TAG, `CBZ metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Comic Archive', coverColor };
    }
  }

  // ================= HTML / MHT =================
  private static async extractHtml(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const text = await fileStorage.readRangeAsString(filePath, 0, 32 * 1024);
      const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : fallbackTitle;

      const authorMatch = text.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i);
      const author = authorMatch ? authorMatch[1].trim() : 'Unknown Author';

      const headings = text.match(/<h[1-3]\b[^>]*>/gi) || [];
      const previewText = formatPreviewText(stripMarkupLines(text));

      return {
        title,
        author,
        coverColor: getCoverColorForTitle(title),
        chapterCount: headings.length || 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch {
      return { title: fallbackTitle, author: 'Unknown Author', coverColor };
    }
  }

  // ================= IMAGE =================
  private static async extractImage(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const title = cleanTitleFromFilename(originalName);
    let coverUrl: string | undefined;
    try {
      await fileStorage.ensureDirectories();
      if (COVERS_DIR) {
        const targetPath = `${COVERS_DIR}${fileId}.jpg`;
        const ok = await nativeStorage.createThumbnail(filePath, targetPath, 600);
        if (ok) coverUrl = targetPath;
      }
    } catch (err) {
      logger.warn(TAG, `Image thumbnail extraction failed for ${originalName}`, err);
    }
    return {
      title,
      author: 'Image',
      coverUrl,
      coverColor: getCoverColorForTitle(title),
      chapterCount: 1,
    };
  }

  // ================= TXT / LOG =================
  private static async extractTxt(
    filePath: string,
    format: BookFormat,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const head = await fileStorage.readRangeAsString(filePath, 0, 4096);
      const rawLines = head.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const firstLine = rawLines[0];
      const title = firstLine && firstLine.length < 80 ? firstLine : fallbackTitle;
      const previewText = formatPreviewText(rawLines);

      return {
        title,
        author: format === 'log' ? 'Log File' : 'Plain Text',
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: format === 'log' ? 'code' : 'document' } : undefined,
      };
    } catch {
      return { title: fallbackTitle, author: 'Plain Text', coverColor };
    }
  }

  // ================= MARKDOWN =================
  private static async extractMarkdown(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const raw = (await fileStorage.readRangeAsString(filePath, 0, 16 * 1024)).replace(/\r\n?/g, '\n');
      let body = raw.trimStart();
      let fmTitle: string | undefined;
      let fmAuthor: string | undefined;
      if (body.startsWith('---')) {
        const endIdx = body.indexOf('\n---', 3);
        if (endIdx !== -1) {
          const fm = body.slice(3, endIdx);
          fmTitle = fm.match(/^title\s*:\s*["']?(.+?)["']?$/im)?.[1]?.trim();
          fmAuthor = fm.match(/^author\s*:\s*["']?(.+?)["']?$/im)?.[1]?.trim();
          body = body.slice(endIdx + 4);
        }
      }
      const headings = body.match(/^#{1,6}\s+.+$/gm) || [];
      const firstHeading = headings[0]?.replace(/^#{1,6}\s+/, '').trim();
      const title = fmTitle || firstHeading || fallbackTitle;
      const cleanedLines = body
        .split('\n')
        .map((line) =>
          line
            .replace(/^#{1,6}\s+/, '')
            .replace(/^>\s?/, '')
            .replace(/^[-*+]\s+/, '• ')
            .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/[`*_~]/g, '')
            .trim()
        );
      const previewText = formatPreviewText(cleanedLines);
      return {
        title,
        author: fmAuthor || 'Markdown Document',
        coverColor: getCoverColorForTitle(title),
        chapterCount: headings.length || 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch {
      return { title: fallbackTitle, author: 'Markdown Document', coverColor };
    }
  }

  // ================= JSON / XML / YAML =================
  private static async extractStructuredText(
    filePath: string,
    format: BookFormat,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const title = cleanTitleFromFilename(originalName);
    try {
      const raw = await fileStorage.readRangeAsString(filePath, 0, 128 * 1024);
      let formatted = raw;
      if (format === 'json') {
        try {
          formatted = JSON.stringify(JSON.parse(raw), null, 2);
        } catch {
          formatted = raw.replace(/,"/g, ',\n  "').replace(/\{/g, '{\n  ');
        }
      } else if (format === 'xml') {
        formatted = raw.replace(/>\s*</g, '>\n<');
      }
      const previewText = formatPreviewText(formatted.split(/\r?\n/), 11, 420);
      return {
        title,
        author: `${format.toUpperCase()} Document`,
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: 'code' } : undefined,
      };
    } catch {
      return { title, author: `${format.toUpperCase()} Document`, coverColor };
    }
  }

  // ================= SPREADSHEET (XLSX / ODS / CSV / TSV) =================
  private static async extractSpreadsheet(
    filePath: string,
    format: BookFormat,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const title = cleanTitleFromFilename(originalName);
    try {
      if (format === 'csv' || format === 'tsv') {
        const text = await fileStorage.readRangeAsString(filePath, 0, 16 * 1024);
        const delimiter = format === 'tsv' ? '\t' : (text.includes(';') && !text.includes(',') ? ';' : ',');
        const rows = text
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0)
          .slice(0, 9)
          .map((row) => row.split(delimiter).slice(0, 4).map((c) => c.replace(/^"|"$/g, '').trim()).join(' · '));
        const previewText = formatPreviewText(rows);
        return {
          title,
          author: `${format.toUpperCase()} Spreadsheet`,
          coverColor: getCoverColorForTitle(title),
          chapterCount: 1,
          metadata: previewText ? { previewText, previewKind: 'sheet' } : undefined,
        };
      }

      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const zip = await JSZip.loadAsync(buffer);
      validateZipArchive(zip);
      let coverUrl: string | undefined;
      for (const candidate of ['docProps/thumbnail.jpeg', 'docProps/thumbnail.jpg', 'docProps/thumbnail.png', 'Thumbnails/thumbnail.png']) {
        const entry = zip.file(candidate);
        if (entry) {
          const b64 = await entry.async('base64');
          coverUrl = await fileStorage.saveCoverImage(fileId, b64, candidate.endsWith('.png') ? 'png' : 'jpg');
          break;
        }
      }
      const lines: string[] = [];
      let sheetCount = 1;
      if (format === 'ods') {
        const content = await zip.file('content.xml')?.async('text');
        if (content) {
          const tables = [...content.matchAll(/<table:table\b[^>]*\btable:name="([^"]+)"[^>]*>([\s\S]*?)<\/table:table>/gi)];
          sheetCount = tables.length || 1;
          if (tables[0]) {
            lines.push(`Sheet: ${decodeXmlBasic(tables[0][1])}`);
            for (const rm of [...tables[0][2].matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/gi)].slice(0, 7)) {
              const cells = [...rm[1].matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi)]
                .map((m) => decodeXmlBasic(stripTagsSafely(m[1])).trim())
                .filter(Boolean)
                .slice(0, 4);
              if (cells.length) lines.push(cells.join(' · '));
            }
          }
        }
      } else {
        const shared: string[] = [];
        const ssXml = await zip.file('xl/sharedStrings.xml')?.async('text');
        if (ssXml) {
          for (const si of ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)) {
            shared.push([...si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)].map((m) => decodeXmlBasic(m[1])).join(''));
            if (shared.length >= 1000) break;
          }
        }
        const sheetFiles = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n)).sort();
        sheetCount = sheetFiles.length || 1;
        if (sheetFiles[0]) {
          const sXml = await zip.file(sheetFiles[0])?.async('text');
          if (sXml) {
            for (const rm of [...sXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)].slice(0, 8)) {
              const cells: string[] = [];
              for (const cm of rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
                const v = cm[2].match(/<v>([\s\S]*?)<\/v>/i)?.[1];
                const t = cm[2].match(/<t\b[^>]*>([\s\S]*?)<\/t>/i)?.[1];
                let txt = t !== undefined ? decodeXmlBasic(t) : decodeXmlBasic(v || '');
                if (cm[1].includes('t="s"') && v !== undefined) txt = shared[Number(v)] || '';
                if (txt.trim()) cells.push(txt.trim());
                if (cells.length >= 4) break;
              }
              if (cells.length) lines.push(cells.join(' · '));
            }
          }
        }
      }
      const previewText = formatPreviewText(lines);
      return {
        title,
        author: 'Spreadsheet',
        coverUrl,
        coverColor: getCoverColorForTitle(title),
        chapterCount: sheetCount,
        metadata: previewText ? { previewText, previewKind: 'sheet' } : undefined,
      };
    } catch {
      return { title, author: 'Spreadsheet', coverColor };
    }
  }

  // ================= PRESENTATION (PPTX / ODP) =================
  private static async extractPresentation(
    filePath: string,
    format: BookFormat,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const title = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const zip = await JSZip.loadAsync(buffer);
      validateZipArchive(zip);
      let coverUrl: string | undefined;
      for (const candidate of ['docProps/thumbnail.jpeg', 'docProps/thumbnail.jpg', 'docProps/thumbnail.png', 'Thumbnails/thumbnail.png']) {
        const entry = zip.file(candidate);
        if (entry) {
          const b64 = await entry.async('base64');
          coverUrl = await fileStorage.saveCoverImage(fileId, b64, candidate.endsWith('.png') ? 'png' : 'jpg');
          break;
        }
      }
      const lines: string[] = [];
      let slideCount = 1;
      if (format === 'odp') {
        const xml = await zip.file('content.xml')?.async('text');
        if (xml) {
          const pages = [...xml.matchAll(/<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/gi)];
          slideCount = pages.length || 1;
          if (pages[0]) {
            lines.push(...stripMarkupLines(pages[0][1]));
          }
        }
      } else {
        const slides = Object.keys(zip.files)
          .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
          .sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
        slideCount = slides.length || 1;
        if (slides[0]) {
          const xml = await zip.file(slides[0])?.async('text');
          if (xml) {
            for (const p of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi)) {
              const t = [...p[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)].map((m) => decodeXmlBasic(m[1])).join('').trim();
              if (t) lines.push(t);
              if (lines.length >= 10) break;
            }
          }
        }
      }
      const previewText = formatPreviewText(lines);
      return {
        title,
        author: 'Presentation',
        coverUrl,
        coverColor: getCoverColorForTitle(title),
        chapterCount: slideCount,
        metadata: previewText ? { previewText, previewKind: 'slide' } : undefined,
      };
    } catch {
      return { title, author: 'Presentation', coverColor };
    }
  }

  // ================= EMAIL / VCARD / CALENDAR =================
  private static async extractMailOrCard(
    filePath: string,
    format: BookFormat,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const raw = await fileStorage.readRangeAsString(filePath, 0, 16 * 1024);
      if (format === 'vcf' || format === 'ics') {
        const fn = raw.match(/^(?:FN|SUMMARY)\s*:(.+)$/im)?.[1]?.trim();
        const lines = raw
          .split(/\r?\n/)
          .filter((l) => /^(FN|ORG|EMAIL|TEL|SUMMARY|DTSTART|LOCATION|DESCRIPTION)/i.test(l))
          .map((l) => l.replace(/;[^:]*:/, ': ').trim());
        const previewText = formatPreviewText(lines);
        return {
          title: fn || fallbackTitle,
          author: format === 'vcf' ? 'Contact Card' : 'Calendar Event',
          coverColor: getCoverColorForTitle(fn || fallbackTitle),
          chapterCount: 1,
          metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
        };
      }
      const subj = raw.match(/^Subject:\s*(.+)$/im)?.[1]?.trim();
      const from = raw.match(/^From:\s*(.+)$/im)?.[1]?.trim();
      const splitIdx = raw.search(/\r?\n\r?\n/);
      const body = splitIdx >= 0 ? raw.slice(splitIdx).trim() : raw;
      const previewText = formatPreviewText([...(from ? [`From: ${from}`] : []), ...stripMarkupLines(body)]);
      return {
        title: subj || fallbackTitle,
        author: from || 'Email Message',
        coverColor: getCoverColorForTitle(subj || fallbackTitle),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: 'mail' } : undefined,
      };
    } catch {
      return { title: fallbackTitle, author: 'Message', coverColor };
    }
  }

  // ================= XPS =================
  private static async extractXps(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const title = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const zip = await JSZip.loadAsync(buffer);
      validateZipArchive(zip);
      const pages = Object.keys(zip.files).filter((n) => /\.fpage$/i.test(n)).sort();
      const lines: string[] = [];
      if (pages[0]) {
        const xml = await zip.file(pages[0])?.async('text');
        if (xml) {
          for (const m of xml.matchAll(/UnicodeString="([^"]+)"/g)) {
            const val = decodeXmlBasic(m[1]).trim();
            if (val) lines.push(val);
            if (lines.length >= 12) break;
          }
        }
      }
      const previewText = formatPreviewText(lines);
      return {
        title,
        author: 'XPS Document',
        coverColor: getCoverColorForTitle(title),
        chapterCount: pages.length || 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch {
      return { title, author: 'XPS Document', coverColor };
    }
  }

  // ================= PDF =================
  private static async extractPdf(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const title = cleanTitleFromFilename(originalName);
    let pageCount = 1;
    let documentTitle: string | undefined;
    let documentAuthor: string | undefined;
    try {
      // A PDF's page tree and Info dictionary live at the END of the file, and a
      // linearised one also puts its first objects at the start. Reading the whole
      // publication as text to regex them meant a 200MB scan could not even be
      // imported; 64KB from each end covers every ordinary file, and pdf.js
      // reports the real count on first open anyway.
      const info = await FileSystem.getInfoAsync(filePath);
      const size = info.exists && typeof info.size === 'number' ? info.size : 0;
      if (size === 0) throw new Error('empty');

      const tailLength = Math.min(64 * 1024, size);
      const headLength = Math.min(4 * 1024, size);
      const readText = async (position: number, length: number) => {
        const base64 = await FileSystem.readAsStringAsync(filePath, {
          encoding: FileSystem.EncodingType.Base64,
          position,
          length,
        });
        return base64ToText(base64);
      };

      const tail = await readText(Math.max(0, size - tailLength), tailLength);
      const head = await readText(0, headLength);
      // The page tree is usually in the tail; a linearised catalog is in the head.
      const window = `${head}\n${tail}`;

      const countMatches = Array.from(window.matchAll(/\/Type\s*\/Pages[\s\S]{0,100}?\/Count\s+(\d+)/gi));
      for (const m of countMatches) {
        const value = parseInt(m[1], 10);
        if (value > pageCount) pageCount = value;
      }
      if (pageCount === 1) {
        for (const m of Array.from(window.matchAll(/\/Count\s+(\d+)[\s\S]{0,100}?\/Type\s*\/Pages/gi))) {
          const value = parseInt(m[1], 10);
          if (value > pageCount) pageCount = value;
        }
      }
      if (pageCount === 1) {
        const pages = window.match(/\/Type\s*\/Page\b/g);
        if (pages && pages.length > 0) pageCount = pages.length;
      }

      documentTitle = readPdfInfoString(window, 'Title');
      documentAuthor = readPdfInfoString(window, 'Author');
    } catch (err) {
      logger.warn(TAG, `Bounded PDF metadata read failed for ${originalName}`, err);
    }

    let coverUrl: string | undefined;
    try {
      await fileStorage.ensureDirectories();
      if (COVERS_DIR) {
        const targetCover = `${COVERS_DIR}${fileId}.jpg`;
        const ok = await nativeStorage.renderPdfThumbnail(filePath, targetCover, 520);
        if (ok) coverUrl = targetCover;
      }
    } catch (thumbErr) {
      logger.warn(TAG, `PDF thumbnail render skipped for ${originalName}`, thumbErr);
    }

    return {
      // The Info dictionary is the publisher's own title; the file name is the
      // fallback for the many PDFs that carry no metadata at all.
      title: documentTitle || title,
      author: documentAuthor || 'Unknown Author',
      coverUrl,
      coverColor: getCoverColorForTitle(documentTitle || title),
      chapterCount: pageCount,
    };
  }

  // ================= MOBI / AZW / AZW3 =================
  private static async extractMobi(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const bytes = new Uint8Array(buffer);
      const parsed = MobiParser.parse(bytes);

      let coverUrl: string | undefined;
      if (parsed.metadata.coverImage && parsed.metadata.coverImage.length > 0) {
        const coverB64 = uint8ToBase64(parsed.metadata.coverImage);
        coverUrl = await fileStorage.saveCoverImage(fileId, coverB64, 'jpg');
      }

      const title = parsed.metadata.title || fallbackTitle;
      return {
        title,
        author: parsed.metadata.author || 'Unknown Author',
        description: parsed.metadata.description,
        coverUrl,
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: {
          publisher: parsed.metadata.publisher,
          publishedDate: parsed.metadata.publishedDate,
          language: parsed.metadata.language,
        },
      };
    } catch (err) {
      logger.warn(TAG, `MOBI metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Kindle Document', coverColor };
    }
  }

  // ================= DOCX =================
  private static async extractDocx(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const base64 = await fileStorage.readAsBase64(filePath);
      const parsed = await DocxParser.parse(base64);
      const title = parsed.metadata.title && parsed.metadata.title !== 'Untitled Document'
        ? parsed.metadata.title
        : fallbackTitle;

      // Prefer first-page text preview over embedded word/media logos or transparent watermarks
      const previewText = formatPreviewText(stripMarkupLines(parsed.html));

      return {
        title,
        author: parsed.metadata.author || 'Word Document',
        description: parsed.metadata.description,
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch (err) {
      logger.warn(TAG, `DOCX metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Word Document', coverColor };
    }
  }

  // ================= ODT =================
  private static async extractOdt(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const base64 = await fileStorage.readAsBase64(filePath);
      const parsed = await OdtParser.parse(base64);
      const title = parsed.metadata.title && parsed.metadata.title !== 'Untitled ODT Document'
        ? parsed.metadata.title
        : fallbackTitle;

      const previewText = formatPreviewText(stripMarkupLines(parsed.html));

      return {
        title,
        author: parsed.metadata.author || 'OpenDocument Text',
        description: parsed.metadata.description,
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch (err) {
      logger.warn(TAG, `ODT metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'OpenDocument Text', coverColor };
    }
  }

  // ================= RTF =================
  private static async extractRtf(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const text = await fileStorage.readAsString(filePath);
      const parsed = RtfParser.parse(text);
      const title = parsed.metadata.title && parsed.metadata.title !== 'Untitled RTF'
        ? parsed.metadata.title
        : fallbackTitle;

      const previewText = formatPreviewText(stripMarkupLines(parsed.html));
      return {
        title,
        author: parsed.metadata.author || 'Rich Text Format',
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch (err) {
      logger.warn(TAG, `RTF metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Rich Text Format', coverColor };
    }
  }

  // ================= DOC =================
  private static async extractDoc(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const bytes = new Uint8Array(buffer);
      const parsed = DocParser.parse(bytes);
      const title = parsed.metadata.title && parsed.metadata.title !== 'Untitled Word Document'
        ? parsed.metadata.title
        : fallbackTitle;

      const previewText = formatPreviewText(stripMarkupLines(parsed.html));
      return {
        title,
        author: parsed.metadata.author || 'Word 97-2003',
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
        metadata: previewText ? { previewText, previewKind: 'document' } : undefined,
      };
    } catch (err) {
      logger.warn(TAG, `DOC metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Word 97-2003', coverColor };
    }
  }

  // ================= CHM =================
  private static async extractChm(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const bytes = new Uint8Array(buffer);
      const parsed = ChmParser.parse(bytes);
      const title = parsed.metadata.title && parsed.metadata.title !== 'Compiled HTML Help'
        ? parsed.metadata.title
        : fallbackTitle;

      return {
        title,
        author: parsed.metadata.author || 'Help Archive',
        coverColor: getCoverColorForTitle(title),
        chapterCount: 1,
      };
    } catch (err) {
      logger.warn(TAG, `CHM metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Help Archive', coverColor };
    }
  }

  // ================= DJVU =================
  private static async extractDjvu(
    filePath: string,
    originalName: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const bytes = new Uint8Array(buffer);
      const parsed = DjvuParser.parse(bytes);
      const title = parsed.metadata.title && parsed.metadata.title !== 'DjVu Document'
        ? parsed.metadata.title
        : fallbackTitle;

      return {
        title,
        author: parsed.metadata.author || 'DjVu Document',
        coverColor: getCoverColorForTitle(title),
        chapterCount: parsed.pages.length || 1,
      };
    } catch (err) {
      logger.warn(TAG, `DjVu metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'DjVu Document', coverColor };
    }
  }

  // ================= CBR =================
  private static async extractCbr(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const bytes = new Uint8Array(buffer);
      const imageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
      const imageEntries = await readArchiveEntries(bytes, {
        matches: (name) => {
          const ext = name.split('.').pop()?.toLowerCase();
          return Boolean(ext && imageExtensions.includes(ext));
        },
      });

      let coverUrl: string | undefined;
      const first = imageEntries.find((entry) => entry.data && entry.data.length > 0);
      if (first) {
        const ext = first.name.split('.').pop()?.toLowerCase() || 'jpg';
        const coverB64 = uint8ToBase64(first.data);
        coverUrl = await fileStorage.saveCoverImage(fileId, coverB64, ext);
      }

      return {
        title: fallbackTitle,
        author: 'Comic Archive (RAR)',
        coverUrl,
        coverColor,
        chapterCount: imageEntries.length || 1,
      };
    } catch (err) {
      logger.warn(TAG, `CBR metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Comic Archive (RAR)', coverColor };
    }
  }

  // ================= CBT =================
  private static async extractCbt(
    filePath: string,
    originalName: string,
    fileId: string,
    coverColor: string
  ): Promise<ExtractedMetadata> {
    const fallbackTitle = cleanTitleFromFilename(originalName);
    try {
      const buffer = await fileStorage.readAsArrayBuffer(filePath);
      const bytes = new Uint8Array(buffer);
      const imageEntries = TarExtractor.imageEntries(bytes);
      let coverUrl: string | undefined;
      const first = imageEntries.find((entry) => entry.data && entry.data.length > 0);
      if (first) {
        const ext = first.name.split('.').pop()?.toLowerCase() || 'jpg';
        const coverB64 = uint8ToBase64(first.data);
        coverUrl = await fileStorage.saveCoverImage(fileId, coverB64, ext);
      }
      return {
        title: fallbackTitle,
        author: 'Comic Archive (TAR)',
        coverUrl,
        coverColor,
        chapterCount: imageEntries.length || 1,
      };
    } catch (err) {
      logger.warn(TAG, `CBT metadata error: ${originalName}`, err);
      return { title: fallbackTitle, author: 'Comic Archive (TAR)', coverColor };
    }
  }
}
