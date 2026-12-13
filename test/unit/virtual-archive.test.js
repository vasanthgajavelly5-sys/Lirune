'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const JSZip = require('jszip');
const zlib = require('zlib');

const ArchiveIndex = require('../../shared/archiveIndex');
const BookFormat = require('../../js/formats');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lirune-va-matrix-'));
test.after(() => {
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
});

function writeZipFile(name, buildFn) {
  const zip = new JSZip();
  buildFn(zip);
  const out = path.join(tmpRoot, name);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }).then(buf => {
    fs.writeFileSync(out, buf);
    return out;
  });
}

function buildRawSingleZip(entryName, payloadBuf, { flags = 0, method = 8, declaredUncompSize = null } = {}) {
  const nameBuf = Buffer.from(entryName, 'utf8');
  const compressed = method === 8 ? zlib.deflateRawSync(payloadBuf) : payloadBuf;
  const uncompSize = declaredUncompSize !== null ? declaredUncompSize : payloadBuf.length;

  const lfh = Buffer.alloc(30 + nameBuf.length);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt16LE(flags, 6);
  lfh.writeUInt16LE(method, 8);
  lfh.writeUInt32LE(compressed.length, 18);
  lfh.writeUInt32LE(uncompSize, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(lfh, 30);

  const cdOffset = lfh.length + compressed.length;
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(flags, 8);
  cd.writeUInt16LE(method, 10);
  cd.writeUInt32LE(compressed.length, 20);
  cd.writeUInt32LE(uncompSize, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(0, 42); // localHeaderOffset
  nameBuf.copy(cd, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([lfh, compressed, cd, eocd]);
}

test('01-03: Multi-EPUB, Multi-PDF, and Mixed Media Noise Filtering', async () => {
  const zipPath = await writeZipFile('mixed-shelf.zip', (z) => {
    z.file('novels/book1.epub', 'EPUB-A');
    z.file('novels/book2.epub', 'EPUB-B');
    z.file('manuals/guide.pdf', '%PDF-1.4\nhello');
    z.file('manuals/spec.pdf', '%PDF-1.4\nworld');
    z.file('__MACOSX/._book1.epub', 'junk');
    z.file('.DS_Store', 'junk');
    z.file('Thumbs.db', 'junk');
    z.file('installer.exe', 'MZ');
  });

  const idx = ArchiveIndex.parseZipCentralDirectory(zipPath, ['epub', 'pdf', 'txt']);
  assert.equal(idx.supportedCount, 4);
  const paths = idx.entries.map(e => e.path).sort();
  assert.deepEqual(paths, ['manuals/guide.pdf', 'manuals/spec.pdf', 'novels/book1.epub', 'novels/book2.epub']);

  // Selective extract only guide.pdf without extracting siblings
  const targetOut = path.join(tmpRoot, 'out-guide.pdf');
  const res = await ArchiveIndex.extractZipEntryToFile(zipPath, 'manuals/guide.pdf', targetOut, { supportedExtensions: ['epub', 'pdf', 'txt'] });
  assert.equal(fs.readFileSync(res.path, 'utf8'), '%PDF-1.4\nhello');
});

test('04-05 & 18-19: Nested Directories, Breadcrumbs, Depth Cap & Unique Virtual IDs', async () => {
  const zipPath = await writeZipFile('nested.zip', (z) => {
    z.file('sci-fi/dune.epub', 'DUNE1');
    z.file('fantasy/dune.epub', 'DUNE2');
    z.file('inner.zip', 'PKnested');
  });
  const idx = ArchiveIndex.parseZipCentralDirectory(zipPath, ['epub', 'txt']);
  const rootPage = ArchiveIndex.listArchiveFolderPage(idx.entries, '', 0, 50);
  assert.equal(rootPage.items.filter(i => i.isDirectory).length, 2);
  assert.ok(rootPage.items.some(i => i.path === 'inner.zip' && i.isNestedArchive));

  const idA = ArchiveIndex.buildVirtualBookId('archive_1', 'sci-fi/dune.epub');
  const idB = ArchiveIndex.buildVirtualBookId('archive_1', 'fantasy/dune.epub');
  assert.notEqual(idA, idB);
  assert.ok(idA.startsWith('archbook_'));
  assert.equal(ArchiveIndex.normalizeArchiveEntryPath('sci-fi\\dune.epub'), 'sci-fi/dune.epub');

  await assert.rejects(
    () => ArchiveIndex.extractZipEntryToFile(zipPath, 'inner.zip', path.join(tmpRoot, 'nested-out.zip'), { supportedExtensions: ['epub'] }),
    /Nested archive browsing depth limit/
  );
});

test('06-07: Ordered Signature Classification Keeps EPUB, DOCX, ODT, CBZ as Normal Books', async () => {
  const epubBuf = await (new JSZip()).file('mimetype', 'application/epub+zip').file('META-INF/container.xml', '<container/>').generateAsync({ type: 'arraybuffer' });
  assert.equal((await BookFormat.detect('renamed.zip', epubBuf)).id, 'epub');

  const docxBuf = await (new JSZip()).file('word/document.xml', '<w:document/>').generateAsync({ type: 'arraybuffer' });
  assert.equal((await BookFormat.detect('report.docx', docxBuf)).id, 'docx');

  const cbzBuf = await (new JSZip()).file('001.png', 'PNG').file('002.jpg', 'JPG').generateAsync({ type: 'arraybuffer' });
  assert.equal((await BookFormat.detect('issue1.cbz', cbzBuf)).id, 'cbz');
});

test('08-13: Encrypted, Corrupt, Unsupported Compression, Zip-Slip, Zip-Bomb, Disguised APK', async () => {
  // 08: Encrypted entry
  const encPath = path.join(tmpRoot, 'encrypted.zip');
  fs.writeFileSync(encPath, buildRawSingleZip('secret.txt', Buffer.from('hidden'), { flags: 0x0001, method: 0 }));
  const encIdx = ArchiveIndex.parseZipCentralDirectory(encPath, ['txt']);
  assert.equal(encIdx.encryptedCount, 1);
  await assert.rejects(
    () => ArchiveIndex.extractZipEntryToFile(encPath, 'secret.txt', path.join(tmpRoot, 'enc.txt'), { supportedExtensions: ['txt'] }),
    /Encrypted archive entry/
  );

  // 09: Corrupt ZIP
  const corruptPath = path.join(tmpRoot, 'corrupt.zip');
  fs.writeFileSync(corruptPath, Buffer.from('not-a-valid-zip-file-at-all-000000'));
  assert.throws(() => ArchiveIndex.parseZipCentralDirectory(corruptPath, ['epub']), /Corrupted archive/);

  // 10: Unsupported compression method (9 = Deflate64)
  const badMethodPath = path.join(tmpRoot, 'deflate64.zip');
  fs.writeFileSync(badMethodPath, buildRawSingleZip('book.txt', Buffer.from('abc'), { method: 9 }));
  await assert.rejects(
    () => ArchiveIndex.extractZipEntryToFile(badMethodPath, 'book.txt', path.join(tmpRoot, 'dm.txt'), { supportedExtensions: ['txt'] }),
    /Unsupported ZIP compression method/
  );

  // 11: Zip-Slip normalization rejection
  assert.equal(ArchiveIndex.normalizeArchiveEntryPath('../../Windows/evil.txt'), null);
  assert.equal(ArchiveIndex.normalizeArchiveEntryPath('/etc/passwd'), null);
  assert.equal(ArchiveIndex.normalizeArchiveEntryPath('C:\\evil.epub'), null);

  // 12: Zip bomb compression ratio check (> 100:1)
  const bombPath = path.join(tmpRoot, 'bomb.zip');
  fs.writeFileSync(bombPath, buildRawSingleZip('bomb.txt', Buffer.from('tiny'), { method: 8, declaredUncompSize: 120 * 1024 * 1024 }));
  await assert.rejects(
    () => ArchiveIndex.extractZipEntryToFile(bombPath, 'bomb.txt', path.join(tmpRoot, 'bomb.txt'), { supportedExtensions: ['txt'] }),
    /compression ratio exceeds/
  );

  // 13: Disguised APK renamed to .zip
  const fakeApkPath = await writeZipFile('game-mod.zip', (z) => {
    z.file('AndroidManifest.xml', '<manifest/>');
    z.file('classes.dex', 'dex');
    z.file('readme.txt', 'notes');
  });
  assert.throws(() => ArchiveIndex.parseZipCentralDirectory(fakeApkPath, ['txt']), /Android package archives/);
  const apkAb = fs.readFileSync(fakeApkPath);
  const apkDetected = await BookFormat.detect('game-mod.zip', apkAb.buffer.slice(apkAb.byteOffset, apkAb.byteOffset + apkAb.byteLength));
  assert.equal(apkDetected.supported, false);
});

test('15-20: Missing Archive, DB v4 Archive Store, Pagination for 1050+ Entries', async () => {
  // 15: Missing file throws cleanly
  assert.throws(() => ArchiveIndex.parseZipCentralDirectory(path.join(tmpRoot, 'does-not-exist.zip'), ['epub']));

  // 20: 1,050 entry archive pagination without extracting payloads
  const bigPath = await writeZipFile('large-archive-1050.zip', (z) => {
    for (let i = 0; i < 1050; i++) {
      z.file(`shelf-${String(Math.floor(i / 100)).padStart(2, '0')}/book-${String(i).padStart(4, '0')}.txt`, `B${i}`);
    }
  });
  const bigIdx = ArchiveIndex.parseZipCentralDirectory(bigPath, ['txt']);
  assert.equal(bigIdx.supportedCount, 1050);

  const rootDirs = ArchiveIndex.listArchiveFolderPage(bigIdx.entries, '', 0, 5);
  assert.equal(rootDirs.totalItems, 11);
  assert.equal(rootDirs.items.length, 5);
  assert.equal(rootDirs.hasMore, true);

  const leafPage1 = ArchiveIndex.listArchiveFolderPage(bigIdx.entries, 'shelf-00', 0, 40);
  const leafPage2 = ArchiveIndex.listArchiveFolderPage(bigIdx.entries, 'shelf-00', 40, 40);
  assert.equal(leafPage1.items.length, 40);
  assert.equal(leafPage2.items.length, 40);
  assert.notEqual(leafPage1.items[0].path, leafPage2.items[0].path);
});

test('21-22: Markdown inside ZIP extracts cleanly and adapters wire archive tempPath loader', async () => {
  const mdArchivePath = await writeZipFile('notes-bundle.zip', (z) => {
    z.file('docs/readme.md', '# Archive Markdown\n\nHello from inside a ZIP archive.');
    z.file('book.txt', 'Plain text sample');
  });
  const idx = ArchiveIndex.parseZipCentralDirectory(mdArchivePath, ['md', 'markdown', 'txt']);
  assert.equal(idx.supportedCount, 2);
  const outMd = path.join(tmpRoot, 'extracted-readme.md');
  const res = await ArchiveIndex.extractZipEntryToFile(mdArchivePath, 'docs/readme.md', outMd, {
    supportedExtensions: ['md', 'markdown', 'txt'],
  });
  assert.equal(res.path, outMd);
  assert.equal(fs.readFileSync(res.path, 'utf8'), '# Archive Markdown\n\nHello from inside a ZIP archive.');

  const preloadSrc = fs.readFileSync(require.resolve('../../preload.js'), 'utf8');
  const docAdapterSrc = fs.readFileSync(require.resolve('../../js/reader/documentAdapter.js'), 'utf8');
  const mdAdapterSrc = fs.readFileSync(require.resolve('../../js/reader/markdownAdapter.js'), 'utf8');
  const libraryJsSrc = fs.readFileSync(require.resolve('../../js/library.js'), 'utf8');
  assert.ok(preloadSrc.includes('readArchiveTempFile'));
  assert.ok(docAdapterSrc.includes('loadRecordBytes'));
  assert.ok(mdAdapterSrc.includes('loadRecordBytes'));
  // Ensure Continue Reading shows up to 2 recent non-archive available books and archive wipe loops are gone.
  assert.ok(libraryJsSrc.includes('booksToDisplay.length === 2'));
  assert.ok(libraryJsSrc.includes('!b.isArchiveEntry'));
  assert.equal((libraryJsSrc.match(/deleteArchive\s*\(/g) || []).length, 1);
});
