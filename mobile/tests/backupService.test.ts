import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { BackupService, sha256Hex } from '../services/storage/BackupService.ts';

const mockRepo = {
  getBooks: async () => [{ id: 'b1', title: 'Test Book', author: 'Author' }],
  getCollections: async () => [{ id: 'c1', name: 'Favorites' }],
  getAnnotations: async () => [{ id: 'a1', bookId: 'b1', text: 'My note' }],
  getPreference: async (key: string) => {
    if (key === 'appTheme') return 'dark';
    if (key === 'readerSettings') return { fontSize: 20 };
    return null;
  },
  setPreference: async (_key: string, _val: any) => {},
  saveAnnotation: async (_ann: any) => {},
};

test('exportLibrary produces valid JSON with version and metadata', async () => {
  const json = await BackupService.exportLibrary(mockRepo);
  assert.ok(typeof json === 'string');
  const parsed = JSON.parse(json);
  assert.equal(parsed.version, 1);
  assert.ok(Array.isArray(parsed.books));
  assert.equal(parsed.books.length, 1);
  assert.equal(parsed.books[0].title, 'Test Book');
  assert.equal(parsed.settings.appTheme, 'dark');
});

test('importLibrary round-trip restores settings and annotations', async () => {
  const savedSettings: Record<string, any> = {};
  const savedAnnotations: any[] = [];
  const trackingRepo = {
    ...mockRepo,
    setPreference: async (k: string, v: any) => { savedSettings[k] = v; },
    saveAnnotation: async (a: any) => { savedAnnotations.push(a); },
  };

  const json = await BackupService.exportLibrary(mockRepo);
  const result = await BackupService.importLibrary(json, trackingRepo);

  assert.equal(result.annotations, 1);
  assert.equal(savedSettings.appTheme, 'dark');
  assert.equal(savedAnnotations[0].text, 'My note');
});

test('importLibrary throws on invalid JSON or future version', async () => {
  await assert.rejects(
    async () => BackupService.importLibrary('not json', mockRepo),
    /Invalid backup file/
  );

  const futureBackup = JSON.stringify({ version: 999 });
  await assert.rejects(
    async () => BackupService.importLibrary(futureBackup, mockRepo),
    /Unsupported backup version/
  );
});

test('exportOfflineBundleZip and importOfflineBundleZip round-trip books, fonts, metadata, and verify checksums', async () => {
  const sampleBytes = new TextEncoder().encode('PK\x03\x04mock-epub-payload');
  const storedFiles = new Map<string, string>();
  const storedFonts: { id: string; name: string; extension: string; base64: string }[] = [];
  const savedBooks = new Map<string, any>([['b1', { id: 'b1', title: 'Test Book', author: 'Author', format: 'epub', uri: 'file:///books/b1.epub', originalName: 'test.epub', fileSize: sampleBytes.byteLength }]]);
  const repoA: any = {
    getBooks: async () => [...savedBooks.values()],
    getCollections: async () => [{ id: 'c1', name: 'Favorites' }],
    getAllBookmarks: async () => [{ id: 'bm1', bookId: 'b1', cfi: 'epubcfi(/6/2)', chapter: 'Ch 1', dateCreated: 100 }],
    getPreference: async (key: string) => (key === 'appTheme' ? 'dark' : null),
  };

  const { zipBase64, bundle } = await BackupService.exportOfflineBundleZip({
    repo: repoA,
    readBookBytes: async () => sampleBytes,
    listCustomFonts: async () => [{ id: 'font_1', name: 'MySerif', fontUri: 'file:///fonts/font_1.ttf' }],
    readFontBase64: async () => Buffer.from('AAEAAA').toString('base64'),
  });
  assert.equal(bundle.format, 'LIRUNE_OFFLINE_BACKUP_BUNDLE');
  assert.equal(bundle.bookFiles.length, 1);
  assert.equal(bundle.fontFiles.length, 1);

  const restoredBooks = new Map<string, any>();
  const repoB: any = {
    getBooks: async () => [...restoredBooks.values()],
    getBook: async (id: string) => restoredBooks.get(id) ?? null,
    addBook: async (b: any) => { restoredBooks.set(b.id, b); },
    updateBook: async (b: any) => { restoredBooks.set(b.id, b); },
    getCollections: async () => [],
    addCollection: async () => {},
    addBookmark: async () => {},
    setPreference: async () => {},
  };

  const result = await BackupService.importOfflineBundleZip(new Uint8Array(Buffer.from(zipBase64, 'base64')), {
    repo: repoB,
    saveBookBase64: async (bookId, ext, base64, bytes) => {
      const destPath = `file:///restored/${bookId}.${ext}`;
      storedFiles.set(destPath, base64);
      return { destPath, fileSize: bytes.byteLength };
    },
    saveCustomFont: async (id, name, extension, base64) => {
      storedFonts.push({ id, name, extension, base64 });
    },
  });

  assert.equal(result.books, 1);
  assert.equal(result.filesRestored, 1);
  assert.equal(result.fontsRestored, 1);
  assert.equal(restoredBooks.get('b1')?.availability, 'available');
  assert.equal(restoredBooks.get('b1')?.uri, 'file:///restored/b1.epub');
  assert.equal(storedFonts[0]?.name, 'MySerif');
});

