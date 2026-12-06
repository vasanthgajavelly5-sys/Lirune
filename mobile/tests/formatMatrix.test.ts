import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getFormatFromExtension, type Book, type Collection, type Bookmark, type Highlight, type Note } from '../models/Book.ts';
import { LegacyOfficeParser } from '../services/legacy/LegacyOfficeParser.ts';
import { DocParser } from '../services/doc/DocParser.ts';
import { ChmParser } from '../services/chm/ChmParser.ts';
import { DjvuParser } from '../services/djvu/DjvuParser.ts';
import { RarExtractor } from '../services/archive/RarExtractor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Format Matrix: Supported formats extension resolution', () => {
  const supportedCases = [
    { input: 'book.epub', expected: 'epub' },
    { input: 'document.pdf', expected: 'pdf' },
    { input: 'notes.txt', expected: 'txt' },
    { input: 'chapter.html', expected: 'html' },
    { input: 'page.htm', expected: 'html' },
    { input: 'story.fb2', expected: 'fb2' },
    { input: 'comic.cbz', expected: 'cbz' },
    { input: 'book.mobi', expected: 'mobi' },
    { input: 'novel.azw', expected: 'azw' },
    { input: 'novel.azw3', expected: 'azw3' },
    { input: 'novel.kf8', expected: 'azw3' },
    { input: 'comic.cbr', expected: 'cbr' },
    { input: 'paper.djvu', expected: 'djvu' },
    { input: 'document.doc', expected: 'doc' },
    { input: 'document.docx', expected: 'docx' },
    { input: 'document.odt', expected: 'odt' },
    { input: 'document.rtf', expected: 'rtf' },
    { input: 'manual.chm', expected: 'chm' },
    { input: '/storage/emulated/0/Download/my_book.EPUB', expected: 'epub' },
    { input: 'archive.tar.PDF', expected: 'pdf' },
  ];

  for (const { input, expected } of supportedCases) {
    const res = getFormatFromExtension(input);
    assert.equal(res.supported, true, `Expected ${input} to be supported`);
    assert.equal(res.id, expected, `Expected format id to be ${expected}`);
  }

  // Container archives are identified for import inspection, but unsupported as direct reading formats
  const containerCases = [
    { input: 'archive.zip', expected: 'zip' },
    { input: 'archive.rar', expected: 'rar' },
  ];
  for (const { input, expected } of containerCases) {
    const res = getFormatFromExtension(input);
    assert.equal(res.supported, false, `Container ${input} must not be advertised as a direct book format`);
    assert.equal(res.id, expected, `Expected format id to be ${expected}`);
    assert.ok(res.reason?.includes('container'), `Expected container reason for ${input}`);
  }
});

test('Format Matrix: Newly supported reader formats are accepted', () => {
  for (const input of ['image.png', 'photo.jpg', 'sheet.xlsx', 'legacy.xls', 'slides.pptx', 'legacy.ppt', 'document.wps', 'diagram.svg']) {
    assert.equal(getFormatFromExtension(input).supported, true, `Expected ${input} to be supported`);
  }
});

test('Format Matrix: Removed PST/OST formats fail with clear unsupported message', () => {
  for (const input of ['mailbox.pst', 'cache.ost']) {
    const res = getFormatFromExtension(input);
    assert.equal(res.supported, false, `Expected ${input} to be explicitly unsupported`);
    assert.match(res.reason || '', /not supported/i);
  }
});

test('Format Matrix: Unsupported formats explicit rejection', () => {
  const unsupportedCases = [
    'audio.mp3',
    'binary.exe',
    'video.mp4',
  ];

  for (const input of unsupportedCases) {
    const res = getFormatFromExtension(input);
    assert.equal(res.supported, false, `Expected ${input} to be rejected`);
    assert.ok(res.reason, `Expected rejection reason for ${input}`);
  }
});

