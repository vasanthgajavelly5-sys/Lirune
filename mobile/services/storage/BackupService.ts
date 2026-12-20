/**
 * Lirune Reader Mobile — Backup / Restore Service
 * Exports the full library state (books metadata, settings, annotations) as JSON.
 * Does NOT export binary book files — only metadata and preferences.
 */
import JSZip from 'jszip';
import zipSafety from '../../../shared/zipSafety.js';
import { logger } from '../../utils/logger.ts';
import { type Book, type BookFormat, type Collection, SUPPORTED_FORMATS } from '../../models/Book.ts';

const { readZipEntryBounded, validateZipEntriesBounded, validateZipStructure } = zipSafety;

const TAG = 'BackupService';
const BACKUP_VERSION = 1;
const BACKUP_FORMAT = 'LIRUNE_METADATA_BACKUP';
const OFFLINE_BUNDLE_FORMAT = 'LIRUNE_OFFLINE_BACKUP_BUNDLE';
const OFFLINE_BUNDLE_MAX_BYTES = 512 * 1024 * 1024;
const MAX_FONT_BYTES = 20 * 1024 * 1024;
const BACKUP_PREFERENCE_KEYS = new Set([
  'appTheme', 'appLanguage', 'readerTheme', 'accentColor', 'readerSettings', 'libraryView',
  'appPrefs', 'readingProfiles', 'accessibility', 'bookOverrides', 'savedVocabulary',
  'readingDailyTotals', 'readingDailyProgress', 'dailyGoalMinutes', 'dailyGoalCelebratedDate', 'userDictionaries',
]);