test('importOfflineBundleZip rolls back created files and DB rows when post-import step fails', async () => {
  const sampleBytes = new TextEncoder().encode('PK\x03\x04rollback-payload');
  const books = new Map<string, any>([['b1', { id: 'b1', title: 'Rollback Book', author: 'Author', format: 'epub', uri: 'file:///books/b1.epub', originalName: 'rb.epub', fileSize: sampleBytes.byteLength }]]);
  const repoA: any = {
    getBooks: async () => [...books.values()],
    getCollections: async () => [{ id: 'c1', name: 'ToRollback' }],
    getAllBookmarks: async () => [{ id: 'bm1', bookId: 'b1', cfi: 'epubcfi(/6/2)', chapter: 'Ch 1', dateCreated: 100 }],
    getPreference: async (key: string) => (key === 'appTheme' ? 'oled' : null),
  };

  const { zipBase64 } = await BackupService.exportOfflineBundleZip({
    repo: repoA,
    readBookBytes: async () => sampleBytes,
    listCustomFonts: async () => [{ id: 'font_rb', name: 'FailFont', fontUri: 'file:///fonts/font_rb.ttf' }],
    readFontBase64: async () => Buffer.from('AAEAAA').toString('base64'),
  });

  const restoredBooks = new Map<string, any>();
  const restoredCollections = new Map<string, any>();
  const restoredBookmarks = new Map<string, any>();
  const prefs = new Map<string, any>([['appTheme', 'light']]);
  const filesOnDisk = new Set<string>();

  const repoB: any = {
    getBooks: async () => [...restoredBooks.values()],
    getBook: async (id: string) => restoredBooks.get(id) ?? null,
    addBook: async (b: any) => { restoredBooks.set(b.id, b); },
    removeBook: async (id: string) => { restoredBooks.delete(id); },
    updateBook: async (b: any) => { restoredBooks.set(b.id, b); },
    getCollections: async () => [...restoredCollections.values()],
    addCollection: async (c: any) => { restoredCollections.set(c.id, c); },
    removeCollection: async (id: string) => { restoredCollections.delete(id); },
    addBookmark: async (bm: any) => { restoredBookmarks.set(bm.id, bm); },
    removeBookmark: async (id: string) => { restoredBookmarks.delete(id); },
    getPreference: async (k: string, defVal: any) => (prefs.has(k) ? prefs.get(k) : defVal),
    setPreference: async (k: string, v: any) => { prefs.set(k, v); },
  };

  await assert.rejects(
    async () =>
      BackupService.importOfflineBundleZip(new Uint8Array(Buffer.from(zipBase64, 'base64')), {
        repo: repoB,
        saveBookBytes: async (bookId, ext, bytes) => {
          const destPath = `file:///restored/${bookId}.${ext}`;
          filesOnDisk.add(destPath);
          return { destPath, fileSize: bytes.byteLength };
        },
        deleteBookFile: async (destPath) => {
          filesOnDisk.delete(destPath);
        },
        saveCustomFont: async () => {
          throw new Error('Disk full while writing font');
        },
      }),
    /Disk full/
  );

  assert.equal(filesOnDisk.size, 0, 'Restored book files must be deleted after post-import failure');
  assert.equal(restoredBooks.size, 0, 'Restored DB books must be rolled back');
  assert.equal(restoredCollections.size, 0, 'Restored DB collections must be rolled back');
  assert.equal(restoredBookmarks.size, 0, 'Restored DB bookmarks must be rolled back');
  assert.equal(prefs.get('appTheme'), 'light', 'Prior preference must be restored on rollback');
});

