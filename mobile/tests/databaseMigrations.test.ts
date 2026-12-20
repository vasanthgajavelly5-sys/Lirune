import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native' || specifier === 'expo-sqlite' || specifier === 'expo-file-system/legacy') {
      return { url: `mock:${specifier}`, shortCircuit: true };
    }
    if (specifier === './BookRepository') {
      const target = path.resolve(import.meta.dirname, '..', 'repositories', 'BookRepository.ts');
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
    if (specifier.startsWith('@/')) {
      const target = path.resolve(import.meta.dirname, '..', specifier.slice(2)) + '.ts';
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:react-native') {
      return { format: 'module', source: 'export const Platform = { OS: "android" };', shortCircuit: true };
    }
    if (url === 'mock:expo-sqlite') {
      return { format: 'module', source: 'export async function openDatabaseAsync() { return null; }', shortCircuit: true };
    }
    if (url === 'mock:expo-file-system/legacy') {
      return { format: 'module', source: 'export const documentDirectory = ""; export const cacheDirectory = ""; export async function deleteAsync() {}', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { initSchema, executeClearAllData, CLEAR_USER_DATA_TABLES } = await import('../services/database/Database.ts');

function wrapSqlite(rawDb: DatabaseSync) {
  return {
    async execAsync(sql: string) {
      rawDb.exec(sql);
    },
    async getAllAsync<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      return rawDb.prepare(sql).all(...(params as (string | number | null | Uint8Array)[])) as T[];
    },
    async runAsync(sql: string, params: unknown[] = []) {
      return rawDb.prepare(sql).run(...(params as (string | number | null | Uint8Array)[]));
    },
  } as unknown as Parameters<typeof initSchema>[0];
}

test('2.2: migrates v1, v2-partial, and v3 SQLite fixtures safely and idempotently with single-quoted SQL and linked URIs', async () => {
  // 1. v1 fixture (legacy books table before v2/v3/v4, including managed file, content:// linked URI, and null/empty paths)
  const v1Raw = new DatabaseSync(':memory:');
  v1Raw.exec(`
    CREATE TABLE books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT,
      description TEXT,
      format TEXT NOT NULL,
      uri TEXT NOT NULL,
      filePath TEXT,
      fileSize INTEGER DEFAULT 0,
      coverUrl TEXT,
      coverColor TEXT,
      progress REAL DEFAULT 0,
      currentCfi TEXT,
      currentChapter TEXT,
      chapterCount INTEGER DEFAULT 0,
      isFavorite INTEGER DEFAULT 0,
      collectionIds TEXT DEFAULT '[]',
      dateAdded INTEGER NOT NULL,
      lastReadDate INTEGER,
      metadata TEXT DEFAULT '{}'
    );
    CREATE TABLE schema_versions (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO books (id, title, author, format, uri, filePath, fileSize, dateAdded, metadata)
    VALUES
      ('b1', 'Managed Book', 'Alice', 'epub', '/data/books/b1.epub', '/data/books/b1.epub', 1024, 1700000000, '{"series":"S"}'),
      ('b2', 'Linked Book', 'Bob', 'pdf', 'content://com.android.externalstorage/doc/b2.pdf', NULL, 2048, 1700000100, '{}'),
      ('b3', 'Null Path Book', 'Cara', 'txt', '', NULL, 0, 1700000200, '{}');
  `);

  const v1Db = wrapSqlite(v1Raw);
  await initSchema(v1Db);

  const v1Versions = v1Raw.prepare('SELECT version FROM schema_versions ORDER BY version').all() as { version: number }[];
  assert.deepEqual(v1Versions.map((v) => v.version), [2, 3, 4, 5]);

  const v1Books = v1Raw.prepare('SELECT id, authors, meta_json FROM books ORDER BY id').all() as { id: string; authors: string; meta_json: string }[];
  assert.equal(v1Books[0].authors, 'Alice');
  assert.equal(v1Books[0].meta_json, '{"series":"S"}');

  const bookFiles = v1Raw.prepare('SELECT book_id, mode, path_or_uri, seekable FROM book_files ORDER BY book_id').all() as {
    book_id: string;
    mode: string;
    path_or_uri: string;
    seekable: number;
  }[];
  assert.deepEqual(bookFiles.map((r) => ({ ...r })), [
    { book_id: 'b1', mode: 'managed', path_or_uri: '/data/books/b1.epub', seekable: 1 },
    { book_id: 'b2', mode: 'linked', path_or_uri: 'content://com.android.externalstorage/doc/b2.pdf', seekable: 0 },
  ]);

  // Running twice changes nothing
  await initSchema(v1Db);
  const v1VersionsAfter = v1Raw.prepare('SELECT version FROM schema_versions ORDER BY version').all() as { version: number }[];
  assert.deepEqual(v1VersionsAfter.map((v) => v.version), [2, 3, 4, 5]);

  // 2. v2-partial fixture (some v2 columns present, schema_versions lacks v2)
  const v2PartialRaw = new DatabaseSync(':memory:');
  v2PartialRaw.exec(`
    CREATE TABLE books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT,
      format TEXT NOT NULL,
      uri TEXT NOT NULL,
      filePath TEXT,
      fileSize INTEGER DEFAULT 0,
      coverUrl TEXT,
      isFavorite INTEGER DEFAULT 0,
      dateAdded INTEGER NOT NULL,
      lastReadDate INTEGER,
      metadata TEXT DEFAULT '{}',
      authors TEXT,
      meta_json TEXT DEFAULT '{}'
    );
    CREATE TABLE schema_versions (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO books (id, title, author, format, uri, filePath, fileSize, dateAdded, metadata, authors, meta_json)
    VALUES ('p1', 'Partial', 'Author', 'epub', '/data/p1.epub', NULL, 512, 1700000000, '{"lang":"en"}', NULL, '{}');
  `);
  await initSchema(wrapSqlite(v2PartialRaw));
  const partialRow = v2PartialRaw.prepare('SELECT meta_json, authors FROM books WHERE id = ?').get('p1') as { meta_json: string; authors: string };
  assert.equal(partialRow.meta_json, '{"lang":"en"}');
  const v2PartialVersions = v2PartialRaw.prepare('SELECT version FROM schema_versions ORDER BY version').all() as { version: number }[];
  assert.deepEqual(v2PartialVersions.map((v) => v.version), [2, 3, 4, 5]);

  // 2b. Transaction rollback atomicity: if a v2 statement fails mid-way, schema_versions stays empty and added_at is rolled back
  const brokenRaw = new DatabaseSync(':memory:');
  brokenRaw.exec(`
    CREATE TABLE books (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT, format TEXT NOT NULL,
      uri TEXT NOT NULL, filePath TEXT, fileSize INTEGER DEFAULT 0,
      isFavorite INTEGER DEFAULT 0, dateAdded INTEGER NOT NULL, lastReadDate INTEGER,
      metadata TEXT DEFAULT '{}'
    );
  `);
  // Missing coverUrl will fail v2 cover_path UPDATE mid-migration; transaction must roll back cleanly.
  await initSchema(wrapSqlite(brokenRaw));
  const rolledBackCols = (brokenRaw.prepare('PRAGMA table_info(books)').all() as { name: string }[]).map((c) => c.name);
  assert.equal(rolledBackCols.includes('authors'), false, 'Failed migration transaction must roll back authors column');
  const brokenVersions = brokenRaw.prepare('SELECT version FROM schema_versions').all() as { version: number }[];
  assert.deepEqual(brokenVersions, [], 'Failed migration must not record schema_versions');

  // 3. v3 fixture -> migrates cleanly to v4
  const v3Raw = new DatabaseSync(':memory:');
  v3Raw.exec(`
    CREATE TABLE books (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT, description TEXT,
      format TEXT NOT NULL, uri TEXT NOT NULL, filePath TEXT, fileSize INTEGER DEFAULT 0,
      coverUrl TEXT, thumbnailUrl TEXT, coverColor TEXT, progress REAL DEFAULT 0,
      currentCfi TEXT, currentChapter TEXT, chapterCount INTEGER DEFAULT 0,
      isFavorite INTEGER DEFAULT 0, collectionIds TEXT DEFAULT '[]',
      dateAdded INTEGER NOT NULL, lastReadDate INTEGER, availability TEXT DEFAULT 'available',
      metadata TEXT DEFAULT '{}'
    );
    CREATE TABLE schema_versions (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO schema_versions (version, applied_at) VALUES (2, 1700000000), (3, 1700000000);
  `);
  await initSchema(wrapSqlite(v3Raw));
  const v3Versions = v3Raw.prepare('SELECT version FROM schema_versions ORDER BY version').all() as { version: number }[];
  assert.deepEqual(v3Versions.map((v) => v.version), [2, 3, 4, 5]);
  const archiveTbl = v3Raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='archives'").get();
  assert.ok(archiveTbl);
});

test('2.3: executeClearAllData deletes every user-data table atomically first and continues when one file delete fails', async () => {
  const rawDb = new DatabaseSync(':memory:');
  await initSchema(wrapSqlite(rawDb));

  // Seed rows in every single table cleared by CLEAR_USER_DATA_TABLES
  rawDb.exec(`
    INSERT INTO books (id, title, format, uri, filePath, coverUrl, thumbnailUrl, dateAdded)
      VALUES ('b1', 'Book', 'epub', '/books/b1.epub', '/books/b1.epub', '/covers/b1.jpg', '/covers/b1_thumb.jpg', 100);
    INSERT INTO collections (id, name, dateCreated, dateModified) VALUES ('c1', 'Col', 100, 100);
    INSERT INTO book_collections (bookId, collectionId) VALUES ('b1', 'c1');
    INSERT INTO bookmarks (id, bookId, cfi, dateCreated) VALUES ('bm1', 'b1', 'cfi:1', 100);
    INSERT INTO highlights (id, bookId, cfiRange, text, color, dateCreated) VALUES ('h1', 'b1', 'cfi:1', 'txt', '#fff', 100);
    INSERT INTO notes (id, bookId, cfi, text, dateCreated, dateModified) VALUES ('n1', 'b1', 'cfi:1', 'note', 100, 100);
    INSERT INTO reading_progress (bookId, cfi, lastRead) VALUES ('b1', 'cfi:1', 100);
    INSERT INTO preferences (key, value) VALUES ('k1', 'v1');
    INSERT INTO saved_words (id, word, definition, dateCreated) VALUES ('w1', 'read', 'verb', 100);
    INSERT INTO custom_fonts (id, name, fontUri, dateAdded) VALUES ('f1', 'Serif', '/fonts/f1.ttf', 100);
    INSERT INTO sources (id, tree_uri) VALUES (1, 'tree:1');
    INSERT INTO entries (source_id, doc_id, uri, name) VALUES (1, 'd1', 'u1', 'book.epub');
    INSERT INTO book_files (book_id, mode, path_or_uri, size, seekable) VALUES ('b1', 'managed', '/books/b1.epub', 10, 1);
    INSERT INTO jobs (type, state) VALUES ('import', 'ready');
    INSERT INTO book_locations (book_id, spine_index, cfi) VALUES ('b1', 0, 'cfi:0');
    INSERT INTO archives (id, name, originalName, format, managedUri, sizeBytes, fingerprint, dateAdded)
      VALUES ('a1', 'Pack', 'pack.zip', 'zip', '/archives/a1.zip', 50, 'fp1', 100);
    INSERT INTO archive_reading_progress (virtualBookId, archiveId, entryPath, title, format, cfi, lastRead)
      VALUES ('archbook::a1::1', 'a1', 'book.epub', 'Book', 'epub', 'cfi', 100);
    INSERT INTO archive_annotations (id, virtualBookId, archiveId, kind, cfi, dateCreated, dateModified)
      VALUES ('aa1', 'archbook::a1::1', 'a1', 'bookmark', 'cfi', 100, 100);
  `);

  const deletedTargets: string[] = [];
  const res = await executeClearAllData(
    wrapSqlite(rawDb),
    async (target) => {
      // Simulate DB already empty before any file deletion runs
      const remainingBooks = rawDb.prepare('SELECT COUNT(*) AS cnt FROM books').get() as { cnt: number };
      assert.equal(remainingBooks.cnt, 0, 'DB rows must be deleted before file deletions start');
      if (target === '/covers/b1.jpg') {
        throw new Error('EACCES permission denied');
      }
      deletedTargets.push(target);
    },
    ['/books/', '/archives/', '/fonts/', '/lirune_cache/']
  );

  for (const table of CLEAR_USER_DATA_TABLES) {
    const row = rawDb.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number };
    assert.equal(row.cnt, 0, `Table ${table} must be empty after executeClearAllData`);
  }
  assert.deepEqual(res.failedDeletes, ['/covers/b1.jpg']);
  assert.ok(deletedTargets.includes('/books/b1.epub'));
  assert.ok(deletedTargets.includes('/archives/a1.zip'));
  assert.ok(deletedTargets.includes('/fonts/f1.ttf'));
  assert.ok(deletedTargets.includes('/covers/b1_thumb.jpg'));
  assert.ok(deletedTargets.includes('/lirune_cache/'));
});

test('3.3: v4 -> v5 migration backfills series/tags/finishedAt, creates book_tags and reading_days, and stays idempotent', async () => {
  const v4Raw = new DatabaseSync(':memory:');
  v4Raw.exec(`
    CREATE TABLE books (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT, description TEXT,
      format TEXT NOT NULL, uri TEXT NOT NULL, filePath TEXT, fileSize INTEGER DEFAULT 0,
      coverUrl TEXT, thumbnailUrl TEXT, coverColor TEXT, progress REAL DEFAULT 0,
      currentCfi TEXT, currentChapter TEXT, chapterCount INTEGER DEFAULT 0,
      isFavorite INTEGER DEFAULT 0, collectionIds TEXT DEFAULT '[]',
      dateAdded INTEGER NOT NULL, lastReadDate INTEGER, availability TEXT DEFAULT 'available',
      metadata TEXT DEFAULT '{}', source_uri TEXT, display_name TEXT, size INTEGER,
      added_at INTEGER, cover_path TEXT, last_opened_at INTEGER, progress_json TEXT
    );
    CREATE TABLE schema_versions (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO schema_versions (version, applied_at) VALUES (2, 1700000000), (3, 1700000000), (4, 1700000000);
    INSERT INTO books (id, title, author, format, uri, dateAdded, metadata)
      VALUES (
        'b-ser',
        'Dune Messiah',
        'Frank Herbert',
        'epub',
        '/books/dune2.epub',
        1700000100,
        '{"series":"Dune","seriesIndex":2,"tags":["sci-fi","classic"],"finishedAt":1700000900,"isMetadataEdited":true,"metadataOverrides":{"series":true,"tags":true}}'
      );
  `);

  const wrapped = wrapSqlite(v4Raw);
  await initSchema(wrapped);
  await initSchema(wrapped);

  const row = v4Raw.prepare('SELECT series, seriesIndex, tagsJson, finishedAt, isMetadataEdited FROM books WHERE id = ?').get('b-ser') as {
    series: string;
    seriesIndex: number;
    tagsJson: string;
    finishedAt: number;
    isMetadataEdited: number;
  };
  assert.equal(row.series, 'Dune');
  assert.equal(row.seriesIndex, 2);
  assert.deepEqual(JSON.parse(row.tagsJson), ['sci-fi', 'classic']);
  assert.equal(row.finishedAt, 1700000900);
  assert.equal(row.isMetadataEdited, 1);

  const joinTags = v4Raw.prepare('SELECT tag FROM book_tags WHERE bookId = ? ORDER BY tag').all('b-ser') as { tag: string }[];
  assert.deepEqual(joinTags.map((r) => r.tag), ['classic', 'sci-fi']);

  const readingDaysTbl = v4Raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reading_days'").get();
  assert.ok(readingDaysTbl);

  const versions = v4Raw.prepare('SELECT version FROM schema_versions ORDER BY version').all() as { version: number }[];
  assert.deepEqual(versions.map((v) => v.version), [2, 3, 4, 5]);
});
