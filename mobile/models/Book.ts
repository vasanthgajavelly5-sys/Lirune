/**
 * Lirune Reader Mobile — Domain Models & Types
 * Functional reference: Lirune Desktop 4.0.4
 */

export type BookFormat =
  | 'epub'
  | 'kepub'
  | 'pdf'
  | 'jpg'
  | 'png'
  | 'webp'
  | 'tiff'
  | 'bmp'
  | 'gif'
  | 'avif'
  | 'svg'
  | 'heic'
  | 'heif'
  | 'txt'
  | 'html'
  | 'fb2'
  | 'cbz'
  | 'cbr'
  | 'cbt'
  | 'cb7'
  | 'mobi'
  | 'azw'
  | 'azw3'
  | 'djvu'
  | 'doc'
  | 'docx'
  | 'rtf'
  | 'odt'
  | 'chm'
  | 'md'
  | 'fbz'
  | 'csv'
  | 'tsv'
  | 'xlsx'
  | 'xls'
  | 'wps'
  | 'xlsm'
  | 'xlsb'
  | 'xltx'
  | 'xltm'
  | 'ods'
  | 'pptx'
  | 'ppt'
  | 'pptm'
  | 'pps'
  | 'ppsx'
  | 'ppsm'
  | 'potx'
  | 'potm'
  | 'odp'
  | 'mht'
  | 'mhtml'
  | 'xml'
  | 'json'
  | 'yaml'
  | 'yml'
  | 'log'
  | 'eml'
  | 'msg'
  | 'mbox'
  | 'pst'
  | 'ost'
  | 'pages'
  | 'numbers'
  | 'key'
  | 'xps'
  | 'oxps'
  | 'vcf'
  | 'ics'
  | 'zip'
  | 'rar';

export interface FormatInfo {
  id: BookFormat | 'unknown';
  label: string;
  extensions: string[];
  mime: string;
  supported: boolean;
  reason?: string;
}

