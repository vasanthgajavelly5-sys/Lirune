/**
 * Lirune Reader Mobile — SQLite Book Repository
 * Fully persists books, collections, bookmarks, highlights, notes, progress, and preferences.
 */

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import {
  ArchiveContainer,
  Book,
  Collection,
  Bookmark,
  Highlight,
  Note,
  ReadingProgress,
  BookFormat,
  SUPPORTED_FORMATS,
} from '@/models/Book';
import { BookRepository } from './BookRepository';
import { getDatabase, WebStorage, executeClearAllData } from '@/services/database/Database';
import { logger } from '@/utils/logger';

const TAG = 'SQLiteBookRepository';
const BACKUP_VERSION = 1;
const BACKUP_PREFERENCE_KEYS = new Set([
  'appTheme', 'readerTheme', 'accentColor', 'readerSettings', 'libraryView',
  'appPrefs', 'readingProfiles', 'accessibility', 'bookOverrides', 'savedVocabulary',
]);

function parseArchiveVirtualBookId(bookId: string): { archiveId: string; hash: string } | null {
  if (typeof bookId !== 'string' || !bookId.startsWith('archbook::')) return null;
  const parts = bookId.split('::');
  if (parts.length < 3 || !parts[1]) return null;
  return { archiveId: parts[1], hash: parts[2] };
}

function sanitizeBackupBook(raw: any): Book | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.id !== 'string' ||
      typeof raw.title !== 'string' || typeof raw.format !== 'string' ||
      !raw.id.trim() || !Object.prototype.hasOwnProperty.call(SUPPORTED_FORMATS, raw.format)) return null;
  const metadata: Record<string, unknown> = {};
  const rawMetadata = raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata) ? raw.metadata : {};
  for (const key of ['series', 'publisher', 'language', 'isbn']) {
    const value = rawMetadata[key] ?? raw[key];
    if (typeof value === 'string') metadata[key] = value.slice(0, 500);
  }
  const seriesIndex = rawMetadata.seriesIndex ?? raw.seriesIndex;
  if (seriesIndex !== null && seriesIndex !== '' && Number.isFinite(Number(seriesIndex))) metadata.seriesIndex = Number(seriesIndex);
  const finishedAt = Number.isFinite(Number(raw.finishedAt ?? rawMetadata.finishedAt)) && Number(raw.finishedAt ?? rawMetadata.finishedAt) > 0
    ? Number(raw.finishedAt ?? rawMetadata.finishedAt)
    : undefined;
  if (finishedAt !== undefined) metadata.finishedAt = finishedAt;
  const tags = rawMetadata.tags ?? raw.tags;
  if (Array.isArray(tags)) metadata.tags = tags.filter((tag: unknown) => typeof tag === 'string').slice(0, 100).map((tag: string) => tag.slice(0, 100));
  const rawOverrides = (rawMetadata.metadataOverrides ?? raw.metadataOverrides) as Record<string, unknown> | undefined;
  if (rawOverrides && typeof rawOverrides === 'object' && !Array.isArray(rawOverrides)) {
    const cleanOverrides: Record<string, boolean> = {};
    for (const k of ['title', 'author', 'description', 'publisher', 'series', 'seriesIndex', 'tags', 'cover']) {
      if (rawOverrides[k] === true) cleanOverrides[k] = true;
    }
    if (Object.keys(cleanOverrides).length > 0) {
      metadata.isMetadataEdited = true;
      metadata.metadataOverrides = cleanOverrides;
    }
  } else if (rawMetadata.isMetadataEdited === true || raw.isMetadataEdited === true) {
    metadata.isMetadataEdited = true;
  }
  const fileName = typeof raw.originalName === 'string' ? raw.originalName.replace(/[\\/].*[\\/]/, '').replace(/[\u0000-\u001f]/g, '').slice(0, 255) : undefined;
  const progress = Number.isFinite(raw.progress) ? raw.progress : raw.progressPercent;
  return {
    id: raw.id.slice(0, 128),
    title: raw.title.slice(0, 1000),
    author: typeof raw.author === 'string' ? raw.author.slice(0, 1000) : '',
    description: typeof raw.description === 'string' ? raw.description.slice(0, 20000) : undefined,
    format: raw.format as BookFormat,
    uri: '',
    originalName: fileName,
    fileSize: Number.isFinite(raw.fileSize) ? Math.max(0, raw.fileSize) : 0,
    coverColor: typeof raw.coverColor === 'string' && /^#[\da-f]{6}$/i.test(raw.coverColor) ? raw.coverColor : '#2C2D35',
    progress: Math.max(0, Math.min(100, Number(progress) || 0)),
    currentCfi: typeof raw.currentCfi === 'string' ? raw.currentCfi.slice(0, 2000) : undefined,
    currentChapter: typeof raw.currentChapter === 'string' ? raw.currentChapter.slice(0, 1000) : undefined,
    chapterCount: Number.isFinite(raw.chapterCount) ? Math.max(0, raw.chapterCount) : undefined,
    isFavorite: Boolean(raw.isFavorite ?? raw.favorite),
    collectionIds: [],
    dateAdded: Number.isFinite(raw.dateAdded) ? raw.dateAdded : Date.now(),
    lastReadDate: Number.isFinite(raw.lastReadDate) ? raw.lastReadDate : undefined,
    finishedAt,
    availability: 'missing',
    metadata,
  };
}

interface BookRow {
  id: string;
  title: string;
  author: string | null;
  description: string | null;
  format: string;
  uri: string;
  filePath: string | null;
  fileSize: number;
  coverUrl: string | null;
  thumbnailUrl: string | null;
  coverColor: string | null;
  progress: number;
  currentCfi: string | null;
  currentChapter: string | null;
  chapterCount: number;
  isFavorite: number;
  collectionIds: string | null;
  dateAdded: number;
  lastReadDate: number | null;
  availability: string;
  metadata: string | null;
  series?: string | null;
  seriesIndex?: number | null;
  tagsJson?: string | null;
  finishedAt?: number | null;
  isMetadataEdited?: number | null;
  metadataOverrides?: string | null;
}

interface CollectionRow {
  id: string;
  name: string;
  description: string | null;
  color: string;
  dateCreated: number;
  dateModified: number;
}

interface BookmarkRow {
  id: string;
  bookId: string;
  cfi: string;
  chapter: string | null;
  previewText: string | null;
  dateCreated: number;
}

interface HighlightRow {
  id: string;
  bookId: string;
  cfiRange: string;
  text: string;
  color: string;
  note: string | null;
  chapter: string | null;
  dateCreated: number;
}