test('inspectOfflineBundleZip rejects spoofed ZIP header _data sizes using actual decompressed bytes', async () => {
  const realBytes = new TextEncoder().encode('real-content-exceeding-spoofed-manifest-size');
  const manifest = {
    format: 'LIRUNE_OFFLINE_BACKUP_BUNDLE',
    version: 1,
    createdAt: new Date().toISOString(),
    metadata: {
      format: 'LIRUNE_METADATA_BACKUP',
      version: 1,
      exportedAt: new Date().toISOString(),
      books: [{ id: 'b1', title: 'Spoofed', author: 'A', format: 'epub' }],
      collections: [],
      settings: {},
      annotations: [],
    },
    // Manifest claims 4 bytes while the actual decompressed payload is larger
    bookFiles: [{ bookId: 'b1', entry: 'books/000000.epub', originalName: 'spoof.epub', size: 4, fingerprint: sha256Hex(realBytes) }],
    fontFiles: [],
  };

  const zip = new JSZip();
  zip.file('books/000000.epub', realBytes, { compression: 'DEFLATE' });
  zip.file('manifest.json', JSON.stringify(manifest));
  // Spoof _data metadata to pretend entry is only 4 bytes — inspect must catch real byte count (44) != 4
  const entry = zip.file('books/000000.epub') as any;
  if (entry && entry._data) {
    entry._data.uncompressedSize = 4;
  }
  const zipBytes = await zip.generateAsync({ type: 'uint8array' });

  await assert.rejects(
    async () => BackupService.inspectOfflineBundleZip(zipBytes),
    /failed metadata validation/
  );
});

test('importOfflineBundleZip streams 200 MB book entry with createBookStreamWriter within bounded memory', async () => {
  const SIZE_200MB = 200 * 1024 * 1024;
  // Repetitive zeros compress tiny in ZIP (~200 KB) while decompressing to an exact 200 MB payload stream
  const chunk64k = new Uint8Array(64 * 1024);
  chunk64k[0] = 0x50;
  chunk64k[1] = 0x4b;
  const fullPayload = new Uint8Array(SIZE_200MB);
  for (let offset = 0; offset < SIZE_200MB; offset += chunk64k.byteLength) {
    fullPayload.set(chunk64k, offset);
  }
  const expectedSha = crypto.createHash('sha256').update(fullPayload).digest('hex');

  const zip = new JSZip();
  const manifest = {
    format: 'LIRUNE_OFFLINE_BACKUP_BUNDLE',
    version: 1,
    createdAt: new Date().toISOString(),
    metadata: {
      format: 'LIRUNE_METADATA_BACKUP',
      version: 1,
      exportedAt: new Date().toISOString(),
      books: [{ id: 'big200', title: 'Large Comic', author: 'Tester', format: 'cbz' }],
      collections: [],
      settings: {},
      annotations: [],
    },
    bookFiles: [{ bookId: 'big200', entry: 'books/000000.cbz', originalName: 'large.cbz', size: SIZE_200MB, fingerprint: expectedSha }],
    fontFiles: [],
  };
  zip.file('books/000000.cbz', fullPayload, { compression: 'STORE' });
  zip.file('manifest.json', JSON.stringify(manifest));
  const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' });

  const restoredBooks = new Map<string, any>();
  const repo: any = {
    getBooks: async () => [...restoredBooks.values()],
    getBook: async (id: string) => restoredBooks.get(id) ?? null,
    addBook: async (b: any) => { restoredBooks.set(b.id, b); },
    removeBook: async (id: string) => { restoredBooks.delete(id); },
    updateBook: async (b: any) => { restoredBooks.set(b.id, b); },
    getCollections: async () => [],
    setPreference: async () => {},
  };

  let streamedBytes = 0;
  let chunkCount = 0;
  const heapBefore = process.memoryUsage().heapUsed;
  let peakHeapDelta = 0;

  const summary = await BackupService.importOfflineBundleZip(zipBytes, {
    repo,
    createBookStreamWriter: async (bookId, ext) => ({
      writeChunk: async (chunk) => {
        streamedBytes += chunk.byteLength;
        chunkCount++;
        const delta = process.memoryUsage().heapUsed - heapBefore;
        if (delta > peakHeapDelta) peakHeapDelta = delta;
      },
      commit: async () => ({ destPath: `file:///restored/${bookId}.${ext}`, fileSize: streamedBytes }),
      abort: async () => {},
    }),
  });

  assert.equal(summary.filesRestored, 1);
  assert.equal(streamedBytes, SIZE_200MB);
  assert.ok(chunkCount > 1, 'Expected streamed chunk writes rather than a single monolithic write');
  assert.ok(peakHeapDelta < 180 * 1024 * 1024, `Expected streamed heap delta < 180 MB, saw ${Math.round(peakHeapDelta / (1024 * 1024))} MB`);
});
