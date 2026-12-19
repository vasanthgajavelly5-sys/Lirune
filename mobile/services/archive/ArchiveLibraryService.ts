/**
 * Lirune Reader Mobile — Virtual Archive Library Service
 * Stores generic archives (.zip) without full-file Base64 buffering or upfront extraction,
 * exposes paginated directory listings, and selectively extracts opened entries to temp cache.
 */

import * as FileSystem from 'expo-file-system/legacy';
import {
  ArchiveContainer,
  Book,
  BookFormat,
  buildVirtualArchiveBookId,
  getFormatFromExtension,
  isArchiveContainerFilename,
} from '@/models/Book';
import { getBookRepository } from '@/repositories';
import { nativeStorage, ArchiveEntry } from '@/services/storage/NativeStorageBridge';
import { ImportService } from '@/services/import/ImportService';
import { logger } from '@/utils/logger';

const TAG = 'ArchiveLibraryService';

function toEncodedFileUri(tempPath: string): string {
  if (tempPath.startsWith('file://')) return tempPath;
  const normalized = tempPath.replace(/\\/g, '/');
  const prefixed = normalized.startsWith('/') ? normalized : `/${normalized}`;
  return `file://${encodeURI(prefixed).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
}

function getArchivesDir(): string {
  const base = FileSystem.documentDirectory || FileSystem.cacheDirectory || '';
  return `${base.replace(/\/$/, '')}/archives`;
}

function stableFpFromMeta(name: string, sizeBytes: number): string {
  let h1 = 0x811c9dc5;
  let h2 = Math.floor(sizeBytes) >>> 0;
  const str = `${name.toLowerCase()}::${sizeBytes}`;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

async function countSupportedZipBooks(handleId: string): Promise<{ bookCount: number; entryCount: number }> {
  const queue: string[] = [''];
  let bookCount = 0;
  let entryCount = 0;
  while (queue.length > 0 && entryCount < 25000) {
    const dir = queue.shift() || '';
    let offset = 0;
    while (true) {
      const batch = await nativeStorage.listArchive(handleId, dir, offset, 250);
      if (!batch || batch.length === 0) break;
      for (const item of batch) {
        entryCount++;
        if (item.isDirectory) {
          queue.push(item.path);
        } else if (item.kind === 'book') {
          bookCount++;
        } else if (
          item.kind === 'blocked' &&
          /^(androidmanifest\.xml|classes\.dex|bundleconfig\.pb)$/i.test(item.name)
        ) {
          throw new Error('Application package archives (.apk, .aab, .jar) cannot be added to the library.');
        }
      }
      if (batch.length < 250) break;
      offset += batch.length;
    }
  }
  return { bookCount, entryCount };
}

export class ArchiveLibraryService {
  static isArchiveFilename(name: string): boolean {
    return isArchiveContainerFilename(name);
  }

  static async importArchiveFile(
    sourceUri: string,
    fileName: string,
    fileSizeHint?: number
  ): Promise<ArchiveContainer> {
    const cleanName = (fileName || 'archive.zip').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
    const ext = cleanName.split('.').pop()?.toLowerCase() || '';
    if (ext === 'rar' || ext === '7z') {
      throw new Error(
        `Archive format .${ext} requires desktop decompression and is not supported for virtual Android archive folders. Re-pack as .zip to browse inside Lirune Reader.`
      );
    }
    if (ext !== 'zip') {
      throw new Error(`Unsupported archive extension ".${ext}".`);
    }

    const dir = getArchivesDir();
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    const info = await FileSystem.getInfoAsync(sourceUri);
    const sizeBytes = fileSizeHint || ('size' in info && typeof info.size === 'number' ? info.size : 0);
    if (sizeBytes <= 0) {
      // Allow copy first in case SAF size metadata was missing
    }

    const fp = stableFpFromMeta(cleanName, sizeBytes || Date.now());
    const archiveId = `archive_${fp}`;
    const destUri = `${dir}/${archiveId}.zip`;

    const repo = getBookRepository();
    const existing = await repo.getArchive?.(archiveId);
    if (existing) {
      const existingCheck = await FileSystem.getInfoAsync(existing.managedUri);
      if (existingCheck.exists) return existing;
    }

    await FileSystem.copyAsync({ from: sourceUri, to: destUri });
    const copiedInfo = await FileSystem.getInfoAsync(destUri);
    const actualSize = 'size' in copiedInfo && typeof copiedInfo.size === 'number' ? copiedInfo.size : sizeBytes;

    let handleId: string | null = null;
    try {
      const opened = await nativeStorage.openArchive(destUri);
      handleId = opened.handleId;
      if (opened.needsPassword) {
        throw new Error('Encrypted or password-protected ZIP archives are not supported as virtual folders.');
      }
      const counts = await countSupportedZipBooks(handleId);
      const container: ArchiveContainer = {
        id: archiveId,
        name: cleanName.replace(/\.zip$/i, ''),
        originalName: cleanName,
        format: 'zip',
        managedUri: destUri,
        sourceUri,
        sizeBytes: actualSize,
        fingerprint: fp,
        entryCount: counts.entryCount || opened.entryCount,
        supportedBookCount: counts.bookCount,
        availability: 'available',
        dateAdded: Date.now(),
        lastOpenedDate: Date.now(),
      };
      await repo.saveArchive?.(container);
      return container;
    } catch (err) {
      try {
        await FileSystem.deleteAsync(destUri, { idempotent: true });
      } catch {}
      throw err;
    } finally {
      if (handleId) {
        await nativeStorage.closeArchive(handleId).catch(() => false);
      }
    }
  }

  static async listDirectoryPage(
    archive: ArchiveContainer,
    folderPath: string = '',
    offset: number = 0,
    limit: number = 100
  ): Promise<{ entries: ArchiveEntry[]; hasMore: boolean }> {
    const fileInfo = await FileSystem.getInfoAsync(archive.managedUri);
    if (!fileInfo.exists) {
      const repo = getBookRepository();
      await repo.saveArchive?.({ ...archive, availability: 'missing' });
      throw new Error('Archive file is missing from managed storage.');
    }
    const opened = await nativeStorage.openArchive(archive.managedUri);
    try {
      if (opened.needsPassword) {
        throw new Error('Encrypted archives require a password and cannot be opened.');
      }
      const list = await nativeStorage.listArchive(opened.handleId, folderPath, offset, limit + 1);
      const hasMore = list.length > limit;
      return {
        entries: hasMore ? list.slice(0, limit) : list,
        hasMore,
      };
    } finally {
      await nativeStorage.closeArchive(opened.handleId).catch(() => false);
    }
  }

  static async openEntryToTempReader(archive: ArchiveContainer, entry: ArchiveEntry): Promise<Book> {
    if (entry.encrypted) {
      throw new Error('Encrypted archive entry cannot be opened without decryption support.');
    }
    if (entry.isNestedArchive) {
      throw new Error('Nested archives cannot be opened recursively beyond this container level.');
    }
    const opened = await nativeStorage.openArchive(archive.managedUri);
    try {
      const temp = await nativeStorage.extractEntryToTemp({
        handleId: opened.handleId,
        entryPath: entry.path,
      });
      if (!temp?.tempPath) {
        throw new Error('Archive temporary extraction unavailable.');
      }
      const repo = getBookRepository();
      const virtualId = buildVirtualArchiveBookId(archive.id, entry.path);
      const fmtInfo = getFormatFromExtension(entry.name);
      const fmt = (temp.format && temp.format !== 'unknown' ? temp.format : fmtInfo.id) as BookFormat;
      const title = entry.name.replace(/\.[^.]+$/, '') || entry.name;

      await repo.upsertArchiveEntryMeta?.(virtualId, archive.id, entry.path, title, fmt);
      const savedProgress = await repo.getReadingProgress(virtualId);
      await repo.saveArchive?.({ ...archive, lastOpenedDate: Date.now() });

      const fileUri = toEncodedFileUri(temp.tempPath);
      return {
        id: virtualId,
        title,
        author: archive.name || 'Archive Folder',
        format: fmt,
        uri: fileUri,
        filePath: fileUri,
        originalName: entry.name,
        fileSize: temp.size || entry.size || 0,
        coverColor: '#3A3050',
        progress: savedProgress?.progressPercent ?? 0,
        currentCfi: savedProgress?.cfi || undefined,
        currentChapter: savedProgress?.chapter || undefined,
        isFavorite: false,
        collectionIds: [],
        dateAdded: Date.now(),
        lastReadDate: savedProgress?.lastRead,
        availability: 'available',
        isDirectOpen: false,
        isArchiveEntry: true,
        archiveId: archive.id,
        entryPath: entry.path,
        tempCachePath: temp.tempPath,
      };
    } catch (err) {
      logger.error(TAG, `Failed extracting entry ${entry.path}`, err);
      throw err;
    } finally {
      await nativeStorage.closeArchive(opened.handleId).catch(() => false);
    }
  }

  /**
   * Opens an entry from an already-open Folders archive session into the reader
   * without adding a duplicate row to the permanent Library table.
   * Reuses any matching imported archive record for progress persistence; otherwise
   * opens as a transient direct-open virtual book with automatic temp-cache cleanup.
   */
  static async openArchiveSessionEntryToTempReader(params: {
    handleId: string;
    archiveUri: string;
    archiveName: string;
    entryPath: string;
    entryName: string;
    entrySize?: number;
    entryFormat?: string;
  }): Promise<Book> {
    const repo = getBookRepository();
    const archives = (await repo.getArchives?.()) || [];
    const matchedArchive = archives.find(
      (a) => a.managedUri === params.archiveUri || a.sourceUri === params.archiveUri
    );
    const fmtInfo = getFormatFromExtension(params.entryName);
    const resolvedFormat = (
      params.entryFormat && params.entryFormat !== 'unknown' ? params.entryFormat : fmtInfo.id
    ) as BookFormat;

    if (matchedArchive) {
      return this.openEntryToTempReader(matchedArchive, {
        path: params.entryPath,
        name: params.entryName,
        isDirectory: false,
        size: params.entrySize || 0,
        compressedSize: 0,
        mtime: 0,
        sniffFormat: resolvedFormat,
        kind: 'book',
        encrypted: false,
      });
    }

    const temp = await nativeStorage.extractEntryToTemp({
      handleId: params.handleId,
      entryPath: params.entryPath,
    });
    if (!temp?.tempPath) {
      throw new Error('Archive temporary extraction unavailable.');
    }
    const fmt = (temp.format && temp.format !== 'unknown' ? temp.format : resolvedFormat) as BookFormat;
    const title = params.entryName.replace(/\.[^.]+$/, '') || params.entryName;
    const fileUri = toEncodedFileUri(temp.tempPath);
    const virtualId = `archsession::${params.handleId}::${params.entryPath}`;

    return {
      id: virtualId,
      title,
      author: params.archiveName || 'Archive Folder',
      format: fmt,
      uri: fileUri,
      filePath: fileUri,
      originalName: params.entryName,
      fileSize: temp.size || params.entrySize || 0,
      coverColor: '#3A3050',
      progress: 0,
      isFavorite: false,
      collectionIds: [],
      dateAdded: Date.now(),
      availability: 'available',
      isDirectOpen: true,
      isArchiveEntry: true,
      entryPath: params.entryPath,
      tempCachePath: temp.tempPath,
    };
  }

  static async importEntryPermanently(archive: ArchiveContainer, entry: ArchiveEntry): Promise<Book> {
    const tempBook = await this.openEntryToTempReader(archive, entry);
    try {
      const res = await ImportService.importFile(tempBook.uri, entry.name, tempBook.fileSize);
      if (!res.success || !res.book) {
        throw new Error(res.error?.userMessage || 'Could not import book into library.');
      }
      return res.book;
    } finally {
      if (tempBook.tempCachePath) {
        await nativeStorage.cleanupArchiveTemp(tempBook.tempCachePath).catch(() => false);
      }
    }
  }
}