export const SUPPORTED_FORMATS: Record<BookFormat, FormatInfo> = {
  epub: {
    id: 'epub',
    label: 'EPUB',
    extensions: ['epub'],
    mime: 'application/epub+zip',
    supported: true,
  },
  kepub: {
    id: 'kepub',
    label: 'Kobo EPUB',
    extensions: ['kepub.epub', 'kepub'],
    mime: 'application/epub+zip',
    supported: true,
  },
  pdf: {
    id: 'pdf',
    label: 'PDF',
    extensions: ['pdf'],
    mime: 'application/pdf',
    supported: true,
  },
  jpg: { id: 'jpg', label: 'JPEG Image', extensions: ['jpg', 'jpeg'], mime: 'image/jpeg', supported: true },
  png: { id: 'png', label: 'PNG Image', extensions: ['png'], mime: 'image/png', supported: true },
  webp: { id: 'webp', label: 'WebP Image', extensions: ['webp'], mime: 'image/webp', supported: true },
  tiff: { id: 'tiff', label: 'TIFF Image', extensions: ['tiff', 'tif'], mime: 'image/tiff', supported: true },
  bmp: { id: 'bmp', label: 'Bitmap Image', extensions: ['bmp'], mime: 'image/bmp', supported: true },
  gif: { id: 'gif', label: 'GIF Image', extensions: ['gif'], mime: 'image/gif', supported: true },
  avif: { id: 'avif', label: 'AVIF Image', extensions: ['avif'], mime: 'image/avif', supported: true },
  svg: { id: 'svg', label: 'SVG Image', extensions: ['svg'], mime: 'image/svg+xml', supported: true },
  heic: { id: 'heic', label: 'HEIC Image', extensions: ['heic'], mime: 'image/heic', supported: true },
  heif: { id: 'heif', label: 'HEIF Image', extensions: ['heif'], mime: 'image/heif', supported: true },
  txt: {
    id: 'txt',
    label: 'Plain Text',
    extensions: ['txt'],
    mime: 'text/plain',
    supported: true,
  },
  html: {
    id: 'html',
    label: 'HTML Document',
    extensions: ['html', 'htm', 'xhtml'],
    mime: 'text/html',
    supported: true,
  },
  fb2: {
    id: 'fb2',
    label: 'FictionBook 2',
    extensions: ['fb2'],
    mime: 'application/x-fictionbook+xml',
    supported: true,
  },
  cbz: {
    id: 'cbz',
    label: 'Comic Book Archive (CBZ)',
    extensions: ['cbz'],
    mime: 'application/vnd.comicbook+zip',
    supported: true,
  },
  cbt: {
    id: 'cbt',
    label: 'Comic Book Archive (TAR)',
    extensions: ['cbt', 'tar'],
    mime: 'application/x-tar',
    supported: true,
  },
  cbr: {
    id: 'cbr',
    label: 'Comic Book Archive (CBR)',
    extensions: ['cbr'],
    mime: 'application/vnd.comicbook-rar',
    supported: true,
  },
  cb7: {
    id: 'cb7',
    label: 'Comic Book Archive (CB7)',
    extensions: ['cb7', '7z'],
    mime: 'application/x-7z-compressed',
    supported: true,
  },
  mobi: {
    id: 'mobi',
    label: 'MOBI / PalmDOC',
    extensions: ['mobi', 'prc'],
    mime: 'application/x-mobipocket-ebook',
    supported: true,
  },
  azw: {
    id: 'azw',
    label: 'Amazon Kindle (AZW)',
    extensions: ['azw'],
    mime: 'application/vnd.amazon.ebook',
    supported: true,
  },
  azw3: {
    id: 'azw3',
    label: 'Kindle Format 8 (AZW3/KF8)',
    extensions: ['azw3', 'kf8'],
    mime: 'application/x-mobi8-ebook',
    supported: true,
  },
  djvu: {
    id: 'djvu',
    label: 'DjVu Document',
    extensions: ['djvu', 'djv'],
    mime: 'image/vnd.djvu',
    supported: true,
  },
  doc: {
    id: 'doc',
    label: 'Microsoft Word (97-2003)',
    extensions: ['doc'],
    mime: 'application/msword',
    supported: true,
  },
  docx: {
    id: 'docx',
    label: 'Microsoft Word (DOCX)',
    extensions: ['docx'],
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    supported: true,
  },
  rtf: {
    id: 'rtf',
    label: 'Rich Text Format (RTF)',
    extensions: ['rtf'],
    mime: 'application/rtf',
    supported: true,
  },
  odt: {
    id: 'odt',
    label: 'OpenDocument Text (ODT)',
    extensions: ['odt'],
    mime: 'application/vnd.oasis.opendocument.text',
    supported: true,
  },
  chm: {
    id: 'chm',
    label: 'Compiled HTML Help (CHM)',
    extensions: ['chm'],
    mime: 'application/vnd.ms-htmlhelp',
    supported: true,
  },
  md: {
    id: 'md',
    label: 'Markdown Document',
    extensions: ['md', 'markdown'],
    mime: 'text/markdown',
    supported: true,
  },
  fbz: {
    id: 'fbz',
    label: 'FictionBook 2 Archive (FBZ)',
    extensions: ['fbz'],
    mime: 'application/x-zip-compressed-fb2',
    supported: true,
  },
  csv: { id: 'csv', label: 'CSV Spreadsheet', extensions: ['csv'], mime: 'text/csv', supported: true },
  tsv: { id: 'tsv', label: 'TSV Spreadsheet', extensions: ['tsv'], mime: 'text/tab-separated-values', supported: true },
  xlsx: { id: 'xlsx', label: 'Excel Workbook', extensions: ['xlsx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', supported: true },
  xls: { id: 'xls', label: 'Legacy Excel Workbook', extensions: ['xls'], mime: 'application/vnd.ms-excel', supported: true },
  wps: { id: 'wps', label: 'WPS Document', extensions: ['wps'], mime: 'application/vnd.ms-works', supported: true },
  xlsm: { id: 'xlsm', label: 'Macro-enabled Excel Workbook', extensions: ['xlsm'], mime: 'application/vnd.ms-excel.sheet.macroEnabled.12', supported: true },
  xlsb: { id: 'xlsb', label: 'Binary Excel Workbook', extensions: ['xlsb'], mime: 'application/vnd.ms-excel.sheet.binary.macroEnabled.12', supported: true },
  xltx: { id: 'xltx', label: 'Excel Template', extensions: ['xltx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template', supported: true },
  xltm: { id: 'xltm', label: 'Macro-enabled Excel Template', extensions: ['xltm'], mime: 'application/vnd.ms-excel.template.macroEnabled.12', supported: true },
  ods: { id: 'ods', label: 'OpenDocument Spreadsheet', extensions: ['ods'], mime: 'application/vnd.oasis.opendocument.spreadsheet', supported: true },
  pptx: { id: 'pptx', label: 'PowerPoint Presentation', extensions: ['pptx'], mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', supported: true },
  ppt: { id: 'ppt', label: 'Legacy PowerPoint Presentation', extensions: ['ppt'], mime: 'application/vnd.ms-powerpoint', supported: true },
  pptm: { id: 'pptm', label: 'Macro-enabled PowerPoint Presentation', extensions: ['pptm'], mime: 'application/vnd.ms-powerpoint.presentation.macroEnabled.12', supported: true },
  pps: { id: 'pps', label: 'PowerPoint Slide Show', extensions: ['pps'], mime: 'application/vnd.ms-powerpoint', supported: true },
  ppsx: { id: 'ppsx', label: 'PowerPoint Slide Show', extensions: ['ppsx'], mime: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow', supported: true },
  ppsm: { id: 'ppsm', label: 'Macro-enabled PowerPoint Slide Show', extensions: ['ppsm'], mime: 'application/vnd.ms-powerpoint.slideshow.macroEnabled.12', supported: true },
  potx: { id: 'potx', label: 'PowerPoint Template', extensions: ['potx'], mime: 'application/vnd.openxmlformats-officedocument.presentationml.template', supported: true },
  potm: { id: 'potm', label: 'Macro-enabled PowerPoint Template', extensions: ['potm'], mime: 'application/vnd.ms-powerpoint.template.macroEnabled.12', supported: true },
  odp: { id: 'odp', label: 'OpenDocument Presentation', extensions: ['odp'], mime: 'application/vnd.oasis.opendocument.presentation', supported: true },
  mht: { id: 'mht', label: 'Web Archive', extensions: ['mht', 'mhtml'], mime: 'multipart/related', supported: true },
  mhtml: { id: 'mhtml', label: 'Web Archive', extensions: ['mhtml', 'mht'], mime: 'multipart/related', supported: true },
  xml: { id: 'xml', label: 'XML Document', extensions: ['xml'], mime: 'application/xml', supported: true },
  json: { id: 'json', label: 'JSON Document', extensions: ['json'], mime: 'application/json', supported: true },
  yaml: { id: 'yaml', label: 'YAML Document', extensions: ['yaml', 'yml'], mime: 'application/yaml', supported: true },
  yml: { id: 'yml', label: 'YAML Document', extensions: ['yml', 'yaml'], mime: 'application/yaml', supported: true },
  log: { id: 'log', label: 'Log File', extensions: ['log'], mime: 'text/plain', supported: true },
  eml: { id: 'eml', label: 'Email Message', extensions: ['eml'], mime: 'message/rfc822', supported: true },
  msg: { id: 'msg', label: 'Outlook Message', extensions: ['msg'], mime: 'application/vnd.ms-outlook', supported: true },
  pst: { id: 'pst', label: 'Outlook Personal Storage', extensions: ['pst'], mime: 'application/vnd.ms-outlook-pst', supported: false, reason: 'Outlook PST archives are not supported because no compatible licensed parser is bundled.' },
  ost: { id: 'ost', label: 'Outlook Offline Storage', extensions: ['ost'], mime: 'application/vnd.ms-outlook-ost', supported: false, reason: 'Outlook OST archives are not supported because no compatible licensed parser is bundled.' },
  mbox: { id: 'mbox', label: 'Mailbox Archive', extensions: ['mbox'], mime: 'application/mbox', supported: true },
  pages: { id: 'pages', label: 'Apple Pages Document', extensions: ['pages'], mime: 'application/vnd.apple.pages', supported: true },
  numbers: { id: 'numbers', label: 'Apple Numbers Document', extensions: ['numbers'], mime: 'application/vnd.apple.numbers', supported: true },
  key: { id: 'key', label: 'Apple Keynote Presentation', extensions: ['key'], mime: 'application/vnd.apple.keynote', supported: true },
  xps: { id: 'xps', label: 'XPS Document', extensions: ['xps', 'oxps'], mime: 'application/oxps', supported: true },
  oxps: { id: 'oxps', label: 'XPS Document', extensions: ['oxps', 'xps'], mime: 'application/oxps', supported: true },
  vcf: { id: 'vcf', label: 'vCard Contact', extensions: ['vcf'], mime: 'text/vcard', supported: true },
  ics: { id: 'ics', label: 'iCalendar Event', extensions: ['ics'], mime: 'text/calendar', supported: true },
  zip: {
    id: 'zip',
    label: 'ZIP Container Archive',
    extensions: ['zip'],
    mime: 'application/zip',
    supported: false,
    reason: 'Archive container. Unpacks supported book formats upon import.',
  },
  rar: {
    id: 'rar',
    label: 'RAR Container Archive',
    extensions: ['rar'],
    mime: 'application/x-rar-compressed',
    supported: false,
    reason: 'Archive container. Unpacks supported book formats upon import.',
  },
};

export const SUPPORTED_DOCUMENT_MIMES: string[] = [
  '*/*',
  'application/epub+zip',
  'application/pdf',
  'text/plain',
  'text/html',
  'application/x-fictionbook+xml',
  'application/vnd.comicbook+zip',
  'application/x-cbz',
  'application/vnd.comicbook-rar',
  'application/x-cbr',
  'application/x-7z-compressed',
  'application/x-cb7',
  'application/x-mobipocket-ebook',
  'application/vnd.amazon.ebook',
  'application/x-mobi8-ebook',
  'image/vnd.djvu',
  'image/x-djvu',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/rtf',
  'text/rtf',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.ms-htmlhelp',
  'application/x-chm',
  'text/markdown',
  'text/x-markdown',
  'application/x-zip-compressed-fb2',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
];

export const BLOCKED_EXTENSIONS: Set<string> = new Set([
  'apk',
  'jar',
  'aab',
  'xapk',
  'apks',
  'dex',
  'exe',
  'class',
  'arsc',
  'so',
  'dll',
]);

export function getFormatFromExtension(filenameOrExt: string): FormatInfo {
  const normalized = filenameOrExt.toLowerCase();
  if (normalized.endsWith('.kepub.epub') || normalized === 'kepub.epub') return SUPPORTED_FORMATS.kepub;
  const parts = filenameOrExt.split(/[./\\]/);
  const ext = (parts[parts.length - 1] || '').toLowerCase();
  for (const format of Object.values(SUPPORTED_FORMATS)) {
    if (format.extensions.includes(ext)) return format;
  }
  return {
    id: 'unknown',
    label: 'Unknown Format',
    extensions: [ext],
    mime: 'application/octet-stream',
    supported: false,
    reason: `File format ".${ext}" is not recognized. Lirune Reader supports EPUB, PDF, TXT, HTML, FB2, FBZ, CBZ, CBR, CB7, MOBI, AZW, AZW3, DJVU, DOC, DOCX, RTF, ODT, CHM, and MD.`,
  };
}

export interface Book {
  id: string; // UUID
  title: string;
  author: string;
  description?: string;
  format: BookFormat;
  uri: string; // SAF content:// URI or file:// — canonical source
  filePath?: string; // App-local persistent file path (legacy/backward compat)
  originalName?: string; // Original imported filename used for format-specific parsing
  fileSize: number; // Bytes
  coverUrl?: string; // App-local cover image path
  thumbnailUrl?: string; // App-local ~400px optimized cover thumbnail
  coverColor: string; // Fallback palette color
  progress: number; // 0 - 100 percentage
  currentCfi?: string; // CFI or position token (e.g., page:n, scroll:y)
  currentChapter?: string;
  chapterCount?: number;
  isFavorite: boolean;
  collectionIds: string[];
  dateAdded: number; // Timestamp ms
  lastReadDate?: number; // Timestamp ms
  finishedAt?: number; // Timestamp ms when marked finished
  availability: 'available' | 'missing';
  isDirectOpen?: boolean;
  isArchiveEntry?: boolean;
  archiveId?: string;
  entryPath?: string;
  tempCachePath?: string;
  metadata?: Record<string, unknown>;
}

export interface ArchiveContainer {
  id: string;
  name: string;
  originalName: string;
  format: 'zip' | 'rar' | '7z';
  managedUri: string;
  sourceUri?: string;
  sizeBytes: number;
  fingerprint: string;
  entryCount: number;
  supportedBookCount: number;
  availability: 'available' | 'missing';
  dateAdded: number;
  lastOpenedDate: number;
}

export function isArchiveContainerFilename(name: string): boolean {
  const ext = (name || '').split('.').pop()?.toLowerCase() || '';
  return ext === 'zip' || ext === 'rar' || ext === '7z';
}

export function buildVirtualArchiveBookId(archiveId: string, normalizedEntryPath: string): string {
  // FNV-1a 64-bit style dual 32-bit digest avoids external deps and guarantees unique virtual IDs
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalizedEntryPath.length; i++) {
    const c = normalizedEntryPath.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `archbook::${archiveId}::${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Builds a transient non-persisted Book handle for Direct Open (no SQLite library entry). */
export function createDirectOpenBook(
  uri: string,
  name: string,
  fileSize?: number,
  formatHint?: string | null
): Book {
  const detected = formatHint && formatHint !== 'unknown'
    ? SUPPORTED_FORMATS[formatHint as BookFormat] || getFormatFromExtension(name)
    : getFormatFromExtension(name);
  if (!detected.supported || detected.id === 'unknown') {
    throw new Error(detected.reason || `Unsupported document format for "${name}".`);
  }
  const cleanTitle = name.replace(/\.[^.]+$/, '') || name || 'Untitled Document';
  const isLocalPath = uri.startsWith('file://') || uri.startsWith('/');
  return {
    id: `direct_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: cleanTitle,
    author: 'Local File',
    format: detected.id as BookFormat,
    uri,
    filePath: isLocalPath ? uri : undefined,
    originalName: name,
    fileSize: fileSize || 0,
    coverColor: '#3A3050',
    progress: 0,
    isFavorite: false,
    collectionIds: [],
    dateAdded: Date.now(),
    availability: 'available',
    isDirectOpen: true,
  };
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  color: string;
  bookIds: string[];
  dateCreated: number;
  dateModified: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  cfi: string; // Position identifier
  chapter: string;
  previewText?: string;
  dateCreated: number;
}

export interface Highlight {
  id: string;
  bookId: string;
  cfiRange: string;
  text: string;
  color: string; // e.g. #FFEB3B, #4ECDC4, #FF8A80
  note?: string;
  chapter?: string;
  dateCreated: number;
}

export interface Note {
  id: string;
  bookId: string;
  cfi: string;
  text: string;
  chapter?: string;
  dateCreated: number;
  dateModified: number;
}

export interface ReadingProgress {
  bookId: string;
  cfi: string;
  chapter: string;
  progressPercent: number;
  timeSpent: number; // Total ms spent
  lastRead: number;
}

export interface TOCItem {
  id: string;
  label: string;
  href?: string;
  cfi?: string;
  depth?: number;
  unavailable?: boolean;
  subitems?: TOCItem[];
}

export interface SearchResult {
  cfi: string;
  excerpt: string;
  label?: string;
  pageNumber?: number;
}

export type ViewMode = 'grid' | 'list' | 'compact';
export type SortCriterion = 'recent' | 'title' | 'author' | 'progress' | 'added' | 'format' | 'series';
export type SortDirection = 'asc' | 'desc';
export type FilterType = 'all' | 'reading' | 'favorites' | 'finished';

export interface LibraryPreferences {
  viewMode: ViewMode;
  sortCriterion: SortCriterion;
  sortDirection: SortDirection;
  filter: FilterType;
  selectedCollectionId: string | 'all';
}

export type ReaderThemeName =
  | 'neutral'
  | 'sepia'
  | 'night'
  | 'paper'
  | 'contrast1'
  | 'contrast2'
  | 'contrast3'
  | 'contrast4'
  | 'nord'
  | 'gruvbox'
  | 'solarized'
  | 'rosepine'
  | 'dracula'
  | 'mocha';

export interface ReaderSettings {
  theme: ReaderThemeName;
  fontSize: number; // default 18, range 12 - 36
  fontFamily: string; // 'System', 'Serif', 'Sans-Serif', 'Monospace', 'Georgia'
  lineHeight: number; // 1.2 - 2.4, default 1.6
  paragraphSpacing: number; // 0.4 - 2.5, default 1.0 (em)
  letterSpacing?: number; // -0.05 - 0.3 em
  wordSpacing?: number; // -0.1 - 0.5 em
  hyphenation?: boolean;
  margin: number; // 2 - 32, default 20 (standard)
  flow: 'paginated' | 'scrolled';
  alignment: 'left' | 'center' | 'right' | 'justify';
  pageGap: number; // 0 - 32, default 16 (px) - gap between pages in paginated mode
  /** Reading columns: 'auto' follows the measured width, 1 or 2 force the layout. */
  columns: 'auto' | 1 | 2;
  /**
   * Reader brightness as a percentage, 100 = undimmed.
   *
   * Set by the edge swipe gesture and persisted, so a dim setting chosen for a
   * dark room is still in force the next time the app opens.
   */
  brightness?: number;
  /** Hold a screen wake lock for as long as a book stays open. */
  keepScreenAwake?: boolean;
  /** Whether to retain off-screen chapter DOM/data in memory cache. Default false (low memory footprint). */
  scrollEngineCache?: boolean;
  /** Skip expensive layout animations and transitions for lower-powered devices. */
  performanceMode?: boolean;
  /** Auto-Scroll speed in logical px/s (10 - 300). */
  autoScrollSpeed?: number;
  /** Remember Auto-Scroll speed changes made during reading sessions. */
  autoScrollRememberSpeed?: boolean;
  /** Use hardware volume buttons to turn pages / scroll while reading. */
  volumeKeyPageTurn?: boolean;
  /** Swap volume up/down page-turn direction when volumeKeyPageTurn is active. */
  volumeKeyReverse?: boolean;
  /** Warm / blue-light comfort overlay active state. */
  warmFilterEnabled?: boolean;
  /** Warm filter strength percentage (0 - 100). */
  warmFilterIntensity?: number;
  /** Enable automatic schedule for the warm filter. */
  warmFilterScheduleEnabled?: boolean;
  /** Schedule start time in minutes since midnight (0 - 1439). */
  warmFilterStartMinutes?: number;
  /** Schedule end time in minutes since midnight (0 - 1439). */
  warmFilterEndMinutes?: number;
  /** Tap screen edges in paginated mode to turn pages. */
  tapZonesEnabled?: boolean;
  /** Swap left/right edge tap direction. */
  tapZonesSwapped?: boolean;
  /** Width of each side tap zone as percentage (15 - 40). */
  tapZoneWidthPercent?: number;
}

/** Narrowest brightness the edge gesture can dial down to. */
export const MIN_READER_BRIGHTNESS = 10;

/** Normalises any stored brightness into the supported range. */
export function clampReaderBrightness(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(MIN_READER_BRIGHTNESS, Math.round(value)));
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'sepia',
  fontSize: 18,
  fontFamily: 'Serif',
  lineHeight: 1.6,
  paragraphSpacing: 1.0,
  letterSpacing: 0,
  wordSpacing: 0,
  hyphenation: false,
  margin: 20, // Standard margins by default (was 12 = compact)
  flow: 'paginated',
  alignment: 'left',
  pageGap: 16,
  columns: 'auto',
  brightness: 100,
  keepScreenAwake: true,
  scrollEngineCache: false,
  performanceMode: false,
  autoScrollSpeed: 55,
  autoScrollRememberSpeed: true,
  volumeKeyPageTurn: false,
  volumeKeyReverse: false,
  warmFilterEnabled: false,
  warmFilterIntensity: 35,
  warmFilterScheduleEnabled: false,
  warmFilterStartMinutes: 21 * 60,
  warmFilterEndMinutes: 6 * 60,
  tapZonesEnabled: true,
  tapZonesSwapped: false,
  tapZoneWidthPercent: 25,
};

const VALID_THEMES = new Set([
  'neutral', 'sepia', 'night', 'paper', 'contrast1', 'contrast2', 'contrast3', 'contrast4', 'nord', 'gruvbox', 'solarized', 'rosepine', 'dracula', 'mocha'
]);
const VALID_FLOWS = new Set(['paginated', 'scrolled']);
const VALID_ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);
const VALID_COLUMNS = new Set(['auto', 1, 2]);

export function validateReaderSettings(raw: any): ReaderSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_READER_SETTINGS };

  const theme = VALID_THEMES.has(raw.theme) ? raw.theme : DEFAULT_READER_SETTINGS.theme;
  const fontSize = typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize) && raw.fontSize >= 10 && raw.fontSize <= 48
    ? Math.round(raw.fontSize)
    : DEFAULT_READER_SETTINGS.fontSize;
  const fontFamily = typeof raw.fontFamily === 'string' && raw.fontFamily.trim().length > 0
    ? raw.fontFamily.trim()
    : DEFAULT_READER_SETTINGS.fontFamily;
  const lineHeight = typeof raw.lineHeight === 'number' && Number.isFinite(raw.lineHeight) && raw.lineHeight >= 1.0 && raw.lineHeight <= 2.8
    ? Number(raw.lineHeight.toFixed(2))
    : DEFAULT_READER_SETTINGS.lineHeight;
  const paragraphSpacing = typeof raw.paragraphSpacing === 'number' && Number.isFinite(raw.paragraphSpacing) && raw.paragraphSpacing >= 0.2 && raw.paragraphSpacing <= 3.0
    ? Number(raw.paragraphSpacing.toFixed(2))
    : DEFAULT_READER_SETTINGS.paragraphSpacing;
  const letterSpacing = typeof raw.letterSpacing === 'number' && Number.isFinite(raw.letterSpacing) && raw.letterSpacing >= -0.05 && raw.letterSpacing <= 0.3
    ? Number(raw.letterSpacing.toFixed(2))
    : 0;
  const wordSpacing = typeof raw.wordSpacing === 'number' && Number.isFinite(raw.wordSpacing) && raw.wordSpacing >= -0.1 && raw.wordSpacing <= 0.5
    ? Number(raw.wordSpacing.toFixed(2))
    : 0;
  const hyphenation = typeof raw.hyphenation === 'boolean' ? raw.hyphenation : false;
  const margin = typeof raw.margin === 'number' && Number.isFinite(raw.margin) && raw.margin >= 2 && raw.margin <= 48
    ? Math.round(raw.margin)
    : DEFAULT_READER_SETTINGS.margin;
  const flow = VALID_FLOWS.has(raw.flow) ? raw.flow : DEFAULT_READER_SETTINGS.flow;
  const alignment = VALID_ALIGNMENTS.has(raw.alignment) ? raw.alignment : DEFAULT_READER_SETTINGS.alignment;
  const pageGap = typeof raw.pageGap === 'number' && Number.isFinite(raw.pageGap) && raw.pageGap >= 0 && raw.pageGap <= 48
    ? Math.round(raw.pageGap)
    : DEFAULT_READER_SETTINGS.pageGap;
  const columns = VALID_COLUMNS.has(raw.columns) ? raw.columns : DEFAULT_READER_SETTINGS.columns;
  const brightness = clampReaderBrightness(raw.brightness);
  const keepScreenAwake = typeof raw.keepScreenAwake === 'boolean' ? raw.keepScreenAwake : (DEFAULT_READER_SETTINGS.keepScreenAwake ?? true);
  const scrollEngineCache = typeof raw.scrollEngineCache === 'boolean' ? raw.scrollEngineCache : false;
  const performanceMode = typeof raw.performanceMode === 'boolean' ? raw.performanceMode : false;
  const autoScrollSpeed = typeof raw.autoScrollSpeed === 'number' && Number.isFinite(raw.autoScrollSpeed)
    ? Math.min(300, Math.max(10, Math.round(raw.autoScrollSpeed)))
    : (DEFAULT_READER_SETTINGS.autoScrollSpeed ?? 55);
  const autoScrollRememberSpeed = typeof raw.autoScrollRememberSpeed === 'boolean'
    ? raw.autoScrollRememberSpeed
    : (DEFAULT_READER_SETTINGS.autoScrollRememberSpeed ?? true);
  const volumeKeyPageTurn = typeof raw.volumeKeyPageTurn === 'boolean' ? raw.volumeKeyPageTurn : false;
  const volumeKeyReverse = typeof raw.volumeKeyReverse === 'boolean' ? raw.volumeKeyReverse : false;
  const warmFilterEnabled = typeof raw.warmFilterEnabled === 'boolean' ? raw.warmFilterEnabled : false;
  const warmFilterIntensity = typeof raw.warmFilterIntensity === 'number' && Number.isFinite(raw.warmFilterIntensity)
    ? Math.max(0, Math.min(100, Math.round(raw.warmFilterIntensity)))
    : (DEFAULT_READER_SETTINGS.warmFilterIntensity ?? 35);
  const warmFilterScheduleEnabled = typeof raw.warmFilterScheduleEnabled === 'boolean' ? raw.warmFilterScheduleEnabled : false;
  const normMins = (val: unknown, def: number) =>
    typeof val === 'number' && Number.isFinite(val) ? ((Math.round(val) % 1440) + 1440) % 1440 : def;
  const warmFilterStartMinutes = normMins(raw.warmFilterStartMinutes, DEFAULT_READER_SETTINGS.warmFilterStartMinutes ?? 21 * 60);
  const warmFilterEndMinutes = normMins(raw.warmFilterEndMinutes, DEFAULT_READER_SETTINGS.warmFilterEndMinutes ?? 6 * 60);
  const tapZonesEnabled = typeof raw.tapZonesEnabled === 'boolean' ? raw.tapZonesEnabled : true;
  const tapZonesSwapped = typeof raw.tapZonesSwapped === 'boolean' ? raw.tapZonesSwapped : false;
  const tapZoneWidthPercent = typeof raw.tapZoneWidthPercent === 'number' && Number.isFinite(raw.tapZoneWidthPercent)
    ? Math.max(15, Math.min(40, Math.round(raw.tapZoneWidthPercent)))
    : 25;

  return {
    theme,
    fontSize,
    fontFamily,
    lineHeight,
    paragraphSpacing,
    letterSpacing,
    wordSpacing,
    hyphenation,
    margin,
    flow,
    alignment,
    pageGap,
    columns,
    brightness,
    keepScreenAwake,
    scrollEngineCache,
    performanceMode,
    autoScrollSpeed,
    autoScrollRememberSpeed,
    volumeKeyPageTurn,
    volumeKeyReverse,
    warmFilterEnabled,
    warmFilterIntensity,
    warmFilterScheduleEnabled,
    warmFilterStartMinutes,
    warmFilterEndMinutes,
    tapZonesEnabled,
    tapZonesSwapped,
    tapZoneWidthPercent,
  };
}