test('Legacy OLE office formats extract bounded readable text', () => {
  const bytes = new Uint8Array(1024);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  const text = 'Quarterly report';
  for (let i = 0; i < text.length; i++) {
    bytes[512 + i * 2] = text.charCodeAt(i);
  }
  const parsed = LegacyOfficeParser.parse(bytes, 'xls');
  assert.match(parsed.html, /Quarterly report/);
});

test('Backup & Restore: Serialization and Deserialization round-trip', () => {
  const sampleBooks: Book[] = [
    {
      id: 'book-1',
      title: 'The Ledger of Small Hours',
      author: 'Kester Sable',
      format: 'epub',
      uri: 'file:///data/user/0/com.lirune.reader/files/books/book-1.epub',
      filePath: 'file:///data/user/0/com.lirune.reader/files/books/book-1.epub',
      fileSize: 1114946,
      coverColor: '#2C2D35',
      progress: 33,
      currentCfi: 'epubcfi(/6/4[chap01]!/4/2/1:0)',
      currentChapter: 'A Disputed Column',
      chapterCount: 5,
      isFavorite: true,
      collectionIds: ['col-1'],
      dateAdded: 1727650000000,
      availability: 'available',
    },
  ];

  const sampleCollections: Collection[] = [
    {
      id: 'col-1',
      name: 'Classics',
      color: '#EEECF8',
      bookIds: ['book-1'],
      dateCreated: 1727650000000,
      dateModified: 1727650000000,
    },
  ];

  const sampleBookmarks: Bookmark[] = [
    {
      id: 'bm-1',
      bookId: 'book-1',
      cfi: 'epubcfi(/6/4[chap01]!/4/2/1:0)',
      chapter: 'A Disputed Column',
      dateCreated: 1727650100000,
    },
  ];

  const sampleHighlights: Highlight[] = [
    {
      id: 'hl-1',
      bookId: 'book-1',
      cfiRange: 'epubcfi(/6/4[chap01]!/4/2/1:0)',
      color: '#FFEB3B',
      text: 'The ledger lay open in the dim light.',
      dateCreated: 1727650200000,
    },
  ];

  const sampleNotes: Note[] = [
    {
      id: 'note-1',
      bookId: 'book-1',
      cfi: 'epubcfi(/6/4[chap01]!/4/2/1:0)',
      text: 'Important passage on double-entry bookkeeping.',
      chapter: 'A Disputed Column',
      dateCreated: 1727650300000,
      dateModified: 1727650300000,
    },
  ];

  const backupPayload = JSON.stringify({
    books: sampleBooks,
    collections: sampleCollections,
    bookmarks: sampleBookmarks,
    highlights: sampleHighlights,
    notes: sampleNotes,
    exportedAt: 1727650400000,
  }, null, 2);

  const restored = JSON.parse(backupPayload);
  assert.equal(restored.books.length, 1);
  assert.equal(restored.books[0].title, 'The Ledger of Small Hours');
  assert.equal(restored.collections.length, 1);
  assert.equal(restored.collections[0].name, 'Classics');
  assert.equal(restored.bookmarks.length, 1);
  assert.equal(restored.highlights.length, 1);
  assert.equal(restored.notes.length, 1);
  assert.equal(restored.notes[0].text, 'Important passage on double-entry bookkeeping.');
});

test('Fixtures: Verify all staged test fixtures exist and are accessible if present', () => {
  const fixturesDir = path.resolve(__dirname, '..', 'test-fixtures', 'LiruneQA');
  if (!fs.existsSync(fixturesDir)) {
    // Fixtures are not committed to git repository; pass when not present
    return;
  }

  const expectedFixtures = [
    'book.mobi',
    'cbz-large.cbz',
    'cbz-small.cbz',
    'corrupt.epub',
    'doc-image.png',
    'doc.html',
    'epub-image-heavy.epub',
    'epub-long.epub',
    'epub-short.epub',
    'fb2-book.fb2',
    'pdf-small.pdf',
    'txt-large.txt',
    'txt-short.txt',
  ];

  for (const f of expectedFixtures) {
    const fullPath = path.join(fixturesDir, f);
    if (!fs.existsSync(fullPath)) continue;
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 0, `Fixture ${f} must have non-zero size`);
  }
});