interface NoteRow {
  id: string;
  bookId: string;
  cfi: string;
  text: string;
  chapter: string | null;
  dateCreated: number;
  dateModified: number;
}

interface ProgressRow {
  bookId: string;
  cfi: string;
  chapter: string | null;
  progressPercent: number;
  timeSpent: number;
  lastRead: number;
}

function parseBookRow(row: BookRow): Book {
  let collectionIds: string[] = [];
  try {
    if (row.collectionIds) collectionIds = JSON.parse(row.collectionIds);
  } catch {
    collectionIds = [];
  }

  let metadata: Record<string, unknown> = {};
  try {
    if (row.metadata) metadata = JSON.parse(row.metadata);
  } catch {
    metadata = {};
  }
  if (typeof row.series === 'string' && row.series.trim() && !metadata.series) {
    metadata.series = row.series.trim();
  }
  if (typeof row.seriesIndex === 'number' && Number.isFinite(row.seriesIndex) && metadata.seriesIndex === undefined) {
    metadata.seriesIndex = row.seriesIndex;
  }
  if (!Array.isArray(metadata.tags) && row.tagsJson) {
    try {
      const parsedTags = JSON.parse(row.tagsJson);
      if (Array.isArray(parsedTags)) metadata.tags = parsedTags;
    } catch { /* ignore invalid tagsJson */ }
  }
  if (row.isMetadataEdited === 1) metadata.isMetadataEdited = true;
  if (row.metadataOverrides && !metadata.metadataOverrides) {
    try {
      const parsedOverrides = JSON.parse(row.metadataOverrides);
      if (parsedOverrides && typeof parsedOverrides === 'object') metadata.metadataOverrides = parsedOverrides;
    } catch { /* ignore invalid metadataOverrides */ }
  }
  const finishedAt =
    typeof row.finishedAt === 'number' && Number.isFinite(row.finishedAt)
      ? row.finishedAt
      : typeof metadata.finishedAt === 'number' && Number.isFinite(metadata.finishedAt)
        ? metadata.finishedAt
        : undefined;

  // Use uri as primary, fall back to filePath for backward compatibility
  const sourceUri = row.uri || row.filePath || '';

  return {
    id: row.id,
    title: row.title,
    author: row.author || 'Unknown Author',
    description: row.description || undefined,
    format: row.format as BookFormat,
    uri: sourceUri,
    filePath: row.filePath || undefined,
    fileSize: row.fileSize || 0,
    coverUrl: row.coverUrl || undefined,
    thumbnailUrl: row.thumbnailUrl || undefined,
    coverColor: row.coverColor || '#3A3050',
    progress: row.progress || 0,
    currentCfi: row.currentCfi || undefined,
    currentChapter: row.currentChapter || undefined,
    chapterCount: row.chapterCount || 0,
    isFavorite: Boolean(row.isFavorite),
    collectionIds,
    dateAdded: row.dateAdded,
    lastReadDate: row.lastReadDate || undefined,
    finishedAt,
    availability: (row.availability as 'available' | 'missing') || 'available',
    metadata,
  };
}

export class SQLiteBookRepository implements BookRepository {
  // ================= BOOKS =================

  async getBooks(): Promise<Book[]> {
    if (Platform.OS === 'web') {
      const data = WebStorage.getItem('lirune_books');
      return data ? JSON.parse(data) : [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<BookRow>(
        'SELECT * FROM books ORDER BY dateAdded DESC'
      );
      return rows.map(parseBookRow);
    } catch (err) {
      logger.error(TAG, 'Error getting books', err);
      return [];
    }
  }

  async getBook(id: string): Promise<Book | null> {
    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      return books.find((b) => b.id === id) || null;
    }

    const db = await getDatabase();
    if (!db) return null;
    try {
      const row = await db.getFirstAsync<BookRow>(
        'SELECT * FROM books WHERE id = ?',
        [id]
      );
      return row ? parseBookRow(row) : null;
    } catch (err) {
      logger.error(TAG, `Error getting book ${id}`, err);
      return null;
    }
  }

  async addBook(book: Book): Promise<void> {
    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      const updated = [book, ...books.filter((b) => b.id !== book.id)];
      WebStorage.setItem('lirune_books', JSON.stringify(updated));
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      const metaObj = {
        ...(book.metadata || {}),
        ...(book.finishedAt !== undefined ? { finishedAt: book.finishedAt } : {}),
      } as Record<string, unknown>;
      const series = typeof metaObj.series === 'string' && metaObj.series.trim() ? metaObj.series.trim() : null;
      const rawIdx = metaObj.seriesIndex ?? metaObj.seriesNumber;
      const seriesIndex = rawIdx !== null && rawIdx !== undefined && rawIdx !== '' && Number.isFinite(Number(rawIdx))
        ? Number(rawIdx)
        : null;
      const tags = Array.isArray(metaObj.tags)
        ? [...new Set(metaObj.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => t.trim()))]
        : [];
      const finishedAt = typeof book.finishedAt === 'number' && Number.isFinite(book.finishedAt)
        ? Math.trunc(book.finishedAt)
        : (typeof metaObj.finishedAt === 'number' && Number.isFinite(metaObj.finishedAt) ? Math.trunc(metaObj.finishedAt) : null);
      const isMetadataEdited = metaObj.isMetadataEdited === true ? 1 : 0;
      const metadataOverridesJson = metaObj.metadataOverrides && typeof metaObj.metadataOverrides === 'object'
        ? JSON.stringify(metaObj.metadataOverrides)
        : '{}';

      const validCollectionIds: string[] = [];
      for (const collId of book.collectionIds || []) {
        if (typeof collId === 'string' && collId.trim() && !validCollectionIds.includes(collId)) {
          validCollectionIds.push(collId);
        }
      }

