'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MetadataOverrides = require('../../shared/metadataOverrides.js');

const ROOT = path.resolve(__dirname, '../..');

test('3.1 applyMetadataEdits records edited fields and preserves user overrides on re-scan/re-import', () => {
  const original = {
    id: 'book-1',
    title: 'Raw Filename Title',
    author: 'Unknown',
    description: '',
    coverDataUrl: 'data:image/jpeg;base64,OLD',
    metadata: { publisher: '', series: '', tags: [] },
  };

  const editPatch = MetadataOverrides.applyMetadataEdits(original, {
    title: 'Custom Edited Title',
    author: 'Edited Author',
    description: 'My notes on edition',
    publisher: 'Indie Press',
    series: 'Cycle One',
    seriesIndex: 2,
    tags: ['sci-fi', 'favorite'],
    coverAction: 'remove',
  });

  const editedBook = {
    ...original,
    title: 'Custom Edited Title',
    author: 'Edited Author',
    description: 'My notes on edition',
    coverDataUrl: null,
    series: 'Cycle One',
    seriesIndex: 2,
    isMetadataEdited: editPatch.isMetadataEdited,
    metadataOverrides: editPatch.metadataOverrides,
    metadata: editPatch.metadata,
  };

  const extractedFromRescan = {
    title: 'Extracted Title Should Not Overwrite',
    author: 'Extracted Author',
    description: 'Extracted description',
    coverDataUrl: 'data:image/jpeg;base64,NEW_EXTRACTED',
    metadata: {
      publisher: 'Extracted Publisher',
      series: 'Extracted Series',
      seriesIndex: 99,
      tags: ['extracted-tag'],
    },
  };

  const merged = MetadataOverrides.mergeExtractedMetadata(editedBook, extractedFromRescan);
  assert.equal(merged.title, 'Custom Edited Title');
  assert.equal(merged.author, 'Edited Author');
  assert.equal(merged.description, 'My notes on edition');
  assert.equal(merged.coverDataUrl, null);
  assert.equal(merged.metadata.publisher, 'Indie Press');
  assert.equal(merged.metadata.series, 'Cycle One');
  assert.equal(merged.metadata.seriesIndex, 2);
  assert.deepEqual(merged.metadata.tags, ['sci-fi', 'favorite']);
  assert.equal(merged.metadata.isMetadataEdited, true);
  assert.equal(merged.metadata.metadataOverrides.cover, true);
});

test('3.1 Desktop Book Details modal exposes Remove cover button and persists metadataOverrides in backup', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js/library.js'), 'utf8');

  assert.match(html, /id="details-reset-cover-btn"/);
  assert.match(html, /src="shared\/metadataOverrides\.js"/);
  assert.match(libraryJs, /detailsResetCoverBtn\?\.addEventListener\('click'/);
  assert.match(libraryJs, /applyMetadataEdits/);
  assert.match(libraryJs, /readBookOverrideMap/);
  assert.match(libraryJs, /mergeMetadataRespectingOverrides/);
});