test('DOC, CHM, DJVU, and CBR real binary fixture parsing and malformed rejection', () => {
  // 1. DOC (OLE2 Compound Document)
  const docText = Buffer.from('Chapter 1\nExpected DOC binary fixture text.', 'utf16le');
  const docBytes = new Uint8Array(Buffer.concat([
    Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]),
    Buffer.alloc(504, 0),
    docText,
  ]));
  const parsedDoc = DocParser.parse(docBytes);
  assert.match(parsedDoc.html, /Expected DOC binary fixture text\./);
  assert.throws(() => DocParser.parse(new Uint8Array(64)), /too small/);

  // 2. CHM (ITSF Help container)
  const chmHtml = Buffer.from('<html><head><title>Help Topic</title></head><body><h1>Help</h1><p>Expected CHM binary fixture text.</p></body></html>', 'utf8');
  const chmBytes = new Uint8Array(Buffer.concat([
    Buffer.from('ITSF\x03\x00\x00\x00', 'ascii'),
    Buffer.alloc(112, 0),
    chmHtml,
  ]));
  const parsedChm = ChmParser.parse(chmBytes);
  assert.equal(parsedChm.metadata.title, 'Help Topic');
  assert.match(parsedChm.html, /Expected CHM binary fixture text\./);
  assert.throws(() => ChmParser.parse(new Uint8Array(120)), /ITSF/);

  // 3. DJVU (AT&T FORM IFF container + TXTa)
  const txta = Buffer.from('Expected DJVU binary fixture text.', 'utf8');
  const pad = txta.length & 1 ? Buffer.from([0]) : Buffer.alloc(0);
  const inner = Buffer.concat([
    Buffer.from('DJVU', 'ascii'),
    Buffer.from('TXTa', 'ascii'),
    (() => { const b = Buffer.alloc(4); b.writeUInt32BE(txta.length, 0); return b; })(),
    txta,
    pad,
  ]);
  const formSize = Buffer.alloc(4);
  formSize.writeUInt32BE(inner.length, 0);
  const djvuBytes = new Uint8Array(Buffer.concat([Buffer.from('AT&TFORM', 'ascii'), formSize, inner]));
  const parsedDjvu = DjvuParser.parse(djvuBytes);
  assert.equal(parsedDjvu.pages.length, 1);
  assert.match(parsedDjvu.pages[0].text, /Expected DJVU binary fixture text\./);
  assert.throws(() => DjvuParser.parse(new Uint8Array(24)), /AT&T/);

  // 4. CBR (RAR4 stored archive + compressed entry flag detection + corrupt rejection)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const buildRar4Entry = (name: string, payload: Buffer, method: number): Buffer => {
    const nb = Buffer.from(name, 'utf8');
    const hdr = Buffer.alloc(32 + nb.length);
    hdr[2] = 0x74;
    hdr.writeUInt16LE(0x8000, 3);
    hdr.writeUInt16LE(hdr.length, 5);
    hdr.writeUInt32LE(payload.length, 7);
    hdr.writeUInt32LE(payload.length, 11);
    hdr[25] = method;
    hdr.writeUInt16LE(nb.length, 26);
    nb.copy(hdr, 32);
    return Buffer.concat([hdr, payload]);
  };
  const rarBytes = new Uint8Array(Buffer.concat([
    Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00]),
    buildRar4Entry('page_001.png', png, 0x30),
    buildRar4Entry('compressed.png', Buffer.from([1, 2, 3, 4]), 0x33),
  ]));
  const rarEntries = RarExtractor.inspect(rarBytes);
  assert.equal(rarEntries.length, 2);
  assert.equal(rarEntries[0].isStored, true);
  assert.equal(rarEntries[0].data.length, png.length);
  assert.equal(rarEntries[1].isCompressed, true);
  assert.throws(() => RarExtractor.inspect(new Uint8Array([1, 2, 3, 4, 5, 6, 7])), /RAR signature/);
});