// Minimal RFC 6234 SHA-256 so backup fingerprints match Desktop offline without Node crypto.
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function compressSha256Block(h: Uint32Array, w: Uint32Array, block: Uint8Array, offset: number): void {
  const view = new DataView(block.buffer, block.byteOffset + offset, 64);
  for (let i = 0; i < 16; i++) w[i] = view.getUint32(i * 4, false);
  for (let i = 16; i < 64; i++) {
    const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
    const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
  }
  let [a, b, c, d, e, f, g, hh] = h;
  for (let i = 0; i < 64; i++) {
    const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const ch = (e & f) ^ (~e & g);
    const temp1 = (hh + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
    const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const temp2 = (s0 + maj) >>> 0;
    hh = g; g = f; f = e; e = (d + temp1) >>> 0;
    d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
  }
  h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
  h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
}

/** Incremental RFC 6234 SHA-256 hasher so large backup entries do not need full-buffer hashing. */
export function createSha256(): { update: (chunk: Uint8Array) => void; digest: () => string } {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const block = new Uint8Array(64);
  let blockLen = 0;
  let totalBytes = 0;
  let finalized = false;

  return {
    update(chunk: Uint8Array): void {
      if (finalized) throw new Error('SHA-256 instance already finalized');
      let pos = 0;
      totalBytes += chunk.byteLength;
      if (blockLen > 0) {
        const needed = Math.min(64 - blockLen, chunk.byteLength);
        block.set(chunk.subarray(0, needed), blockLen);
        blockLen += needed;
        pos += needed;
        if (blockLen === 64) {
          compressSha256Block(h, w, block, 0);
          blockLen = 0;
        }
      }
      while (pos + 64 <= chunk.byteLength) {
        compressSha256Block(h, w, chunk, pos);
        pos += 64;
      }
      if (pos < chunk.byteLength) {
        block.set(chunk.subarray(pos), 0);
        blockLen = chunk.byteLength - pos;
      }
    },
    digest(): string {
      if (!finalized) {
        finalized = true;
        const pad = new Uint8Array(blockLen >= 56 ? 128 : 64);
        pad.set(block.subarray(0, blockLen), 0);
        pad[blockLen] = 0x80;
        const view = new DataView(pad.buffer);
        view.setUint32(pad.length - 8, Math.floor((totalBytes * 8) / 0x100000000), false);
        view.setUint32(pad.length - 4, (totalBytes * 8) >>> 0, false);
        for (let offset = 0; offset < pad.length; offset += 64) {
          compressSha256Block(h, w, pad, offset);
        }
      }
      return Array.from(h).map((word) => word.toString(16).padStart(8, '0')).join('');
    },
  };
}

export function sha256Hex(bytes: Uint8Array): string {
  const hasher = createSha256();
  hasher.update(bytes);
  return hasher.digest();
}

export interface OfflineBundleManifest {
  format: typeof OFFLINE_BUNDLE_FORMAT;
  version: number;
  createdAt: string;
  metadata: LiruneBackup & Record<string, unknown>;
  bookFiles: { bookId: string; entry: string; originalName: string; size: number; fingerprint: string | null }[];
  fontFiles: { id: string; name: string; family: string; format: 'truetype' | 'opentype' | 'woff2'; entry: string; size: number }[];
}

export interface LiruneBackup {
  format?: string;
  version: number;
  exportedAt: string;
  books: unknown[];
  collections: unknown[];
  settings: Record<string, unknown>;
  annotations: unknown[];
  readingDays?: { date: string; seconds: number; pages: number; words?: number }[];
}

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

interface ImportedRecordTracker {
  bookIds: string[];
  collectionIds: string[];
  annotations: { id: string; kind: 'bookmark' | 'highlight' | 'note' }[];
  previousPreferences: Map<string, { existed: boolean; value: unknown }>;
}

interface BookStreamWriter {
  writeChunk: (chunk: Uint8Array) => Promise<void>;
  commit: () => Promise<{ destPath: string; fileSize: number }>;
  abort: () => Promise<void>;
}

const MISSING_PREF_SENTINEL = Symbol('missing_pref');

function encodeUint8Base64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function streamEntryToBookFile(
  zipEntry: JSZip.JSZipObject,
  originalName: string,
  expectedFingerprint: string | null | undefined,
  writer: BookStreamWriter
): Promise<{ destPath: string; fileSize: number }> {
  const hasher = createSha256();
  try {
    await new Promise<void>((resolve, reject) => {
      const streamable = zipEntry as JSZip.JSZipObject & {
        internalStream?: (type: 'uint8array') => {
          on: (event: string, listener: (...args: any[]) => void) => void;
          pause: () => void;
          resume: () => void;
        };
      };
      if (typeof streamable.internalStream !== 'function') {
        reject(new Error(`Archive entry does not support bounded stream extraction: ${originalName}`));
        return;
      }
      const stream = streamable.internalStream('uint8array');
      let settled = false;
      let bytesRead = 0;
      let queue: Promise<void> = Promise.resolve();

      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        try { stream.pause(); } catch { /* ignore pause failure */ }
        reject(err instanceof Error ? err : new Error(String(err)));
      };

      stream.on('data', (rawChunk: Uint8Array | ArrayBuffer) => {
        if (settled) return;
        const chunk = rawChunk instanceof Uint8Array ? rawChunk : new Uint8Array(rawChunk);
        bytesRead += chunk.byteLength;
        if (bytesRead > OFFLINE_BUNDLE_MAX_BYTES) {
          fail(new Error(`Portable backup entry exceeds the 512 MB limit: ${originalName}`));
          return;
        }
        hasher.update(chunk);
        stream.pause();
        queue = queue
          .then(() => writer.writeChunk(chunk))
          .then(() => {
            if (!settled) stream.resume();
          })
          .catch(fail);
      });

      stream.on('error', fail);
      stream.on('end', () => {
        queue
          .then(() => {
            if (settled) return;
            settled = true;
            resolve();
          })
          .catch(fail);
      });

      stream.resume();
    });

    const actualSha = hasher.digest();
    if (expectedFingerprint && actualSha !== String(expectedFingerprint).toLowerCase()) {
      throw new Error(`Checksum mismatch while restoring ${originalName}.`);
    }
    return await writer.commit();
  } catch (err) {
    await writer.abort().catch((abortErr) => logger.warn(TAG, 'Failed to abort restored book writer', abortErr));
    throw err;
  }
}

async function rollbackBundleImport(
  repo: any,
  tracker: ImportedRecordTracker,
  createdPaths: string[],
  createdFontIds: string[],
  options: { deleteBookFile?: (destPath: string) => Promise<void>; deleteCustomFont?: (id: string) => Promise<void> }
): Promise<void> {
  for (const path of createdPaths) {
    if (!options.deleteBookFile) break;
    await options.deleteBookFile(path).catch((err) => logger.warn(TAG, `Rollback failed for file ${path}`, err));
  }
  for (const fontId of createdFontIds) {
    if (!options.deleteCustomFont) break;
    await options.deleteCustomFont(fontId).catch((err) => logger.warn(TAG, `Rollback failed for font ${fontId}`, err));
  }
  for (const ann of tracker.annotations) {
    try {
      if (ann.kind === 'bookmark') await repo.removeBookmark?.(ann.id);
      else if (ann.kind === 'highlight') await repo.removeHighlight?.(ann.id);
      else if (ann.kind === 'note') await repo.removeNote?.(ann.id);
    } catch (err) {
      logger.warn(TAG, `Rollback failed for annotation ${ann.id}`, err);
    }
  }
  for (const collectionId of tracker.collectionIds) {
    await repo.removeCollection?.(collectionId).catch((err: unknown) => logger.warn(TAG, `Rollback failed for collection ${collectionId}`, err));
  }
  for (const bookId of tracker.bookIds) {
    await repo.removeBook?.(bookId).catch((err: unknown) => logger.warn(TAG, `Rollback failed for book ${bookId}`, err));
  }
  if (repo.setPreference) {
    for (const [key, prev] of tracker.previousPreferences.entries()) {
      await repo.setPreference(key, prev.existed ? prev.value : null).catch((err: unknown) => logger.warn(TAG, `Rollback failed for pref ${key}`, err));
    }
  }
}

