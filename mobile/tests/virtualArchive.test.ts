import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildVirtualArchiveBookId,
  getFormatFromExtension,
  isArchiveContainerFilename,
} from '../models/Book.ts';

const MOBILE_ROOT = process.cwd();

test('Virtual Archive Book IDs are deterministic per archive + path and isolate subfolders', () => {
  const idA = buildVirtualArchiveBookId('archive_abc', 'dirA/novel.epub');
  const idB = buildVirtualArchiveBookId('archive_abc', 'dirB/novel.epub');
  const idSame = buildVirtualArchiveBookId('archive_abc', 'dirA/novel.epub');
  assert.ok(idA.startsWith('archbook::archive_abc::'));
  assert.equal(idA, idSame);
  assert.notEqual(idA, idB);
});

test('Archive filename classifier leaves book formats (.epub, .cbz, .docx) intact', () => {
  assert.equal(isArchiveContainerFilename('library.zip'), true);
  assert.equal(isArchiveContainerFilename('collection.7z'), true);
  assert.equal(isArchiveContainerFilename('archive.rar'), true);
  assert.equal(isArchiveContainerFilename('novel.epub'), false);
  assert.equal(isArchiveContainerFilename('comic.cbz'), false);
  assert.equal(isArchiveContainerFilename('report.docx'), false);
  const epubFmt = getFormatFromExtension('book.epub');
  assert.equal(epubFmt.id, 'epub');
  assert.equal(epubFmt.supported, true);
});

test('SQLite schema v4 adds archives, progress, and FK-cascading archive_annotations tables', () => {
  const dbSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/database/Database.ts'), 'utf8');
  assert.ok(dbSrc.includes('CREATE TABLE IF NOT EXISTS archives'));
  assert.ok(dbSrc.includes('CREATE TABLE IF NOT EXISTS archive_reading_progress'));
  assert.ok(dbSrc.includes('CREATE TABLE IF NOT EXISTS archive_annotations'));
  assert.ok(dbSrc.includes('FOREIGN KEY (archiveId) REFERENCES archives(id) ON DELETE CASCADE'));
  assert.ok(dbSrc.includes('INSERT INTO schema_versions (version, applied_at) VALUES (4, unixepoch())'));
});

test('Native Kotlin ArchiveBrowser exposes selective extractEntryToTemp and cleanupTempFile', () => {
  const kt = fs.readFileSync(path.join(MOBILE_ROOT, 'plugins/native/lirune-storage/ArchiveBrowser.kt'), 'utf8');
  assert.ok(kt.includes('suspend fun extractEntryToTemp'));
  assert.ok(kt.includes('fun cleanupTempFile'));
  assert.ok(kt.includes('archive_temp'));
});

test('Android Library UI removes standalone Open without importing and wires ArchiveFolderModal', () => {
  const libIndex = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');
  assert.ok(!libIndex.includes('Open file without importing'));
  assert.ok(!libIndex.includes('handleOpenDirect'));
  assert.ok(libIndex.includes('ArchiveFolderModal'));
  const readerStore = fs.readFileSync(path.join(MOBILE_ROOT, 'state/readerStore.ts'), 'utf8');
  assert.ok(readerStore.includes('cleanupArchiveTemp'));
});
