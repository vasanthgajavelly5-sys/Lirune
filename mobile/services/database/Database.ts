/**
 * Lirune Reader Mobile — Durable SQLite Database Service
 * Uses official expo-sqlite with migrations and WAL mode.
 */

import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { logger } from '@/utils/logger';

const TAG = 'Database';
const DB_NAME = 'lirune.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase | null> | null = null;

// In-memory web fallback store if running in browser
const webStore: Record<string, string> = {};

export async function getDatabase(): Promise<SQLite.SQLiteDatabase | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  if (dbInstance) {
    return dbInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      logger.info(TAG, `Opening database: ${DB_NAME}`);
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await initSchema(db);
      dbInstance = db;
      logger.info(TAG, 'Database initialized successfully');
      return db;
    } catch (err) {
      logger.error(TAG, 'Failed to initialize SQLite database', err);
      throw err;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

async function runMigrationTransaction(db: SQLite.SQLiteDatabase, fn: () => Promise<void>): Promise<void> {
  await db.execAsync('BEGIN IMMEDIATE TRANSACTION;');
  try {
    await fn();
    await db.execAsync('COMMIT;');
  } catch (err) {
    try {
      await db.execAsync('ROLLBACK;');
    } catch (rollbackErr) {
      logger.error(TAG, 'Failed to rollback migration transaction', rollbackErr);
    }
    throw err;
  }
}

export async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  // Enable WAL mode and foreign keys for high performance and durability
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT,
      description TEXT,
      format TEXT NOT NULL,
      uri TEXT NOT NULL,
      filePath TEXT,
      fileSize INTEGER DEFAULT 0,
      coverUrl TEXT,
      thumbnailUrl TEXT,
      coverColor TEXT,
      progress REAL DEFAULT 0,
      currentCfi TEXT,
      currentChapter TEXT,
      chapterCount INTEGER DEFAULT 0,
      isFavorite INTEGER DEFAULT 0,
      collectionIds TEXT DEFAULT '[]',
      dateAdded INTEGER NOT NULL,
      lastReadDate INTEGER,
      availability TEXT DEFAULT 'available',
      metadata TEXT DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      color TEXT,
      dateCreated INTEGER NOT NULL,
      dateModified INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_collections (
      bookId TEXT NOT NULL,
      collectionId TEXT NOT NULL,
      PRIMARY KEY (bookId, collectionId),
      FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (collectionId) REFERENCES collections(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      bookId TEXT NOT NULL,
      cfi TEXT NOT NULL,
      chapter TEXT,
      previewText TEXT,
      dateCreated INTEGER NOT NULL,
      FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS highlights (
      id TEXT PRIMARY KEY,
      bookId TEXT NOT NULL,
      cfiRange TEXT NOT NULL,
      text TEXT NOT NULL,
      color TEXT NOT NULL,
      note TEXT,
      chapter TEXT,
      dateCreated INTEGER NOT NULL,
      FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      bookId TEXT NOT NULL,
      cfi TEXT NOT NULL,
      text TEXT NOT NULL,
      chapter TEXT,
      dateCreated INTEGER NOT NULL,
      dateModified INTEGER NOT NULL,
      FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reading_progress (
      bookId TEXT PRIMARY KEY,
      cfi TEXT NOT NULL,
      chapter TEXT,
      progressPercent REAL DEFAULT 0,
      timeSpent INTEGER DEFAULT 0,
      lastRead INTEGER NOT NULL,
      FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS preferences (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_words (
      id TEXT PRIMARY KEY,
      word TEXT NOT NULL,
      definition TEXT NOT NULL,
      bookId TEXT,
      bookTitle TEXT,
      context TEXT,
      dateCreated INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_fonts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      fontUri TEXT NOT NULL,
      dateAdded INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_books_format ON books(format);
    CREATE INDEX IF NOT EXISTS idx_books_last_read ON books(lastReadDate);
    CREATE INDEX IF NOT EXISTS idx_books_favorite ON books(isFavorite);
    CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(bookId);
    CREATE INDEX IF NOT EXISTS idx_highlights_book ON highlights(bookId);
    CREATE INDEX IF NOT EXISTS idx_notes_book ON notes(bookId);
    CREATE INDEX IF NOT EXISTS idx_saved_words_word ON saved_words(word);
    CREATE INDEX IF NOT EXISTS idx_saved_words_book ON saved_words(bookId);

    CREATE TABLE IF NOT EXISTS schema_versions (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);

  // Versioned migration runner (each migration is atomic via explicit transaction)
  try {
    const appliedRows = await db.getAllAsync<{ version: number }>('SELECT version FROM schema_versions');
    const appliedVersions = new Set(appliedRows.map((r) => r.version));

    if (!appliedVersions.has(2)) {
      logger.info(TAG, 'Running database migration v2: Storage and Format Architecture tables');
      await runMigrationTransaction(db, async () => {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS sources (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tree_uri TEXT UNIQUE,
            label TEXT,
            volume_id TEXT,
            status TEXT,
            last_scan_at INTEGER,
            grant_valid INTEGER DEFAULT 1,
            import_mode TEXT DEFAULT 'managed'
          );

          CREATE TABLE IF NOT EXISTS entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_id INTEGER REFERENCES sources(id) ON DELETE CASCADE,
            doc_id TEXT,
            uri TEXT,
            parent_doc_id TEXT,
            name TEXT,
            size INTEGER,
            mtime INTEGER,
            sniff_format TEXT,
            confidence REAL,
            quick_fp TEXT,
            state TEXT,
            fail_reason TEXT,
            UNIQUE(source_id, doc_id)
          );

          CREATE TABLE IF NOT EXISTS book_files (
            book_id TEXT REFERENCES books(id) ON DELETE CASCADE,
            mode TEXT CHECK(mode IN ('managed','linked')),
            path_or_uri TEXT,
            size INTEGER,
            seekable INTEGER,
            PRIMARY KEY (book_id, path_or_uri)
          );

          CREATE TABLE IF NOT EXISTS jobs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT,
            entry_id INTEGER,
            state TEXT,
            progress REAL,
            error TEXT,
            updated_at INTEGER
          );

          CREATE TABLE IF NOT EXISTS book_locations (
            book_id TEXT NOT NULL,
            spine_index INTEGER NOT NULL,
            cfi TEXT,
            char_count INTEGER,
            progress REAL,
            PRIMARY KEY (book_id, spine_index)
          );

          CREATE INDEX IF NOT EXISTS idx_entries_state ON entries(state);
          CREATE INDEX IF NOT EXISTS idx_entries_fp ON entries(quick_fp);
        `);

        const tableInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
        const columns = new Set(tableInfo.map((col) => col.name));

        if (!columns.has('uri')) {
          await db.execAsync("ALTER TABLE books ADD COLUMN uri TEXT DEFAULT '';");
        }
        if (!columns.has('availability')) {
          await db.execAsync("ALTER TABLE books ADD COLUMN availability TEXT DEFAULT 'available';");
        }
        if (!columns.has('metadata')) {
          await db.execAsync("ALTER TABLE books ADD COLUMN metadata TEXT DEFAULT '{}';");
        }
        if (!columns.has('authors')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN authors TEXT;');
          await db.execAsync('UPDATE books SET authors = author WHERE authors IS NULL;');
        }
        if (!columns.has('sha256')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN sha256 TEXT;');
        }
        if (!columns.has('quick_fp')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN quick_fp TEXT;');
        }
        if (!columns.has('cover_path')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN cover_path TEXT;');
          await db.execAsync('UPDATE books SET cover_path = coverUrl WHERE cover_path IS NULL;');
        }
        if (!columns.has('meta_json')) {
          await db.execAsync("ALTER TABLE books ADD COLUMN meta_json TEXT DEFAULT '{}';");
        }
        await db.execAsync("UPDATE books SET meta_json = metadata WHERE meta_json IS NULL OR meta_json = '{}';");

        if (!columns.has('added_at')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN added_at INTEGER;');
          await db.execAsync('UPDATE books SET added_at = dateAdded WHERE added_at IS NULL;');
        }
        if (!columns.has('thumbnailUrl')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN thumbnailUrl TEXT;');
        }

        await db.execAsync(`
          CREATE UNIQUE INDEX IF NOT EXISTS idx_books_sha256 ON books(sha256) WHERE sha256 IS NOT NULL;
          CREATE INDEX IF NOT EXISTS idx_books_quick_fp ON books(quick_fp);

          INSERT OR IGNORE INTO book_files (book_id, mode, path_or_uri, size, seekable)
          SELECT
            id,
            CASE
              WHEN COALESCE(NULLIF(filePath, ''), NULLIF(uri, '')) LIKE 'content://%' THEN 'linked'
              ELSE 'managed'
            END,
            COALESCE(NULLIF(filePath, ''), NULLIF(uri, '')),
            fileSize,
            CASE
              WHEN COALESCE(NULLIF(filePath, ''), NULLIF(uri, '')) LIKE 'content://%' THEN 0
              ELSE 1
            END
          FROM books
          WHERE COALESCE(NULLIF(filePath, ''), NULLIF(uri, '')) IS NOT NULL;

          INSERT INTO schema_versions (version, applied_at) VALUES (2, unixepoch());
        `);
      });
      logger.info(TAG, 'Database migration v2 applied successfully');
    }

    if (!appliedVersions.has(3)) {
      logger.info(TAG, 'Running database migration v3: Add thumbnailUrl to books table');
      await runMigrationTransaction(db, async () => {
        const tableInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
        const columns = new Set(tableInfo.map((col) => col.name));
        if (!columns.has('thumbnailUrl')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN thumbnailUrl TEXT;');
        }
        await db.execAsync('INSERT INTO schema_versions (version, applied_at) VALUES (3, unixepoch());');
      });
      logger.info(TAG, 'Database migration v3 applied successfully');
    }

    if (!appliedVersions.has(4)) {
      logger.info(TAG, 'Running database migration v4: Virtual archive library containers and entry state');
      await runMigrationTransaction(db, async () => {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS archives (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            originalName TEXT NOT NULL,
            format TEXT NOT NULL,
            managedUri TEXT NOT NULL,
            sourceUri TEXT,
            sizeBytes INTEGER NOT NULL,
            fingerprint TEXT NOT NULL,
            entryCount INTEGER DEFAULT 0,
            supportedBookCount INTEGER DEFAULT 0,
            availability TEXT DEFAULT 'available',
            dateAdded INTEGER NOT NULL,
            lastOpenedDate INTEGER DEFAULT 0
          );
          CREATE INDEX IF NOT EXISTS idx_archives_fp ON archives(fingerprint);

          CREATE TABLE IF NOT EXISTS archive_reading_progress (
            virtualBookId TEXT PRIMARY KEY,
            archiveId TEXT NOT NULL,
            entryPath TEXT NOT NULL,
            title TEXT NOT NULL,
            format TEXT NOT NULL,
            cfi TEXT NOT NULL,
            chapter TEXT,
            progressPercent REAL DEFAULT 0,
            timeSpent INTEGER DEFAULT 0,
            lastRead INTEGER NOT NULL,
            FOREIGN KEY (archiveId) REFERENCES archives(id) ON DELETE CASCADE
          );
          CREATE INDEX IF NOT EXISTS idx_arch_prog_archive ON archive_reading_progress(archiveId);

          CREATE TABLE IF NOT EXISTS archive_annotations (
            id TEXT PRIMARY KEY,
            virtualBookId TEXT NOT NULL,
            archiveId TEXT NOT NULL,
            kind TEXT NOT NULL,
            cfi TEXT NOT NULL,
            text TEXT,
            color TEXT,
            note TEXT,
            chapter TEXT,
            dateCreated INTEGER NOT NULL,
            dateModified INTEGER NOT NULL,
            FOREIGN KEY (archiveId) REFERENCES archives(id) ON DELETE CASCADE
          );
          CREATE INDEX IF NOT EXISTS idx_arch_ann_book ON archive_annotations(virtualBookId);

          INSERT INTO schema_versions (version, applied_at) VALUES (4, unixepoch());
        `);
      });
      logger.info(TAG, 'Database migration v4 applied successfully');
    }

    if (!appliedVersions.has(5)) {
      logger.info(TAG, 'Running database migration v5: Series, tags, finished state, metadata overrides, and reading days');
      await runMigrationTransaction(db, async () => {
        const tableInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
        const columns = new Set(tableInfo.map((col) => col.name));
        if (!columns.has('series')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN series TEXT;');
        }
        if (!columns.has('seriesIndex')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN seriesIndex REAL;');
        }
        if (!columns.has('tagsJson')) {
          await db.execAsync("ALTER TABLE books ADD COLUMN tagsJson TEXT DEFAULT '[]';");
        }
        if (!columns.has('finishedAt')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN finishedAt INTEGER;');
        }
        if (!columns.has('isMetadataEdited')) {
          await db.execAsync('ALTER TABLE books ADD COLUMN isMetadataEdited INTEGER DEFAULT 0;');
        }
        if (!columns.has('metadataOverrides')) {
          await db.execAsync("ALTER TABLE books ADD COLUMN metadataOverrides TEXT DEFAULT '{}';");
        }

        await db.execAsync(`
          CREATE INDEX IF NOT EXISTS idx_books_series ON books(series);
          CREATE TABLE IF NOT EXISTS book_tags (
            bookId TEXT NOT NULL,
            tag TEXT NOT NULL,
            PRIMARY KEY (bookId, tag),
            FOREIGN KEY (bookId) REFERENCES books(id) ON DELETE CASCADE
          );
          CREATE INDEX IF NOT EXISTS idx_book_tags_tag ON book_tags(tag);
          CREATE TABLE IF NOT EXISTS reading_days (
            date TEXT PRIMARY KEY,
            seconds INTEGER NOT NULL DEFAULT 0,
            pages INTEGER NOT NULL DEFAULT 0,
            words INTEGER NOT NULL DEFAULT 0,
            updatedAt INTEGER NOT NULL DEFAULT 0
          );
        `);

        const existingRows = await db.getAllAsync<{ id: string; metadata: string | null }>(
          'SELECT id, metadata FROM books;'
        );
        for (const row of existingRows) {
          let meta: Record<string, unknown> = {};
          try {
            if (row.metadata) meta = JSON.parse(row.metadata);
          } catch {
            meta = {};
          }
          const series = typeof meta.series === 'string' && meta.series.trim() ? meta.series.trim() : null;
          const rawIdx = meta.seriesIndex ?? meta.seriesNumber;
          const seriesIndex = rawIdx !== null && rawIdx !== undefined && rawIdx !== '' && Number.isFinite(Number(rawIdx))
            ? Number(rawIdx)
            : null;
          const tags = Array.isArray(meta.tags)
            ? [...new Set(meta.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => t.trim()))]
            : [];
          const finishedAt = typeof meta.finishedAt === 'number' && Number.isFinite(meta.finishedAt)
            ? Math.trunc(meta.finishedAt)
            : null;
          const isEdited = meta.isMetadataEdited === true ? 1 : 0;
          const overrides = meta.metadataOverrides && typeof meta.metadataOverrides === 'object'
            ? JSON.stringify(meta.metadataOverrides)
            : '{}';

          await db.runAsync(
            `UPDATE books
             SET series = COALESCE(series, ?),
                 seriesIndex = COALESCE(seriesIndex, ?),
                 tagsJson = ?,
                 finishedAt = COALESCE(finishedAt, ?),
                 isMetadataEdited = CASE WHEN isMetadataEdited = 1 THEN 1 ELSE ? END,
                 metadataOverrides = ?
             WHERE id = ?;`,
            [series, seriesIndex, JSON.stringify(tags), finishedAt, isEdited, overrides, row.id]
          );
          for (const tag of tags) {
            await db.runAsync('INSERT OR IGNORE INTO book_tags (bookId, tag) VALUES (?, ?);', [row.id, tag]);
          }
        }

        await db.execAsync('INSERT INTO schema_versions (version, applied_at) VALUES (5, unixepoch());');
      });
      logger.info(TAG, 'Database migration v5 applied successfully');
    }
  } catch (e) {
    logger.error(TAG, 'Database migration execution failed or partially complete', e);
  }

  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS book_files (
        book_id TEXT REFERENCES books(id) ON DELETE CASCADE,
        mode TEXT CHECK(mode IN ('managed','linked')),
        path_or_uri TEXT,
        size INTEGER,
        seekable INTEGER,
        PRIMARY KEY (book_id, path_or_uri)
      );
      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT,
        entry_id INTEGER,
        state TEXT,
        progress REAL,
        error TEXT,
        updated_at INTEGER
      );
    `);
  } catch (e) {
    logger.error(TAG, 'Failed to ensure import persistence tables', e);
  }
}

export interface ClearDataDbLike {
  execAsync(source: string): Promise<void>;
  getAllAsync<T>(source: string): Promise<T[]>;
}

export const CLEAR_USER_DATA_TABLES = [
  'archive_annotations',
  'archive_reading_progress',
  'archives',
  'book_locations',
  'book_collections',
  'book_tags',
  'reading_days',
  'bookmarks',
  'highlights',
  'notes',
  'reading_progress',
  'book_files',
  'entries',
  'jobs',
  'sources',
  'saved_words',
  'custom_fonts',
  'preferences',
  'collections',
  'books',
] as const;

export async function executeClearAllData(
  db: ClearDataDbLike,
  deletePathFn: (uri: string) => Promise<void>,
  cleanupDirs: string[] = []
): Promise<{ failedDeletes: string[] }> {
  const fileTargets = new Set<string>();
  try {
    const bookRows = await db.getAllAsync<{
      filePath: string | null;
      uri: string | null;
      coverUrl: string | null;
      thumbnailUrl: string | null;
    }>('SELECT filePath, uri, coverUrl, thumbnailUrl FROM books');
    for (const row of bookRows) {
      for (const candidate of [row.filePath, row.uri, row.coverUrl, row.thumbnailUrl]) {
        if (candidate && !candidate.startsWith('content://')) {
          fileTargets.add(candidate);
        }
      }
    }
  } catch (err) {
    logger.warn(TAG, 'Could not enumerate book file paths before DB wipe', err);
  }

  try {
    const archiveRows = await db.getAllAsync<{ managedUri: string | null }>(
      'SELECT managedUri FROM archives'
    );
    for (const row of archiveRows) {
      if (row.managedUri && !row.managedUri.startsWith('content://')) {
        fileTargets.add(row.managedUri);
      }
    }
  } catch (err) {
    logger.warn(TAG, 'Could not enumerate managed archive paths before DB wipe', err);
  }

  try {
    const fontRows = await db.getAllAsync<{ fontUri: string | null }>(
      'SELECT fontUri FROM custom_fonts'
    );
    for (const row of fontRows) {
      if (row.fontUri && !row.fontUri.startsWith('content://')) {
        fileTargets.add(row.fontUri);
      }
    }
  } catch (err) {
    logger.warn(TAG, 'Could not enumerate custom font paths before DB wipe', err);
  }

  // Delete all user-data database rows inside a single atomic transaction FIRST.
  await db.execAsync('BEGIN IMMEDIATE TRANSACTION;');
  try {
    for (const table of CLEAR_USER_DATA_TABLES) {
      await db.execAsync(`DELETE FROM ${table};`);
    }
    await db.execAsync('COMMIT;');
  } catch (err) {
    try {
      await db.execAsync('ROLLBACK;');
    } catch (rollbackErr) {
      logger.error(TAG, 'Failed to rollback clearAllData DB transaction', rollbackErr);
    }
    logger.error(TAG, 'Error clearing database tables', err);
    throw err;
  }

  // Delete collected files and managed directories best-effort, logging any failure and continuing.
  const failedDeletes: string[] = [];
  for (const target of [...fileTargets, ...cleanupDirs]) {
    if (!target) continue;
    try {
      await deletePathFn(target);
    } catch (err) {
      logger.warn(TAG, 'Best-effort file cleanup failed for target', err);
      failedDeletes.push(target);
    }
  }

  return { failedDeletes };
}

/** Web Fallback Storage API */
export const WebStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
      return webStore[key] ?? null;
    } catch {
      return webStore[key] ?? null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      webStore[key] = value;
    } catch {
      webStore[key] = value;
    }
  },
  removeItem: (key: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      delete webStore[key];
    } catch {
      delete webStore[key];
    }
  },
};
