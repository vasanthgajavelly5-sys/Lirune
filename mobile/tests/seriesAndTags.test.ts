import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseOpfMetadata } from '../services/epub/package.ts';
import { BackupService } from '../services/storage/BackupService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('3.3 OPF parser extracts calibre:series content attribute, seriesIndex, and dc:subject tags', () => {
  const opf = `<?xml version="1.0" encoding="utf-8"?>
  <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title>Children of Dune</dc:title>
      <dc:creator>Frank Herbert</dc:creator>
      <dc:subject>Science Fiction</dc:subject>
      <dc:subject>Classic</dc:subject>
      <dc:subject>Science Fiction</dc:subject>
      <meta name="calibre:series" content="Dune" />
      <meta name="calibre:series_index" content="3" />
    </metadata>
    <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest>
    <spine><itemref idref="nav"/></spine>
  </package>`;
  const meta = parseOpfMetadata(opf, 'OEBPS/content.opf');
  assert.equal(meta.series, 'Dune');
  assert.equal(meta.seriesIndex, 3);
  assert.deepEqual(meta.subjects, ['Science Fiction', 'Classic']);
});

test('3.3 Mobile Library supports series grouping, tag chip filter, add/remove tags, and series sort placing standalone books last', () => {
  const indexSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');
  const detailsSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/BookDetailsModal.tsx'), 'utf8');
  const storeSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'state/libraryStore.ts'), 'utf8');
  const extractorSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/metadata/MetadataExtractor.ts'), 'utf8');

  assert.match(indexSrc, /groupBySeries/);
  assert.match(indexSrc, /selectedTag/);
  assert.match(indexSrc, /All Tags/);
  assert.match(indexSrc, /Standalone/);
  assert.match(indexSrc, /if \(!aSeries && bSeries\) return 1;/);
  assert.match(detailsSrc, /onUpdateTags/);
  assert.match(detailsSrc, /Remove tag/);
  assert.match(storeSrc, /setGroupBySeries:/);
  assert.match(storeSrc, /setSelectedTag:/);
  assert.match(extractorSrc, /opfMetadata\.subjects/);
  assert.match(extractorSrc, /readComicInfoTag\(info, 'Tags'\)/);
});

test('3.3 Series and tags round-trip cleanly through mobile BackupService export/import', async () => {
  const json = await BackupService.exportLibrary({
    getBooks: async () => [
      {
        id: 'b-st',
        title: 'Foundations Edge',
        author: 'Isaac Asimov',
        format: 'epub',
        uri: 'file:///books/fe.epub',
        fileSize: 420,
        metadata: {
          series: 'Foundation',
          seriesIndex: 4,
          tags: ['sci-fi', 'galactic'],
        },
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

  assert.equal(restored[0].metadata.series, 'Foundation');
  assert.equal(restored[0].metadata.seriesIndex, 4);
  assert.deepEqual(restored[0].metadata.tags, ['sci-fi', 'galactic']);
});
