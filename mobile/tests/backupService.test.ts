import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BackupService } from '../services/storage/BackupService.ts';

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
