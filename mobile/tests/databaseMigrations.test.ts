import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native' || specifier === 'expo-sqlite') {
      return { url: `mock:${specifier}`, shortCircuit: true };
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
    return nextLoad(url, context);
  },
});

const { initSchema } = await import('../services/database/Database.ts');

function wrapSqlite(rawDb: DatabaseSync) {
  return {
    async execAsync(sql: string) {
      rawDb.exec(sql);
    },
    async getAllAsync<T>(sql: string): Promise<T[]> {
      return rawDb.prepare(sql).all() as T[];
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
  assert.deepEqual(v1Versions.map((v) => v.version), [2, 3, 4]);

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
  assert.deepEqual(v1VersionsAfter.map((v) => v.version), [2, 3, 4]);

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
  assert.deepEqual(v2PartialVersions.map((v) => v.version), [2, 3, 4]);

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
  assert.deepEqual(v3Versions.map((v) => v.version), [2, 3, 4]);
  const archiveTbl = v3Raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='archives'").get();
  assert.ok(archiveTbl);
});