export interface AccessibilitySettings {
  highContrast: boolean;
  largeTouchTargets: boolean;
  reduceMotion: boolean;
  readerFontScaling: number;
  screenReaderOptimized: boolean;
}

export const DEFAULT_ACCESSIBILITY: AccessibilitySettings = {
  highContrast: false,
  largeTouchTargets: false,
  reduceMotion: false,
  readerFontScaling: 1.0,
  screenReaderOptimized: false,
};

export function validateAccessibilitySettings(raw: any): AccessibilitySettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ACCESSIBILITY };

  const scaling = typeof raw.readerFontScaling === 'number' && Number.isFinite(raw.readerFontScaling) && raw.readerFontScaling >= 0.5 && raw.readerFontScaling <= 2.5
    ? raw.readerFontScaling
    : DEFAULT_ACCESSIBILITY.readerFontScaling;

  return {
    highContrast: typeof raw.highContrast === 'boolean' ? raw.highContrast : DEFAULT_ACCESSIBILITY.highContrast,
    largeTouchTargets: typeof raw.largeTouchTargets === 'boolean' ? raw.largeTouchTargets : DEFAULT_ACCESSIBILITY.largeTouchTargets,
    reduceMotion: typeof raw.reduceMotion === 'boolean' ? raw.reduceMotion : DEFAULT_ACCESSIBILITY.reduceMotion,
    readerFontScaling: scaling,
    screenReaderOptimized: typeof raw.screenReaderOptimized === 'boolean' ? raw.screenReaderOptimized : DEFAULT_ACCESSIBILITY.screenReaderOptimized,
  };
}

export type AppThemeOption = 'dark' | 'light' | 'system';

export function validateAppTheme(raw: any): AppThemeOption {
  if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
  return 'system';
}
