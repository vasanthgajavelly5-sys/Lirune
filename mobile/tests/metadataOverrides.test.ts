import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import metadataOverrides from '../../shared/metadataOverrides.js';
import { BackupService } from '../services/storage/BackupService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('3.1 Mobile BookDetailsModal includes seriesIndex & remove cover and respects metadataOverrides on backfill', () => {
  const modalSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/BookDetailsModal.tsx'), 'utf8');
  const indexSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');
  const storeSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'state/libraryStore.ts'), 'utf8');

  assert.match(modalSrc, /accessibilityLabel="Series number"/);
  assert.match(modalSrc, /onRemoveCover/);
  assert.match(modalSrc, /Remove cover/);
  assert.match(indexSrc, /handleRemoveBookCover/);
  assert.match(indexSrc, /metadataOverrides/);
  assert.match(storeSrc, /metadata\?\.metadataOverrides[\s\S]*?cover === true/);
  assert.match(storeSrc, /mergeExtractedMetadata/);
});

test('3.1 metadataOverrides survives mobile BackupService export/import round-trip and protects edited fields', async () => {
  const edit = metadataOverrides.applyMetadataEdits(
    { id: 'b-edit', title: 'Old', author: 'Old', metadata: {} },
    { title: 'My Custom Title', series: 'Custom Saga', seriesIndex: 3, tags: ['curated'], coverAction: 'custom' }
  );
  const editedBook = {
    id: 'b-edit',
    title: 'My Custom Title',
    author: 'Edited Author',
    format: 'epub',
    uri: 'file:///books/b-edit.epub',
    fileSize: 100,
    coverUrl: 'file:///covers/custom.jpg',
    metadata: edit.metadata,
  };

  const exportedJson = await BackupService.exportLibrary({
    getBooks: async () => [editedBook],
    getCollections: async () => [],
    getAllBookmarks: async () => [],
    getAllHighlights: async () => [],
    getAllNotes: async () => [],
    getPreference: async () => null,
  });

  const restoredBooks: any[] = [];
  await BackupService.importLibrary(exportedJson, {
    getBooks: async () => restoredBooks,
    addBook: async (b: any) => { restoredBooks.push(b); },
    getCollections: async () => [],
    setPreference: async () => {},
  });

  assert.equal(restoredBooks.length, 1);
  assert.equal((restoredBooks[0].metadata as any).isMetadataEdited, true);
  assert.equal((restoredBooks[0].metadata as any).metadataOverrides.title, true);
  assert.equal((restoredBooks[0].metadata as any).metadataOverrides.cover, true);

  const remerged = metadataOverrides.mergeExtractedMetadata(restoredBooks[0], {
    title: 'Re-extracted Raw Title',
    coverUrl: 'file:///covers/extracted.jpg',
    metadata: { series: 'Wrong Series', seriesIndex: 1, tags: ['raw'] },
  });
  assert.equal(remerged.title, 'My Custom Title');
  assert.equal((remerged.metadata as any).series, 'Custom Saga');
  assert.equal((remerged.metadata as any).seriesIndex, 3);
  assert.deepEqual((remerged.metadata as any).tags, ['curated']);
});