      // ON CONFLICT upsert keeps child FK rows (bookmarks, highlights, notes) intact instead of DELETE+INSERT.
      await db.runAsync(
        `INSERT INTO books (
          id, title, author, description, format, uri, filePath, fileSize,
          coverUrl, thumbnailUrl, coverColor, progress, currentCfi, currentChapter,
          chapterCount, isFavorite, collectionIds, dateAdded, lastReadDate,
          availability, metadata, series, seriesIndex, tagsJson, finishedAt,
          isMetadataEdited, metadataOverrides
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          author = excluded.author,
          description = excluded.description,
          format = excluded.format,
          uri = excluded.uri,
          filePath = excluded.filePath,
          fileSize = excluded.fileSize,
          coverUrl = excluded.coverUrl,
          thumbnailUrl = excluded.thumbnailUrl,
          coverColor = excluded.coverColor,
          progress = excluded.progress,
          currentCfi = excluded.currentCfi,
          currentChapter = excluded.currentChapter,
          chapterCount = excluded.chapterCount,
          isFavorite = excluded.isFavorite,
          collectionIds = excluded.collectionIds,
          dateAdded = excluded.dateAdded,
          lastReadDate = excluded.lastReadDate,
          availability = excluded.availability,
          metadata = excluded.metadata,
          series = excluded.series,
          seriesIndex = excluded.seriesIndex,
          tagsJson = excluded.tagsJson,
          finishedAt = excluded.finishedAt,
          isMetadataEdited = excluded.isMetadataEdited,
          metadataOverrides = excluded.metadataOverrides`,
        [
          book.id,
          book.title,
          book.author,
          book.description || null,
          book.format,
          book.uri,
          book.filePath || null,
          book.fileSize,
          book.coverUrl || null,
          book.thumbnailUrl || null,
          book.coverColor,
          book.progress,
          book.currentCfi || null,
          book.currentChapter || null,
          book.chapterCount || 0,
          book.isFavorite ? 1 : 0,
          JSON.stringify(validCollectionIds),
          book.dateAdded,
          book.lastReadDate || null,
          book.availability || 'available',
          JSON.stringify(metaObj),
          series,
          seriesIndex,
          JSON.stringify(tags),
          finishedAt,
          isMetadataEdited,
          metadataOverridesJson,
        ]
      );

      // Sync book_collections join table against existing collections so stale IDs cannot raise FK errors.
      await db.runAsync('DELETE FROM book_collections WHERE bookId = ?', [book.id]);
      for (const collId of validCollectionIds) {
        await db.runAsync(
          'INSERT OR IGNORE INTO book_collections (bookId, collectionId) SELECT ?, id FROM collections WHERE id = ?',
          [book.id, collId]
        );
      }

