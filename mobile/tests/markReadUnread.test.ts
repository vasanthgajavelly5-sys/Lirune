import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BackupService } from '../services/storage/BackupService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('3.2 Mobile Finished filter, Continue Reading exclusion, context/details actions, Undo toast, and statistics count', () => {
  const modelsSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'models/Book.ts'), 'utf8');
  const indexSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');
  const contextSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/BookContextSheet.tsx'), 'utf8');
  const detailsSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/BookDetailsModal.tsx'), 'utf8');
  const toastSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/LiruneToast.tsx'), 'utf8');
  const storeSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'state/libraryStore.ts'), 'utf8');
  const statsSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/statistics.tsx'), 'utf8');

  assert.match(modelsSrc, /finishedAt\?: number/);
  assert.match(modelsSrc, /'all' \| 'reading' \| 'favorites' \| 'finished'/);

  assert.match(indexSrc, /case 'finished':/);
  assert.match(indexSrc, /id: 'finished', label: 'Finished'/);
  assert.match(indexSrc, /!b\.finishedAt[\s\S]*?b\.progress < 100/);
  assert.match(indexSrc, /label: 'Undo'/);

  assert.match(contextSrc, /Mark as Unread/);
  assert.match(contextSrc, /Mark as Finished/);
  assert.match(detailsSrc, /onToggleFinished/);
  assert.match(toastSrc, /actionLabel/);
  assert.match(storeSrc, /toggleFinished:/);
  assert.match(storeSrc, /restoreFinishedSnapshot:/);
  assert.match(statsSrc, /Boolean\(book\.finishedAt\) \|\| book\.progress >= 100/);
});

test('3.2 finishedAt survives mobile BackupService export/import round-trip', async () => {
  const finishedAt = 1766200000000;
  const json = await BackupService.exportLibrary({
    getBooks: async () => [
      {
        id: 'b-fin',
        title: 'Completed Book',
        author: 'Author',
        format: 'epub',
        uri: 'file:///books/fin.epub',
        fileSize: 512,
        progress: 100,
        finishedAt,
        metadata: { finishedAt },
      },
    ],
    getCollections: async () => [],
    getAllBookmarks: async () => [],
    getAllHighlights: async () => [],
    getAllNotes: async () => [],
    getPreference: async () => null,
  });

  const restored: any[] = [];
  await BackupService.importLibrary(json, {
    getBooks: async () => restored,
    addBook: async (b: any) => { restored.push(b); },
    getCollections: async () => [],
    setPreference: async () => {},
  });

  assert.equal(restored.length, 1);
  assert.equal(restored[0].finishedAt, finishedAt);
  assert.equal(restored[0].progress, 100);
});