export const BackupService = {
  /**
   * Collect all library data and return a JSON string ready to write to a file.
   */
  async exportLibrary(customRepo?: any): Promise<string> {
    let repo = customRepo;
    if (!repo) {
      const { getBookRepository } = await import('../../repositories/index.ts');
      repo = getBookRepository();
    }
    try {
      const [books, collections, bookmarks, highlights, notes, legacyAnnotations, readingDays] = await Promise.all([
        repo.getBooks?.() ?? [],
        repo.getCollections?.() ?? [],
        repo.getAllBookmarks?.() ?? [],
        repo.getAllHighlights?.() ?? [],
        repo.getAllNotes?.() ?? [],
        repo.getAnnotations?.() ?? [],
        repo.getReadingDays?.() ?? [],
      ]);
      const annotations = [
        ...bookmarks.map((item: any) => ({ ...item, type: 'bookmark', cfi: item.cfi, text: item.previewText })),
        ...highlights.map((item: any) => ({ ...item, type: 'highlight', cfi: item.cfiRange, noteText: item.note })),
        ...notes.map((item: any) => ({ ...item, type: 'note', cfi: item.cfi, noteText: item.text })),
        ...legacyAnnotations.filter((item: any) => isRecord(item) && typeof item.id === 'string' && typeof item.bookId === 'string'),
      ];
      const uniqueAnnotations = [...new Map(annotations.map((item: any) => [item.id, item])).values()];

      const settingKeys = [
        ...BACKUP_PREFERENCE_KEYS,
      ];
      const settings: Record<string, unknown> = {};
      for (const key of settingKeys) {
        settings[key] = await repo.getPreference?.(key, null);
      }

      const safeBooks = books.map((book: any) => ({
        id: book.id,
        title: book.title || 'Untitled',
        author: book.author || '',
        description: book.description || '',
        format: book.format || 'epub',
        originalName: book.originalName || '',
        fileSize: Number.isFinite(Number(book.fileSize)) ? Number(book.fileSize) : null,
        fingerprint: typeof book.fingerprint === 'string' ? book.fingerprint : null,
        chapterCount: Number.isFinite(Number(book.chapterCount)) ? Number(book.chapterCount) : null,
        favorite: Boolean(book.favorite ?? book.isFavorite),
        collectionIds: Array.isArray(book.collectionIds) ? book.collectionIds : [],
        dateAdded: book.dateAdded || null,
        lastReadDate: book.lastReadDate || null,
        finishedAt: Number.isFinite(Number(book.finishedAt ?? book.metadata?.finishedAt)) ? Number(book.finishedAt ?? book.metadata?.finishedAt) : null,
        currentCfi: book.currentCfi || null,
        progressPercent: Number(book.progressPercent ?? book.progress) || 0,
        currentChapter: book.currentChapter || '',
        series: typeof book.metadata?.series === 'string' ? book.metadata.series : '',
        seriesIndex: Number.isFinite(Number(book.metadata?.seriesIndex)) ? Number(book.metadata.seriesIndex) : null,
        publisher: typeof book.metadata?.publisher === 'string' ? book.metadata.publisher : '',
        metadata: {
          ...(typeof book.metadata?.series === 'string' ? { series: book.metadata.series } : {}),
          ...(Number.isFinite(Number(book.metadata?.seriesIndex)) ? { seriesIndex: Number(book.metadata.seriesIndex) } : {}),
          ...(typeof book.metadata?.publisher === 'string' ? { publisher: book.metadata.publisher } : {}),
          ...(typeof book.metadata?.language === 'string' ? { language: book.metadata.language } : {}),
          ...(typeof book.metadata?.isbn === 'string' ? { isbn: book.metadata.isbn } : {}),
          ...(Array.isArray(book.metadata?.tags) ? { tags: book.metadata.tags.filter((tag: unknown) => typeof tag === 'string').slice(0, 100) } : {}),
          ...(book.metadata?.isMetadataEdited === true ? { isMetadataEdited: true } : {}),
          ...(isRecord(book.metadata?.metadataOverrides) ? { metadataOverrides: book.metadata.metadataOverrides } : {}),
          ...(Number.isFinite(Number(book.finishedAt ?? book.metadata?.finishedAt)) ? { finishedAt: Number(book.finishedAt ?? book.metadata?.finishedAt) } : {}),
        },
        availability: 'needs-file',
      }));
      const safeCollections = collections.map((collection: any) => ({
        ...collection,
        bookIds: collection.bookIds || safeBooks.filter((book: any) => book.collectionIds?.includes(collection.id)).map((book: any) => book.id),
      }));
      const backup: LiruneBackup & Record<string, unknown> = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        createdAt: new Date().toISOString(),
        exportedAt: new Date().toISOString(),
        books: safeBooks,
        collections: safeCollections,
        settings,
        preferences: settings,
        readingDays: Array.isArray(readingDays) ? readingDays : [],
        annotations: uniqueAnnotations.map((item: any) => ({
          id: item.id,
          bookId: item.bookId,
          type: item.type,
          text: item.text || '',
          note: item.note || item.noteText || '',
          chapter: item.chapter || '',
          cfi: item.cfi || item.cfiRange || null,
          page: item.page ?? null,
          dateAdded: item.dateAdded || item.dateCreated || null,
          color: item.color || null,
        })),
        contents: ['books', 'annotations', 'collections', 'preferences'],
      };
      return JSON.stringify(backup, null, 2);
    } catch (err) {
      logger.error(TAG, 'exportLibrary failed', err);
      throw err;
    }
  },

  /**
   * Parse a backup JSON string and restore data into the repository.
   * Returns a summary of what was restored.
   */
  async importLibrary(json: string, customRepo?: any): Promise<{ books: number; collections: number; annotations: number }> {
    return await this._importLibraryTracked(json, customRepo);
  },

  async _importLibraryTracked(
    json: string,
    customRepo?: any,
    tracker?: ImportedRecordTracker
  ): Promise<{ books: number; collections: number; annotations: number }> {
    let backup: LiruneBackup;
    try {
      backup = JSON.parse(json);
    } catch {
      throw new Error('Invalid backup file: could not parse JSON');
    }
    if (backup.format && backup.format !== BACKUP_FORMAT) {
      throw new Error('Unsupported backup format.');
    }
    if (!Number.isInteger(backup.version) || backup.version < 1 || backup.version > BACKUP_VERSION) {
      throw new Error(`Unsupported backup version: ${backup.version}`);
    }

    let repo = customRepo;
    if (!repo) {
      const { getBookRepository } = await import('../../repositories/index.ts');
      repo = getBookRepository();
    }

    let restoredBooks = 0;
    let restoredCollections = 0;
    let restoredAnnotations = 0;

    // Restore settings preferences
    const importedSettings = backup.settings || (backup as any).preferences;
    if (importedSettings) {
      for (const [key, value] of Object.entries(importedSettings)) {
        if (BACKUP_PREFERENCE_KEYS.has(key) && value !== null && value !== undefined) {
          if (tracker && !tracker.previousPreferences.has(key)) {
            const prev = repo.getPreference ? await repo.getPreference(key, MISSING_PREF_SENTINEL) : MISSING_PREF_SENTINEL;
            tracker.previousPreferences.set(key, {
              existed: prev !== MISSING_PREF_SENTINEL && prev !== undefined,
              value: prev === MISSING_PREF_SENTINEL ? null : prev,
            });
          }
          await repo.setPreference?.(key, value);
        }
      }
    }

    // Restore metadata without carrying machine-specific file and cover paths
    // to another device. Re-import a source file to make each restored record
    // available for reading.
    const existingBooks = new Set((await repo.getBooks?.() ?? []).map((book: any) => book.id));
    const restoredBookIds = new Set<string>();
    if (Array.isArray(backup.books) && repo.addBook) {
      for (const value of backup.books) {
        if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string' ||
            typeof value.author !== 'string' || typeof value.format !== 'string' ||
            !Object.prototype.hasOwnProperty.call(SUPPORTED_FORMATS, value.format) || existingBooks.has(value.id)) continue;
        const restoredAt = Date.now();
        const book: Book = {
          id: value.id,
          title: value.title,
          author: value.author,
          format: value.format as BookFormat,
          uri: '',
          originalName: typeof value.originalName === 'string' ? value.originalName : undefined,
          fileSize: Number.isFinite(value.fileSize) ? Math.max(0, value.fileSize) : 0,
          coverColor: typeof value.coverColor === 'string' && /^#[\da-f]{6}$/i.test(value.coverColor) ? value.coverColor : '#2C2D35',
          progress: Number.isFinite(value.progress) ? Math.max(0, Math.min(100, value.progress)) :
            (Number.isFinite(value.progressPercent) ? Math.max(0, Math.min(100, value.progressPercent)) : 0),
          currentCfi: typeof value.currentCfi === 'string' ? value.currentCfi : undefined,
          currentChapter: typeof value.currentChapter === 'string' ? value.currentChapter : undefined,
          chapterCount: Number.isFinite(value.chapterCount) ? Math.max(0, value.chapterCount) : undefined,
          isFavorite: Boolean(value.isFavorite ?? value.favorite),
          collectionIds: [],
          dateAdded: Number.isFinite(value.dateAdded) ? value.dateAdded : restoredAt,
          lastReadDate: Number.isFinite(value.lastReadDate) ? value.lastReadDate : undefined,
          finishedAt: Number.isFinite(Number(value.finishedAt ?? (isRecord(value.metadata) ? value.metadata.finishedAt : undefined)))
            ? Number(value.finishedAt ?? (isRecord(value.metadata) ? value.metadata.finishedAt : undefined))
            : undefined,
          availability: 'missing',
          metadata: isRecord(value.metadata) ? value.metadata : undefined,
        };
        try {
          await repo.addBook(book);
          restoredBookIds.add(book.id);
          existingBooks.add(book.id);
          tracker?.bookIds.push(book.id);
          restoredBooks++;
        } catch (err) {
          logger.warn(TAG, `Skipped restoring book record ${value.id}`, err);
        }
      }
    }

    const existingCollections = new Set((await repo.getCollections?.() ?? []).map((collection: any) => collection.id));
    const restoredCollectionRecords: any[] = [];
    if (Array.isArray(backup.collections) && repo.addCollection) {
      for (const value of backup.collections) {
        if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || existingCollections.has(value.id)) continue;
        const collection: Collection = {
          id: value.id,
          name: value.name,
          description: typeof value.description === 'string' ? value.description : undefined,
          color: typeof value.color === 'string' && /^#[\da-f]{6}$/i.test(value.color) ? value.color : '#7B88A8',
          bookIds: [],
          dateCreated: Number.isFinite(value.dateCreated) ? value.dateCreated : Date.now(),
          dateModified: Number.isFinite(value.dateModified) ? value.dateModified : Date.now(),
        };
        try {
          await repo.addCollection(collection);
          existingCollections.add(collection.id);
          tracker?.collectionIds.push(collection.id);
          restoredCollectionRecords.push(value);
          restoredCollections++;
        } catch (err) {
          logger.warn(TAG, `Skipped restoring collection record ${value.id}`, err);
        }
      }
    }
    if (repo.addBookToCollection) {
      for (const collection of restoredCollectionRecords) {
        const memberIds = Array.isArray(collection.bookIds) ? collection.bookIds :
          (Array.isArray(backup.books) ? backup.books.filter((book: any) => Array.isArray(book?.collectionIds) && book.collectionIds.includes(collection.id)).map((book: any) => book.id) : []);
        for (const bookId of memberIds) {
          if (typeof bookId !== 'string' || (!existingBooks.has(bookId) && !restoredBookIds.has(bookId))) continue;
          try { await repo.addBookToCollection(bookId, collection.id); } catch { /* stale or duplicate membership */ }
        }
      }
    }

    // Restore reading days if present
    if (Array.isArray(backup.readingDays) && repo.setReadingDaysBulk) {
      const validDays = backup.readingDays.filter(
        (d: any) => isRecord(d) && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)
      );
      if (validDays.length > 0) {
        try {
          await repo.setReadingDaysBulk(validDays);
        } catch (err) {
          logger.warn(TAG, 'Failed restoring reading_days rows', err);
        }
      }
    }

    // Restore annotations
    if (Array.isArray(backup.annotations)) {
      for (const ann of backup.annotations) {
        if (!isRecord(ann) || typeof ann.id !== 'string' || typeof ann.bookId !== 'string') continue;
        try {
          if (ann.type === 'bookmark' && repo.addBookmark) {
            await repo.addBookmark({ id: ann.id, bookId: ann.bookId, cfi: ann.cfi || '', chapter: ann.chapter || 'Reading', previewText: ann.text, dateCreated: ann.dateCreated || Date.now() });
            tracker?.annotations.push({ id: ann.id, kind: 'bookmark' });
          } else if (ann.type === 'highlight' && repo.addHighlight) {
            await repo.addHighlight({ id: ann.id, bookId: ann.bookId, cfiRange: ann.cfi || ann.cfiRange || '', text: ann.text || '', color: ann.color || '#FFEB3B', note: ann.noteText || ann.note, dateCreated: ann.dateCreated || Date.now() });
            tracker?.annotations.push({ id: ann.id, kind: 'highlight' });
          } else if (ann.type === 'note' && repo.addNote) {
            await repo.addNote({ id: ann.id, bookId: ann.bookId, cfi: ann.cfi || '', text: ann.noteText || ann.text || '', chapter: ann.chapter, dateCreated: ann.dateCreated || Date.now(), dateModified: ann.dateModified || ann.dateCreated || Date.now() });
            tracker?.annotations.push({ id: ann.id, kind: 'note' });
          } else if (repo.saveAnnotation) {
            await repo.saveAnnotation(ann);
          } else {
            continue;
          }
          restoredAnnotations++;
        } catch { /* skip duplicates or invalid annotation records */ }
      }
    }

    logger.info(TAG, `Restored ${restoredBooks} books, ${restoredCollections} collections, ${restoredAnnotations} annotations`);
    return { books: restoredBooks, collections: restoredCollections, annotations: restoredAnnotations };
  },

  /**
   * Builds a self-contained portable ZIP bundle matching Desktop's LIRUNE_OFFLINE_BACKUP_BUNDLE v1 schema.
   */
  async exportOfflineBundleZip(options: {
    repo?: any;
    readBookBytes?: (book: any) => Promise<Uint8Array | null>;
    listCustomFonts?: () => Promise<{ id: string; name: string; fontUri: string }[]>;
    readFontBase64?: (fontUri: string) => Promise<string | null>;
  } = {}): Promise<{ zipBase64: string; bundle: OfflineBundleManifest }> {
    const metadataJson = await this.exportLibrary(options.repo);
    const metadata = JSON.parse(metadataJson) as LiruneBackup & Record<string, unknown>;
    const rawBooks = options.repo
      ? (await options.repo.getBooks?.()) ?? []
      : (await (await import('../../repositories/index.ts')).getBookRepository().getBooks());
    const bookById = new Map<string, any>(rawBooks.map((item: any) => [item.id, item]));
    const zip = new JSZip();
    const bundle: OfflineBundleManifest = {
      format: OFFLINE_BUNDLE_FORMAT,
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      metadata,
      bookFiles: [],
      fontFiles: [],
    };
    let totalBytes = 0;
    const reader = options.readBookBytes;
    const booksList = Array.isArray(metadata.books) ? (metadata.books as Record<string, any>[]) : [];

    for (let index = 0; index < booksList.length; index++) {
      const metaBook = booksList[index];
      const sourceBook = bookById.get(metaBook.id);
      const bytes = reader && sourceBook ? await reader(sourceBook).catch(() => null) : null;
      const extMatch = String(metaBook.originalName || sourceBook?.uri || '').match(/\.([a-z0-9]{1,12})$/i);
      const ext = (extMatch?.[1] || metaBook.format || 'epub').toLowerCase();
      if (!bytes || !bytes.byteLength || !Object.prototype.hasOwnProperty.call(SUPPORTED_FORMATS, metaBook.format)) {
        metaBook.availability = 'needs-file';
        continue;
      }
      totalBytes += bytes.byteLength;
      if (totalBytes > OFFLINE_BUNDLE_MAX_BYTES) {
        throw new Error('Available book files exceed the 512 MB portable backup limit.');
      }
      const fingerprint = sha256Hex(bytes);
      const originalName = (metaBook.originalName || `${metaBook.id}.${ext}`).replace(/[\\/]/g, '_');
      const entry = `books/${String(index).padStart(6, '0')}.${ext}`;
      zip.file(entry, bytes, { compression: 'STORE' });
      metaBook.originalName = originalName;
      metaBook.fileSize = bytes.byteLength;
      metaBook.fingerprint = fingerprint;
      metaBook.availability = 'available';
      bundle.bookFiles.push({ bookId: metaBook.id, entry, originalName, size: bytes.byteLength, fingerprint });
    }

    const fonts = options.listCustomFonts ? await options.listCustomFonts() : [];
    for (const font of fonts.slice(0, 12)) {
      const base64 = options.readFontBase64 ? await options.readFontBase64(font.fontUri).catch(() => null) : null;
      if (!base64) continue;
      const isOtf = font.fontUri.toLowerCase().endsWith('.otf');
      const ext = isOtf ? 'otf' : 'ttf';
      const size = Math.max(0, Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0));
      if (!size || size > MAX_FONT_BYTES) continue;
      totalBytes += size;
      if (totalBytes > OFFLINE_BUNDLE_MAX_BYTES) {
        throw new Error('Books and custom fonts exceed the 512 MB portable backup limit.');
      }
      const entry = `fonts/${String(bundle.fontFiles.length).padStart(2, '0')}.${ext}`;
      zip.file(entry, base64, { base64: true, compression: 'STORE' });
      const familyHash = sha256Hex(new TextEncoder().encode(font.id)).slice(0, 32);
      bundle.fontFiles.push({
        id: font.id,
        name: String(font.name || 'Imported font').slice(0, 60),
        family: `LiruneFont_${familyHash}`,
        format: isOtf ? 'opentype' : 'truetype',
        entry,
        size,
      });
    }

    zip.file('manifest.json', JSON.stringify(bundle, null, 2));
    const zipBase64 = await zip.generateAsync({ type: 'base64', compression: 'STORE' });
    return { zipBase64, bundle };
  },

  async inspectOfflineBundleZip(zipBytes: Uint8Array): Promise<{ zip: JSZip; bundle: OfflineBundleManifest }> {
    if (!zipBytes?.byteLength || zipBytes.byteLength > OFFLINE_BUNDLE_MAX_BYTES) {
      throw new Error('Portable backup exceeds the 512 MB limit.');
    }
    const zip = await JSZip.loadAsync(zipBytes);
    validateZipStructure(zip, { maxEntries: 10002 });
    const entries = Object.entries(zip.files).filter(([, entry]) => !entry.dir);
    for (const [name] of entries) {
      const normalized = name.replace(/\\/g, '/');
      if (normalized !== 'manifest.json' && !/^books\/\d{6}\.[a-z0-9]{1,12}$/i.test(normalized) && !/^fonts\/\d{2}\.(?:ttf|otf|woff2)$/i.test(normalized)) {
        throw new Error('Portable backup contains an unexpected file path.');
      }
    }

    const manifestFile = zip.file('manifest.json');
    if (!manifestFile) throw new Error('Portable backup manifest is missing.');
    const manifestJson = await readZipEntryBounded(manifestFile, {
      type: 'text',
      maxEntryBytes: 16 * 1024 * 1024,
      maxAggregateBytes: OFFLINE_BUNDLE_MAX_BYTES + 16 * 1024 * 1024,
    });
    const bundle = JSON.parse(manifestJson) as OfflineBundleManifest;
    if (!bundle || bundle.format !== OFFLINE_BUNDLE_FORMAT || bundle.version !== BACKUP_VERSION || !isRecord(bundle.metadata) || !Array.isArray(bundle.bookFiles) || !Array.isArray(bundle.fontFiles)) {
      throw new Error('This ZIP is not a supported Lirune full backup.');
    }
    if (bundle.bookFiles.length > 10000 || bundle.fontFiles.length > 12) {
      throw new Error('Portable backup contains too many files.');
    }

    const { entrySizes: rawSizes } = await validateZipEntriesBounded(zip, {
      maxEntries: 10002,
      maxEntryBytes: OFFLINE_BUNDLE_MAX_BYTES,
      maxAggregateBytes: OFFLINE_BUNDLE_MAX_BYTES + 16 * 1024 * 1024,
      skipEntry: (entry: { name: string }) => entry.name.replace(/\\/g, '/') === 'manifest.json',
    });
    const normalizedSizes = new Map<string, number>();
    for (const [name, byteLen] of rawSizes.entries()) {
      normalizedSizes.set(name.replace(/\\/g, '/'), byteLen);
    }

    const referenced = new Set(['manifest.json']);
    const metadataBooks = new Map((Array.isArray(bundle.metadata.books) ? bundle.metadata.books : []).map((book: any) => [book?.id, book]));
    for (const item of bundle.bookFiles) {
      const book = metadataBooks.get(item?.bookId);
      const expected = /^books\/(\d{6})\.([a-z0-9]{1,12})$/i.exec(item?.entry || '');
      const zipFile = item?.entry ? zip.file(item.entry) : null;
      const size = item?.entry ? normalizedSizes.get(item.entry) : undefined;
      if (!book || !expected || !zipFile || size === undefined || !Number.isFinite(item.size) || item.size !== size || referenced.has(item.entry)) {
        throw new Error(`Portable backup file failed metadata validation: ${item?.originalName || item?.entry}`);
      }
      referenced.add(item.entry);
    }
    for (const item of bundle.fontFiles) {
      const expected = /^fonts\/\d{2}\.(ttf|otf|woff2)$/i.exec(item?.entry || '');
      const zipFile = item?.entry ? zip.file(item.entry) : null;
      const size = item?.entry ? normalizedSizes.get(item.entry) : undefined;
      if (!item || !expected || !zipFile || size === undefined || size > MAX_FONT_BYTES || item.size !== size || referenced.has(item.entry)) {
        throw new Error('Portable backup custom font failed validation.');
      }
      referenced.add(item.entry);
    }
    if (entries.some(([name]) => !referenced.has(name.replace(/\\/g, '/')))) {
      throw new Error('Portable backup contains unreferenced ZIP files.');
    }
    return { zip, bundle };
  },

  async importOfflineBundleZip(
    zipBytes: Uint8Array,
    options: {
      repo?: any;
      createBookStreamWriter?: (bookId: string, extension: string) => Promise<BookStreamWriter>;
      saveBookBytes?: (bookId: string, extension: string, bytes: Uint8Array) => Promise<{ destPath: string; fileSize: number }>;
      saveBookBase64?: (bookId: string, extension: string, base64: string, bytes: Uint8Array) => Promise<{ destPath: string; fileSize: number }>;
      deleteBookFile?: (destPath: string) => Promise<void>;
      saveCustomFont?: (id: string, name: string, extension: string, base64: string) => Promise<void>;
      deleteCustomFont?: (id: string) => Promise<void>;
    } = {}
  ): Promise<{ books: number; collections: number; annotations: number; filesRestored: number; fontsRestored: number }> {
    const { zip, bundle } = await this.inspectOfflineBundleZip(zipBytes);
    let repo = options.repo;
    if (!repo) {
      const { getBookRepository } = await import('../../repositories/index.ts');
      repo = getBookRepository();
    }
    const existingBooks = new Map<string, any>(((await repo.getBooks?.()) ?? []).map((item: any) => [item.id, item]));
    const createdPaths: string[] = [];
    const createdFontIds: string[] = [];
    const restoredPaths = new Map<string, { destPath: string; fileSize: number }>();
    const tracker: ImportedRecordTracker = {
      bookIds: [],
      collectionIds: [],
      annotations: [],
      previousPreferences: new Map(),
    };

    try {
      for (const item of bundle.bookFiles) {
        if (existingBooks.has(item.bookId)) continue;
        const zipEntry = zip.file(item.entry);
        if (!zipEntry) continue;
        const ext = item.entry.split('.').pop()?.toLowerCase() || 'epub';

        if (options.createBookStreamWriter) {
          const writer = await options.createBookStreamWriter(item.bookId, ext);
          const saved = await streamEntryToBookFile(zipEntry, item.originalName, item.fingerprint, writer);
          createdPaths.push(saved.destPath);
          restoredPaths.set(item.bookId, saved);
          continue;
        }

        let rawBytes: Uint8Array | null = await readZipEntryBounded(zipEntry, {
          type: 'uint8array',
          maxEntryBytes: OFFLINE_BUNDLE_MAX_BYTES,
          maxAggregateBytes: OFFLINE_BUNDLE_MAX_BYTES,
        });
        const actualSha = sha256Hex(rawBytes);
        if (item.fingerprint && actualSha !== String(item.fingerprint).toLowerCase()) {
          throw new Error(`Checksum mismatch while restoring ${item.originalName}.`);
        }
        if (options.saveBookBytes) {
          const saved = await options.saveBookBytes(item.bookId, ext, rawBytes);
          createdPaths.push(saved.destPath);
          restoredPaths.set(item.bookId, saved);
        } else if (options.saveBookBase64) {
          const base64 = encodeUint8Base64(rawBytes);
          const saved = await options.saveBookBase64(item.bookId, ext, base64, rawBytes);
          createdPaths.push(saved.destPath);
          restoredPaths.set(item.bookId, saved);
        }
        rawBytes = null;
      }

      const summary = await this._importLibraryTracked(JSON.stringify(bundle.metadata), repo, tracker);

      let filesRestored = 0;
      for (const [bookId, saved] of restoredPaths.entries()) {
        const storedBook = repo.getBook ? await repo.getBook(bookId) : null;
        if (storedBook && repo.updateBook) {
          await repo.updateBook({
            ...storedBook,
            uri: saved.destPath,
            filePath: saved.destPath,
            fileSize: saved.fileSize,
            availability: 'available',
          });
          filesRestored++;
        }
      }

      let fontsRestored = 0;
      if (options.saveCustomFont) {
        for (const font of bundle.fontFiles) {
          if (font.format === 'woff2') continue; // Android FontService expects .ttf / .otf
          const zipEntry = zip.file(font.entry);
          if (!zipEntry) continue;
          const base64 = await readZipEntryBounded(zipEntry, {
            type: 'base64',
            maxEntryBytes: MAX_FONT_BYTES,
            maxAggregateBytes: OFFLINE_BUNDLE_MAX_BYTES,
          });
          const ext = font.format === 'opentype' ? '.otf' : '.ttf';
          await options.saveCustomFont(font.id, font.name, ext, base64);
          createdFontIds.push(font.id);
          fontsRestored++;
        }
      }

      return { ...summary, filesRestored, fontsRestored };
    } catch (error) {
      await rollbackBundleImport(repo, tracker, createdPaths, createdFontIds, options);
      throw error;
    }
  },
};