      // Sync book_tags join table
      await db.runAsync('DELETE FROM book_tags WHERE bookId = ?', [book.id]);
      for (const tag of tags) {
        await db.runAsync(
          'INSERT OR IGNORE INTO book_tags (bookId, tag) VALUES (?, ?)',
          [book.id, tag]
        );
      }
    } catch (err) {
      logger.error(TAG, 'Error adding book', err);
      throw err;
    }
  }

  async removeBook(id: string): Promise<void> {
    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      WebStorage.setItem(
        'lirune_books',
        JSON.stringify(books.filter((b) => b.id !== id))
      );
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync('DELETE FROM books WHERE id = ?', [id]);
    } catch (err) {
      logger.error(TAG, `Error removing book ${id}`, err);
      throw err;
    }
  }

  async updateBook(book: Book): Promise<void> {
    await this.addBook(book);
  }

  async searchBooks(query: string): Promise<Book[]> {
    const q = query.trim().toLowerCase();
    if (!q) return this.getBooks();

    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      return books.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.format.toLowerCase().includes(q)
      );
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<BookRow>(
        `SELECT * FROM books
         WHERE LOWER(title) LIKE ? OR LOWER(author) LIKE ? OR LOWER(format) LIKE ?
         ORDER BY dateAdded DESC`,
        [`%${q}%`, `%${q}%`, `%${q}%`]
      );
      return rows.map(parseBookRow);
    } catch (err) {
      logger.error(TAG, 'Error searching books', err);
      return [];
    }
  }

  async getBooksByCollection(collectionId: string): Promise<Book[]> {
    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      return books.filter((b) => b.collectionIds.includes(collectionId));
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<BookRow>(
        `SELECT b.* FROM books b
         INNER JOIN book_collections bc ON b.id = bc.bookId
         WHERE bc.collectionId = ?
         ORDER BY b.dateAdded DESC`,
        [collectionId]
      );
      return rows.map(parseBookRow);
    } catch (err) {
      logger.error(TAG, `Error getting books for collection ${collectionId}`, err);
      return [];
    }
  }

  async getFavoriteBooks(): Promise<Book[]> {
    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      return books.filter((b) => b.isFavorite);
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<BookRow>(
        'SELECT * FROM books WHERE isFavorite = 1 ORDER BY dateAdded DESC'
      );
      return rows.map(parseBookRow);
    } catch (err) {
      logger.error(TAG, 'Error getting favorite books', err);
      return [];
    }
  }

  async getRecentBooks(limit = 10): Promise<Book[]> {
    if (Platform.OS === 'web') {
      const books = await this.getBooks();
      return books
        .filter((b) => b.lastReadDate)
        .sort((a, b) => (b.lastReadDate || 0) - (a.lastReadDate || 0))
        .slice(0, limit);
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<BookRow>(
        'SELECT * FROM books WHERE lastReadDate IS NOT NULL ORDER BY lastReadDate DESC LIMIT ?',
        [limit]
      );
      return rows.map(parseBookRow);
    } catch (err) {
      logger.error(TAG, 'Error getting recent books', err);
      return [];
    }
  }

  // ================= COLLECTIONS =================

  async getCollections(): Promise<Collection[]> {
    if (Platform.OS === 'web') {
      const data = WebStorage.getItem('lirune_collections');
      return data ? JSON.parse(data) : [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<CollectionRow>(
        'SELECT * FROM collections ORDER BY name ASC'
      );
      const collections: Collection[] = [];
      for (const row of rows) {
        const bookRows = await db.getAllAsync<{ bookId: string }>(
          'SELECT bookId FROM book_collections WHERE collectionId = ?',
          [row.id]
        );
        collections.push({
          id: row.id,
          name: row.name,
          description: row.description || undefined,
          color: row.color,
          bookIds: bookRows.map((r) => r.bookId),
          dateCreated: row.dateCreated,
          dateModified: row.dateModified,
        });
      }
      return collections;
    } catch (err) {
      logger.error(TAG, 'Error getting collections', err);
      return [];
    }
  }

  async getCollection(id: string): Promise<Collection | null> {
    const colls = await this.getCollections();
    return colls.find((c) => c.id === id) || null;
  }

  async addCollection(collection: Collection): Promise<void> {
    if (Platform.OS === 'web') {
      const colls = await this.getCollections();
      const updated = [
        collection,
        ...colls.filter((c) => c.id !== collection.id),
      ];
      WebStorage.setItem('lirune_collections', JSON.stringify(updated));
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync(
        `INSERT OR REPLACE INTO collections (id, name, description, color, dateCreated, dateModified)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          collection.id,
          collection.name,
          collection.description || null,
          collection.color,
          collection.dateCreated,
          collection.dateModified,
        ]
      );
    } catch (err) {
      logger.error(TAG, 'Error adding collection', err);
      throw err;
    }
  }

  async removeCollection(id: string): Promise<void> {
    if (Platform.OS === 'web') {
      const colls = await this.getCollections();
      WebStorage.setItem(
        'lirune_collections',
        JSON.stringify(colls.filter((c) => c.id !== id))
      );
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync('DELETE FROM collections WHERE id = ?', [id]);
      await db.runAsync('DELETE FROM book_collections WHERE collectionId = ?', [id]);
      const affected = await db.getAllAsync<{ id: string; collectionIds: string | null }>(
        'SELECT id, collectionIds FROM books WHERE collectionIds LIKE ?',
        [`%"${id}"%`]
      );
      for (const row of affected) {
        try {
          const parsed = JSON.parse(row.collectionIds || '[]');
          if (Array.isArray(parsed) && parsed.includes(id)) {
            await db.runAsync(
              'UPDATE books SET collectionIds = ? WHERE id = ?',
              [JSON.stringify(parsed.filter((cid) => cid !== id)), row.id]
            );
          }
        } catch {
          // ignore malformed collectionIds JSON
        }
      }
    } catch (err) {
      logger.error(TAG, `Error removing collection ${id}`, err);
      throw err;
    }
  }

  async updateCollection(collection: Collection): Promise<void> {
    await this.addCollection(collection);
  }

  async addBookToCollection(bookId: string, collectionId: string): Promise<void> {
    const book = await this.getBook(bookId);
    if (!book) return;
    if (!book.collectionIds.includes(collectionId)) {
      book.collectionIds.push(collectionId);
      await this.updateBook(book);
    }
  }

  async removeBookFromCollection(
    bookId: string,
    collectionId: string
  ): Promise<void> {
    const book = await this.getBook(bookId);
    if (!book) return;
    book.collectionIds = book.collectionIds.filter((id) => id !== collectionId);
    await this.updateBook(book);
  }

  // ================= BOOKMARKS =================

  async getBookmarks(bookId: string): Promise<Bookmark[]> {
    if (Platform.OS === 'web') {
      const data = WebStorage.getItem(`lirune_bookmarks_${bookId}`);
      return data ? JSON.parse(data) : [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      if (parseArchiveVirtualBookId(bookId)) {
        const rows = await db.getAllAsync<any>(
          `SELECT id, virtualBookId as bookId, cfi, chapter, note as previewText, dateCreated
           FROM archive_annotations WHERE virtualBookId = ? AND kind = 'bookmark' ORDER BY dateCreated DESC`,
          [bookId]
        );
        return rows.map((r) => ({
          id: r.id,
          bookId: r.bookId,
          cfi: r.cfi,
          chapter: r.chapter || 'Chapter',
          previewText: r.previewText || undefined,
          dateCreated: r.dateCreated,
        }));
      }
      const rows = await db.getAllAsync<BookmarkRow>(
        'SELECT * FROM bookmarks WHERE bookId = ? ORDER BY dateCreated DESC',
        [bookId]
      );
      return rows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfi: r.cfi,
        chapter: r.chapter || 'Chapter',
        previewText: r.previewText || undefined,
        dateCreated: r.dateCreated,
      }));
    } catch (err) {
      logger.error(TAG, `Error getting bookmarks for book ${bookId}`, err);
      return [];
    }
  }

  async getAllBookmarks(): Promise<Bookmark[]> {
    if (Platform.OS === 'web') {
      return [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<BookmarkRow>(
        'SELECT * FROM bookmarks ORDER BY dateCreated DESC'
      );
      return rows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfi: r.cfi,
        chapter: r.chapter || 'Chapter',
        previewText: r.previewText || undefined,
        dateCreated: r.dateCreated,
      }));
    } catch (err) {
      logger.error(TAG, 'Error getting all bookmarks', err);
      return [];
    }
  }

  async addBookmark(bookmark: Bookmark): Promise<void> {
    if (Platform.OS === 'web') {
      const bookmarks = await this.getBookmarks(bookmark.bookId);
      const updated = [bookmark, ...bookmarks.filter((b) => b.id !== bookmark.id)];
      WebStorage.setItem(
        `lirune_bookmarks_${bookmark.bookId}`,
        JSON.stringify(updated)
      );
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      const archMeta = parseArchiveVirtualBookId(bookmark.bookId);
      if (archMeta) {
        await db.runAsync(
          `INSERT OR REPLACE INTO archive_annotations
           (id, virtualBookId, archiveId, kind, cfi, text, color, note, chapter, dateCreated, dateModified)
           VALUES (?, ?, ?, 'bookmark', ?, NULL, NULL, ?, ?, ?, ?)`,
          [
            bookmark.id,
            bookmark.bookId,
            archMeta.archiveId,
            bookmark.cfi,
            bookmark.previewText || null,
            bookmark.chapter,
            bookmark.dateCreated,
            bookmark.dateCreated,
          ]
        );
        return;
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO bookmarks (id, bookId, cfi, chapter, previewText, dateCreated)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          bookmark.id,
          bookmark.bookId,
          bookmark.cfi,
          bookmark.chapter,
          bookmark.previewText || null,
          bookmark.dateCreated,
        ]
      );
    } catch (err) {
      logger.error(TAG, 'Error adding bookmark', err);
      throw err;
    }
  }

  async removeBookmark(id: string): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync('DELETE FROM bookmarks WHERE id = ?', [id]);
      await db.runAsync('DELETE FROM archive_annotations WHERE id = ?', [id]);
    } catch (err) {
      logger.error(TAG, `Error removing bookmark ${id}`, err);
      throw err;
    }
  }

  // ================= HIGHLIGHTS =================

  async getHighlights(bookId: string): Promise<Highlight[]> {
    if (Platform.OS === 'web') {
      const data = WebStorage.getItem(`lirune_highlights_${bookId}`);
      return data ? JSON.parse(data) : [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      if (parseArchiveVirtualBookId(bookId)) {
        const rows = await db.getAllAsync<any>(
          `SELECT id, virtualBookId as bookId, cfi as cfiRange, text, color, note, chapter, dateCreated
           FROM archive_annotations WHERE virtualBookId = ? AND kind = 'highlight' ORDER BY dateCreated DESC`,
          [bookId]
        );
        return rows.map((r) => ({
          id: r.id,
          bookId: r.bookId,
          cfiRange: r.cfiRange,
          text: r.text || '',
          color: r.color || '#FFEB3B',
          note: r.note || undefined,
          chapter: r.chapter || undefined,
          dateCreated: r.dateCreated,
        }));
      }
      const rows = await db.getAllAsync<HighlightRow>(
        'SELECT * FROM highlights WHERE bookId = ? ORDER BY dateCreated DESC',
        [bookId]
      );
      return rows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfiRange: r.cfiRange,
        text: r.text,
        color: r.color,
        note: r.note || undefined,
        chapter: r.chapter || undefined,
        dateCreated: r.dateCreated,
      }));
    } catch (err) {
      logger.error(TAG, `Error getting highlights for book ${bookId}`, err);
      return [];
    }
  }

  async getAllHighlights(): Promise<Highlight[]> {
    if (Platform.OS === 'web') {
      return [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<HighlightRow>(
        'SELECT * FROM highlights ORDER BY dateCreated DESC'
      );
      return rows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfiRange: r.cfiRange,
        text: r.text,
        color: r.color,
        note: r.note || undefined,
        chapter: r.chapter || undefined,
        dateCreated: r.dateCreated,
      }));
    } catch (err) {
      logger.error(TAG, 'Error getting all highlights', err);
      return [];
    }
  }

  async addHighlight(highlight: Highlight): Promise<void> {
    if (Platform.OS === 'web') {
      const highlights = await this.getHighlights(highlight.bookId);
      const updated = [
        highlight,
        ...highlights.filter((h) => h.id !== highlight.id),
      ];
      WebStorage.setItem(
        `lirune_highlights_${highlight.bookId}`,
        JSON.stringify(updated)
      );
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      const archMeta = parseArchiveVirtualBookId(highlight.bookId);
      if (archMeta) {
        await db.runAsync(
          `INSERT OR REPLACE INTO archive_annotations
           (id, virtualBookId, archiveId, kind, cfi, text, color, note, chapter, dateCreated, dateModified)
           VALUES (?, ?, ?, 'highlight', ?, ?, ?, ?, ?, ?, ?)`,
          [
            highlight.id,
            highlight.bookId,
            archMeta.archiveId,
            highlight.cfiRange,
            highlight.text,
            highlight.color,
            highlight.note || null,
            highlight.chapter || null,
            highlight.dateCreated,
            highlight.dateCreated,
          ]
        );
        return;
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO highlights (id, bookId, cfiRange, text, color, note, chapter, dateCreated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          highlight.id,
          highlight.bookId,
          highlight.cfiRange,
          highlight.text,
          highlight.color,
          highlight.note || null,
          highlight.chapter || null,
          highlight.dateCreated,
        ]
      );
    } catch (err) {
      logger.error(TAG, 'Error adding highlight', err);
      throw err;
    }
  }

  async removeHighlight(id: string): Promise<void> {
    if (Platform.OS === 'web') return;

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync('DELETE FROM highlights WHERE id = ?', [id]);
      await db.runAsync('DELETE FROM archive_annotations WHERE id = ?', [id]);
    } catch (err) {
      logger.error(TAG, `Error removing highlight ${id}`, err);
      throw err;
    }
  }

  // ================= NOTES =================

  async getNotes(bookId: string): Promise<Note[]> {
    if (Platform.OS === 'web') {
      const data = WebStorage.getItem(`lirune_notes_${bookId}`);
      return data ? JSON.parse(data) : [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      if (parseArchiveVirtualBookId(bookId)) {
        const rows = await db.getAllAsync<any>(
          `SELECT id, virtualBookId as bookId, cfi, text, chapter, dateCreated, dateModified
           FROM archive_annotations WHERE virtualBookId = ? AND kind = 'note' ORDER BY dateCreated DESC`,
          [bookId]
        );
        return rows.map((r) => ({
          id: r.id,
          bookId: r.bookId,
          cfi: r.cfi,
          text: r.text || '',
          chapter: r.chapter || undefined,
          dateCreated: r.dateCreated,
          dateModified: r.dateModified,
        }));
      }
      const rows = await db.getAllAsync<NoteRow>(
        'SELECT * FROM notes WHERE bookId = ? ORDER BY dateCreated DESC',
        [bookId]
      );
      return rows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfi: r.cfi,
        text: r.text,
        chapter: r.chapter || undefined,
        dateCreated: r.dateCreated,
        dateModified: r.dateModified,
      }));
    } catch (err) {
      logger.error(TAG, `Error getting notes for book ${bookId}`, err);
      return [];
    }
  }

  async getAllNotes(): Promise<Note[]> {
    if (Platform.OS === 'web') {
      return [];
    }

    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<NoteRow>(
        'SELECT * FROM notes ORDER BY dateCreated DESC'
      );
      return rows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfi: r.cfi,
        text: r.text,
        chapter: r.chapter || undefined,
        dateCreated: r.dateCreated,
        dateModified: r.dateModified,
      }));
    } catch (err) {
      logger.error(TAG, 'Error getting all notes', err);
      return [];
    }
  }

  async addNote(note: Note): Promise<void> {
    if (Platform.OS === 'web') {
      const notes = await this.getNotes(note.bookId);
      const updated = [note, ...notes.filter((n) => n.id !== note.id)];
      WebStorage.setItem(`lirune_notes_${note.bookId}`, JSON.stringify(updated));
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      const archMeta = parseArchiveVirtualBookId(note.bookId);
      if (archMeta) {
        await db.runAsync(
          `INSERT OR REPLACE INTO archive_annotations
           (id, virtualBookId, archiveId, kind, cfi, text, color, note, chapter, dateCreated, dateModified)
           VALUES (?, ?, ?, 'note', ?, ?, NULL, NULL, ?, ?, ?)`,
          [
            note.id,
            note.bookId,
            archMeta.archiveId,
            note.cfi,
            note.text,
            note.chapter || null,
            note.dateCreated,
            note.dateModified,
          ]
        );
        return;
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO notes (id, bookId, cfi, text, chapter, dateCreated, dateModified)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          note.id,
          note.bookId,
          note.cfi,
          note.text,
          note.chapter || null,
          note.dateCreated,
          note.dateModified,
        ]
      );
    } catch (err) {
      logger.error(TAG, 'Error adding note', err);
      throw err;
    }
  }

  async updateNote(note: Note): Promise<void> {
    await this.addNote(note);
  }

  async removeNote(id: string): Promise<void> {
    if (Platform.OS === 'web') return;

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync('DELETE FROM notes WHERE id = ?', [id]);
      await db.runAsync('DELETE FROM archive_annotations WHERE id = ?', [id]);
    } catch (err) {
      logger.error(TAG, `Error removing note ${id}`, err);
      throw err;
    }
  }

  // ================= READING PROGRESS =================

  async getReadingProgress(bookId: string): Promise<ReadingProgress | null> {
    if (Platform.OS === 'web') {
      const data = WebStorage.getItem(`lirune_progress_${bookId}`);
      return data ? JSON.parse(data) : null;
    }

    const db = await getDatabase();
    if (!db) return null;
    try {
      if (parseArchiveVirtualBookId(bookId)) {
        const row = await db.getFirstAsync<any>(
          'SELECT virtualBookId as bookId, cfi, chapter, progressPercent, timeSpent, lastRead FROM archive_reading_progress WHERE virtualBookId = ?',
          [bookId]
        );
        if (!row) return null;
        return {
          bookId: row.bookId,
          cfi: row.cfi,
          chapter: row.chapter || 'Chapter',
          progressPercent: row.progressPercent || 0,
          timeSpent: row.timeSpent || 0,
          lastRead: row.lastRead,
        };
      }
      const row = await db.getFirstAsync<ProgressRow>(
        'SELECT * FROM reading_progress WHERE bookId = ?',
        [bookId]
      );
      if (!row) return null;
      return {
        bookId: row.bookId,
        cfi: row.cfi,
        chapter: row.chapter || 'Chapter',
        progressPercent: row.progressPercent || 0,
        timeSpent: row.timeSpent || 0,
        lastRead: row.lastRead,
      };
    } catch (err) {
      logger.error(TAG, `Error getting reading progress for book ${bookId}`, err);
      return null;
    }
  }

  async updateReadingProgress(progress: ReadingProgress): Promise<void> {
    if (Platform.OS === 'web') {
      WebStorage.setItem(
        `lirune_progress_${progress.bookId}`,
        JSON.stringify(progress)
      );
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      const archMeta = parseArchiveVirtualBookId(progress.bookId);
      if (archMeta) {
        await db.runAsync(
          `UPDATE archive_reading_progress
           SET cfi = ?, chapter = ?, progressPercent = ?, timeSpent = ?, lastRead = ?
           WHERE virtualBookId = ?`,
          [
            progress.cfi,
            progress.chapter,
            progress.progressPercent,
            progress.timeSpent,
            progress.lastRead,
            progress.bookId,
          ]
        );
        return;
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO reading_progress (bookId, cfi, chapter, progressPercent, timeSpent, lastRead)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          progress.bookId,
          progress.cfi,
          progress.chapter,
          progress.progressPercent,
          progress.timeSpent,
          progress.lastRead,
        ]
      );

      // Also update books table with last read date and progress
      await db.runAsync(
        `UPDATE books
         SET progress = ?, currentCfi = ?, currentChapter = ?, lastReadDate = ?
         WHERE id = ?`,
        [
          progress.progressPercent,
          progress.cfi,
          progress.chapter,
          progress.lastRead,
          progress.bookId,
        ]
      );
    } catch (err) {
      logger.error(TAG, 'Error updating reading progress', err);
      throw err;
    }
  }

  // ================= PREFERENCES =================

  async getPreference<T>(key: string, defaultValue: T): Promise<T> {
    if (Platform.OS === 'web') {
      const val = WebStorage.getItem(`lirune_pref_${key}`);
      return val ? JSON.parse(val) : defaultValue;
    }

    const db = await getDatabase();
    if (!db) return defaultValue;
    try {
      const row = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM preferences WHERE key = ?',
        [key]
      );
      if (!row) return defaultValue;
      return JSON.parse(row.value) as T;
    } catch {
      return defaultValue;
    }
  }

  async setPreference<T>(key: string, value: T): Promise<void> {
    if (Platform.OS === 'web') {
      WebStorage.setItem(`lirune_pref_${key}`, JSON.stringify(value));
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync(
        'INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)',
        [key, JSON.stringify(value)]
      );
    } catch (err) {
      logger.error(TAG, `Error setting preference ${key}`, err);
    }
  }

  // ================= DATA MANAGEMENT =================

  async exportData(): Promise<string> {
    const books = await this.getBooks();
    const collections = await this.getCollections();
    const readingProgress = await Promise.all(books.map((book) => this.getReadingProgress(book.id)));
    const db = await getDatabase();
    let bookmarks: Bookmark[] = [];
    let highlights: Highlight[] = [];
    let notes: Note[] = [];
    let savedWords: Record<string, unknown>[] = [];
    let settings: Record<string, unknown> = {};
    if (db && Platform.OS !== 'web') {
      const bRows = await db.getAllAsync<BookmarkRow>('SELECT * FROM bookmarks');
      bookmarks = bRows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfi: r.cfi,
        chapter: r.chapter || 'Chapter',
        previewText: r.previewText || undefined,
        dateCreated: r.dateCreated,
      }));
      const hRows = await db.getAllAsync<HighlightRow>('SELECT * FROM highlights');
      highlights = hRows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfiRange: r.cfiRange,
        color: r.color,
        text: r.text,
        note: r.note || undefined,
        dateCreated: r.dateCreated,
      }));
      const nRows = await db.getAllAsync<NoteRow>('SELECT * FROM notes');
      notes = nRows.map((r) => ({
        id: r.id,
        bookId: r.bookId,
        cfi: r.cfi,
        text: r.text,
        chapter: r.chapter || undefined,
        dateCreated: r.dateCreated,
        dateModified: r.dateModified,
      }));
      savedWords = await db.getAllAsync<Record<string, unknown>>(
        'SELECT id, word, definition, bookId, bookTitle, context, dateCreated FROM saved_words'
      );
      const preferences = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM preferences');
      settings = Object.fromEntries(preferences.filter((item) => BACKUP_PREFERENCE_KEYS.has(item.key)).map((item) => {
        try { return [item.key, JSON.parse(item.value)]; }
        catch { return [item.key, null]; }
      }));
    }
    const annotations = [
      ...bookmarks.map((item) => ({ id: item.id, bookId: item.bookId, type: 'bookmark', text: item.previewText || '', note: '', chapter: item.chapter, cfi: item.cfi, dateAdded: item.dateCreated })),
      ...highlights.map((item) => ({ id: item.id, bookId: item.bookId, type: 'highlight', text: item.text, note: item.note || '', chapter: item.chapter || '', cfi: item.cfiRange, color: item.color, dateAdded: item.dateCreated })),
      ...notes.map((item) => ({ id: item.id, bookId: item.bookId, type: 'note', text: item.text, note: item.text, chapter: item.chapter || '', cfi: item.cfi, dateAdded: item.dateCreated })),
    ];
    const backupBooks = books.map((book) => ({
      ...book,
      description: book.description || '',
      favorite: book.isFavorite,
      progressPercent: book.progress,
      availability: book.availability || 'available',
    }));
    const backupCollections = collections.map((collection) => ({
      ...collection,
      bookIds: collection.bookIds || [],
    }));
    const preferences = { ...settings };
    return JSON.stringify({
      format: 'LIRUNE_METADATA_BACKUP',
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      generator: 'Lirune Reader',
      contents: ['books', 'annotations', 'collections', 'preferences'],
      books: backupBooks,
      annotations,
      collections: backupCollections,
      preferences,
      // Keep the original Android sections so existing restore tools can still read it.
      bookmarks,
      highlights,
      notes,
      readingProgress: readingProgress.filter(Boolean),
      savedWords,
    }, null, 2);
  }

  async importData(json: string): Promise<void> {
    try {
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.books)) {
        throw new Error('Invalid Lirune backup data.');
      }
      if ((parsed.format && parsed.format !== 'LIRUNE_METADATA_BACKUP') ||
          (parsed.version !== undefined && (!Number.isInteger(parsed.version) || parsed.version < 1 || parsed.version > BACKUP_VERSION))) {
        throw new Error('Unsupported Lirune backup format or version.');
      }
      const existingBooks = new Set((await this.getBooks()).map((book) => book.id));
      const existingCollections = new Set((await this.getCollections()).map((collection) => collection.id));
      if (Array.isArray(parsed.books)) {
        for (const rawBook of parsed.books) {
          const book = sanitizeBackupBook(rawBook);
          if (!book || existingBooks.has(book.id)) continue;
          await this.addBook(book);
          existingBooks.add(book.id);
        }
      }
      if (Array.isArray(parsed.collections)) {
        for (const c of parsed.collections) {
          if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') continue;
          if (!existingCollections.has(c.id)) {
            await this.addCollection({
              ...c,
              color: typeof c.color === 'string' && /^#[\da-f]{6}$/i.test(c.color) ? c.color : '#7B88A8',
              bookIds: [],
            });
            existingCollections.add(c.id);
          }
          const memberIds = Array.isArray(c.bookIds) ? c.bookIds :
            parsed.books.filter((book: any) => Array.isArray(book?.collectionIds) && book.collectionIds.includes(c.id)).map((book: any) => book.id);
          for (const bookId of memberIds) {
            if (typeof bookId === 'string' && existingBooks.has(bookId)) await this.addBookToCollection(bookId, c.id);
          }
        }
      }
      if (Array.isArray(parsed.annotations)) {
        for (const ann of parsed.annotations) {
          if (!ann || typeof ann.id !== 'string' || !existingBooks.has(ann.bookId)) continue;
          const dateCreated = Number(ann.dateCreated ?? ann.dateAdded) || Date.now();
          if (ann.type === 'bookmark' && typeof ann.cfi === 'string') {
            await this.addBookmark({ id: ann.id, bookId: ann.bookId, cfi: ann.cfi, chapter: ann.chapter || 'Reading', previewText: ann.text || undefined, dateCreated });
          } else if (ann.type === 'highlight' && typeof (ann.cfiRange || ann.cfi) === 'string') {
            await this.addHighlight({ id: ann.id, bookId: ann.bookId, cfiRange: ann.cfiRange || ann.cfi, text: ann.text || '', color: ann.color || '#FFEB3B', note: ann.note || undefined, chapter: ann.chapter || undefined, dateCreated });
          } else if (ann.type === 'note' && typeof ann.cfi === 'string') {
            await this.addNote({ id: ann.id, bookId: ann.bookId, cfi: ann.cfi, text: ann.note || ann.text || '', chapter: ann.chapter || undefined, dateCreated, dateModified: Number(ann.dateModified) || dateCreated });
          }
        }
      } else if (Array.isArray(parsed.bookmarks)) {
        for (const bm of parsed.bookmarks) {
          if (bm && existingBooks.has(bm.bookId) && typeof bm.id === 'string' && typeof bm.cfi === 'string') await this.addBookmark(bm);
        }
      }
      if (Array.isArray(parsed.highlights)) {
        for (const hl of parsed.highlights) {
          if (hl && existingBooks.has(hl.bookId) && typeof hl.id === 'string' && typeof hl.cfiRange === 'string' && typeof hl.text === 'string') await this.addHighlight(hl);
        }
      }
      if (Array.isArray(parsed.notes)) {
        for (const n of parsed.notes) {
          if (n && existingBooks.has(n.bookId) && typeof n.id === 'string' && typeof n.cfi === 'string' && typeof n.text === 'string') await this.addNote(n);
        }
      }
      if (Array.isArray(parsed.readingProgress)) {
        for (const progress of parsed.readingProgress) {
          if (!progress || !existingBooks.has(progress.bookId) || typeof progress.cfi !== 'string') continue;
          await this.updateReadingProgress({
            bookId: progress.bookId,
            cfi: progress.cfi,
            chapter: typeof progress.chapter === 'string' ? progress.chapter : 'Reading',
            progressPercent: Math.max(0, Math.min(100, Number(progress.progressPercent) || 0)),
            timeSpent: Math.max(0, Number(progress.timeSpent) || 0),
            lastRead: Number(progress.lastRead) || Date.now(),
          });
        }
      }
      const importedSettings = parsed.settings || parsed.preferences;
      if (importedSettings && typeof importedSettings === 'object' && !Array.isArray(importedSettings)) {
        for (const [key, value] of Object.entries(importedSettings)) {
          if (BACKUP_PREFERENCE_KEYS.has(key)) await this.setPreference(key, value);
        }
      }
      if (Array.isArray(parsed.savedWords)) {
        const db = await getDatabase();
        for (const item of parsed.savedWords) {
          if (!item || typeof item.id !== 'string' || typeof item.word !== 'string' || typeof item.definition !== 'string') continue;
          await db?.runAsync(
            `INSERT OR IGNORE INTO saved_words (id, word, definition, bookId, bookTitle, context, dateCreated) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [item.id, item.word, item.definition, item.bookId || null, item.bookTitle || null, item.context || null, Number(item.dateCreated) || Date.now()]
          );
        }
      }
    } catch (err) {
      logger.error(TAG, 'Error importing data', err);
      throw err;
    }
  }

  // ================= READING DAYS (v5) =================

  async recordReadingDayDelta(
    date: string,
    deltaSeconds: number,
    deltaPages: number,
    deltaWords = 0
  ): Promise<void> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const sec = Math.max(0, Math.round(deltaSeconds));
    const pages = Math.max(0, Math.round(deltaPages));
    const words = Math.max(0, Math.round(deltaWords));
    if (sec === 0 && pages === 0 && words === 0) return;

    if (Platform.OS === 'web') {
      const existing = JSON.parse(WebStorage.getItem('lirune_reading_days') || '[]') as {
        date: string; seconds: number; pages: number; words: number;
      }[];
      const byDate = new Map(existing.map((d) => [d.date, d]));
      const cur = byDate.get(date) || { date, seconds: 0, pages: 0, words: 0 };
      cur.seconds += sec;
      cur.pages += pages;
      cur.words += words;
      byDate.set(date, cur);
      WebStorage.setItem('lirune_reading_days', JSON.stringify([...byDate.values()]));
      return;
    }

    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync(
        `INSERT INTO reading_days (date, seconds, pages, words, updatedAt)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET
           seconds = seconds + excluded.seconds,
           pages = pages + excluded.pages,
           words = words + excluded.words,
           updatedAt = excluded.updatedAt`,
        [date, sec, pages, words, Date.now()]
      );
    } catch (err) {
      logger.warn(TAG, `Failed updating reading_days for ${date}`, err);
    }
  }

  async getReadingDays(): Promise<{ date: string; seconds: number; pages: number; words: number }[]> {
    if (Platform.OS === 'web') {
      return JSON.parse(WebStorage.getItem('lirune_reading_days') || '[]');
    }
    const db = await getDatabase();
    if (!db) return [];
    try {
      return await db.getAllAsync<{ date: string; seconds: number; pages: number; words: number }>(
        'SELECT date, seconds, pages, words FROM reading_days ORDER BY date ASC'
      );
    } catch (err) {
      logger.warn(TAG, 'Failed reading reading_days table', err);
      return [];
    }
  }

  async setReadingDaysBulk(
    days: { date: string; seconds: number; pages: number; words?: number }[]
  ): Promise<void> {
    if (!Array.isArray(days) || days.length === 0) return;
    if (Platform.OS === 'web') {
      WebStorage.setItem(
        'lirune_reading_days',
        JSON.stringify(days.map((d) => ({ date: d.date, seconds: d.seconds, pages: d.pages, words: d.words ?? 0 })))
      );
      return;
    }
    const db = await getDatabase();
    if (!db) return;
    for (const day of days) {
      if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) continue;
      await db.runAsync(
        `INSERT INTO reading_days (date, seconds, pages, words, updatedAt)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET
           seconds = MAX(seconds, excluded.seconds),
           pages = MAX(pages, excluded.pages),
           words = MAX(words, excluded.words),
           updatedAt = excluded.updatedAt`,
        [
          day.date,
          Math.max(0, Math.round(Number(day.seconds) || 0)),
          Math.max(0, Math.round(Number(day.pages) || 0)),
          Math.max(0, Math.round(Number(day.words) || 0)),
          Date.now(),
        ]
      );
    }
  }

  // ================= ARCHIVE CONTAINERS =================

  async getArchives(): Promise<ArchiveContainer[]> {
    if (Platform.OS === 'web') return [];
    const db = await getDatabase();
    if (!db) return [];
    try {
      return await db.getAllAsync<ArchiveContainer>('SELECT * FROM archives ORDER BY dateAdded DESC');
    } catch (err) {
      logger.error(TAG, 'Error getting archives', err);
      return [];
    }
  }

  async getArchive(id: string): Promise<ArchiveContainer | null> {
    if (Platform.OS === 'web') return null;
    const db = await getDatabase();
    if (!db) return null;
    try {
      return (await db.getFirstAsync<ArchiveContainer>('SELECT * FROM archives WHERE id = ?', [id])) || null;
    } catch (err) {
      logger.error(TAG, `Error getting archive ${id}`, err);
      return null;
    }
  }

  async saveArchive(archive: ArchiveContainer): Promise<void> {
    if (Platform.OS === 'web') return;
    const db = await getDatabase();
    if (!db) return;
    await db.runAsync(
      `INSERT OR REPLACE INTO archives
       (id, name, originalName, format, managedUri, sourceUri, sizeBytes, fingerprint, entryCount, supportedBookCount, availability, dateAdded, lastOpenedDate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        archive.id,
        archive.name,
        archive.originalName,
        archive.format,
        archive.managedUri,
        archive.sourceUri || null,
        archive.sizeBytes,
        archive.fingerprint,
        archive.entryCount,
        archive.supportedBookCount,
        archive.availability,
        archive.dateAdded,
        archive.lastOpenedDate,
      ]
    );
  }

  async deleteArchive(id: string): Promise<void> {
    if (Platform.OS === 'web') return;
    const db = await getDatabase();
    if (!db) return;
    await db.runAsync('DELETE FROM archives WHERE id = ?', [id]);
  }

  async upsertArchiveEntryMeta(
    virtualBookId: string,
    archiveId: string,
    entryPath: string,
    title: string,
    format: string
  ): Promise<void> {
    if (Platform.OS === 'web') return;
    const db = await getDatabase();
    if (!db) return;
    await db.runAsync(
      `INSERT INTO archive_reading_progress
       (virtualBookId, archiveId, entryPath, title, format, cfi, chapter, progressPercent, timeSpent, lastRead)
       VALUES (?, ?, ?, ?, ?, '', 'Reading', 0, 0, ?)
       ON CONFLICT(virtualBookId) DO UPDATE SET lastRead = excluded.lastRead`,
      [virtualBookId, archiveId, entryPath, title, format, Date.now()]
    );
  }

  async clearAllData(): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }

    const db = await getDatabase();
    if (!db) return;

    const docDir = FileSystem.documentDirectory || '';
    const cacheDir = FileSystem.cacheDirectory || '';
    const cleanupDirs = [
      docDir ? `${docDir}books/` : '',
      docDir ? `${docDir}covers/` : '',
      docDir ? `${docDir}archives/` : '',
      docDir ? `${docDir}fonts/` : '',
      docDir ? `${docDir}exports/` : '',
      cacheDir ? `${cacheDir}lirune_cache/` : '',
      cacheDir ? `${cacheDir}zip_extracted/` : '',
      cacheDir ? `${cacheDir}rar_extracted/` : '',
    ].filter(Boolean);

    await executeClearAllData(
      db,
      async (uri) => {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      },
      cleanupDirs
    );
  }
}
