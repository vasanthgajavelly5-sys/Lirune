/**
 * Lirune Reader Mobile — Application File Storage Service
 * Manages persistent files in app-private storage.
 */

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getContentUriAsync, File as ExpoFile } from 'expo-file-system';
import { logger } from '@/utils/logger';
import { nativeStorage } from './NativeStorageBridge';

const TAG = 'FileStorage';

const BOOKS_DIR = `${FileSystem.documentDirectory || ''}books/`;
export const COVERS_DIR = `${FileSystem.documentDirectory || ''}covers/`;

export interface StorageIntegrityReport {
  missingBookIds: string[];
  orphanBookFiles: string[];
  orphanCoverFiles: string[];
}

/** Maximum file size in bytes permitted to be loaded in a single base64 string buffer (15MB). */
export const MAX_BASE64_FILE_BYTES = 15 * 1024 * 1024;

export function toFileUri(pathOrUri: string): string {
  if (!pathOrUri) return '';
  if (pathOrUri.startsWith('/sdcard/')) {
    return `file:///storage/emulated/0/${pathOrUri.slice('/sdcard/'.length)}`;
  }
  if (pathOrUri.startsWith('/')) {
    return `file://${pathOrUri}`;
  }
  if (pathOrUri.startsWith('file:///sdcard/')) {
    return `file:///storage/emulated/0/${pathOrUri.slice('file:///sdcard/'.length)}`;
  }
  return pathOrUri;
}

function base64ToBuffer(base64: string): ArrayBuffer {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  }
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export class FileStorageService {
  private initialized = false;

  async ensureDirectories(): Promise<void> {
    if (this.initialized || Platform.OS === 'web') return;
    try {
      const booksInfo = await FileSystem.getInfoAsync(BOOKS_DIR);
      if (!booksInfo.exists) {
        await FileSystem.makeDirectoryAsync(BOOKS_DIR, { intermediates: true });
      }

      const coversInfo = await FileSystem.getInfoAsync(COVERS_DIR);
      if (!coversInfo.exists) {
        await FileSystem.makeDirectoryAsync(COVERS_DIR, { intermediates: true });
      }

      this.initialized = true;
    } catch (err) {
      logger.error(TAG, 'Error creating storage directories', err);
      throw new Error('App storage is unavailable. Please check device storage and try again.');
    }
  }

  /**
   * Deletes half-written imports left behind by a crash or a killed process.
   *
   * `copyToAppStorage` stages every book as `<path>.part` and renames it only
   * once the size is verified, so a `.part` file is by definition garbage. Called
   * once from the app layout, off the critical path.
   */
  async cleanupPartialImports(): Promise<number> {
    if (Platform.OS === 'web') return 0;
    let removed = 0;
    try {
      const entries = await FileSystem.readDirectoryAsync(BOOKS_DIR);
      for (const entry of entries) {
        if (!entry.endsWith('.part')) continue;
        await FileSystem.deleteAsync(`${BOOKS_DIR}${entry}`, { idempotent: true });
        removed++;
      }
      if (removed > 0) logger.info(TAG, `Removed ${removed} partial import(s) from a previous session`);
    } catch (err) {
      logger.warn(TAG, 'Partial import cleanup skipped', err);
    }
    return removed;
  }

  /**
   * Fails before a copy starts when the device cannot hold the book.
   *
   * A half-written file plus a library row is worse than a clear message: the
   * import used to fail at the very end with a generic storage error.
   */
  async assertFreeSpace(requiredBytes: number): Promise<void> {
    if (Platform.OS === 'web' || requiredBytes <= 0) return;
    try {
      const free = await FileSystem.getFreeDiskStorageAsync();
      // 32MB of headroom for SQLite, the cover cache and the OS itself.
      if (free < requiredBytes + 32 * 1024 * 1024) {
        const freeMb = Math.max(1, Math.round(free / 1024 / 1024));
        const neededMb = Math.round(requiredBytes / 1024 / 1024);
        throw new Error(
          `Not enough free space to import this book (needs about ${neededMb} MB, ${freeMb} MB free).`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Not enough free space')) throw err;
      // A device that cannot report free space is not a reason to refuse an import.
      logger.warn(TAG, 'Free space check unavailable', err);
    }
  }

  /**
   * Copies a picked file from its temporary/content URI into app-managed durable storage.
   */
  async copyToAppStorage(
    sourceUri: string,
    fileId: string,
    originalName: string
  ): Promise<{ destPath: string; fileSize: number }> {
    await this.ensureDirectories();

    if (Platform.OS === 'web') {
      return { destPath: sourceUri, fileSize: 0 };
    }

    const extMatch = originalName.match(/\.([A-Za-z0-9]+)$/);
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '';
    const destPath = `${BOOKS_DIR}${fileId}${ext}`;
    // Written first, renamed last: an import interrupted by a crash, a low-battery
    // shutdown or the OS killing the app left a half-written book at the final
    // path, and the library then had a row pointing at a truncated EPUB.
    const stagingPath = `${destPath}.part`;

    let normalizedSource = sourceUri;
    if (normalizedSource.startsWith('/')) {
      normalizedSource = `file://${normalizedSource}`;
    }
    if (normalizedSource.startsWith('file:///sdcard/')) {
      normalizedSource = normalizedSource.replace('file:///sdcard/', 'file:///storage/emulated/0/');
    }

    // Try high-performance native stream copy first for Android content/file URIs
    const rawStagingPath = stagingPath.startsWith('file://') ? stagingPath.replace('file://', '') : stagingPath;
    const nativeBytes = await nativeStorage.copyContentUriToStorage(normalizedSource, rawStagingPath);
    if (nativeBytes !== null && nativeBytes > 0) {
      logger.info(TAG, `Native stream copied ${nativeBytes} bytes to ${stagingPath}`);
    } else {
      try {
        await FileSystem.copyAsync({
          from: normalizedSource,
          to: stagingPath,
        });
      } catch (copyErr) {
        logger.warn(TAG, `copyAsync failed, trying content stream fallback for: ${sourceUri}`, copyErr);
        try {
          const sourceInfo = await FileSystem.getInfoAsync(sourceUri).catch(() => null);
          if (sourceInfo && sourceInfo.exists && typeof sourceInfo.size === 'number' && sourceInfo.size > MAX_BASE64_FILE_BYTES) {
            throw new Error(`File is too large (${Math.round(sourceInfo.size / (1024 * 1024))}MB) to copy via base64 buffer.`);
          }
          let base64Data: string;
          if (sourceUri.startsWith('content://')) {
            base64Data = await FileSystem.StorageAccessFramework.readAsStringAsync(sourceUri, {
              encoding: FileSystem.EncodingType.Base64,
            });
          } else if (sourceUri.startsWith('file://')) {
            try {
              const contentUri = await getContentUriAsync(sourceUri);
              base64Data = await FileSystem.StorageAccessFramework.readAsStringAsync(contentUri, {
                encoding: FileSystem.EncodingType.Base64,
              });
            } catch (contentErr) {
              logger.warn(TAG, `getContentUriAsync fallback also failed for ${sourceUri}`, contentErr);
              throw new Error('The selected file could not be read via content resolver.');
            }
          } else {
            base64Data = await FileSystem.readAsStringAsync(normalizedSource, {
              encoding: FileSystem.EncodingType.Base64,
            });
          }
          await FileSystem.writeAsStringAsync(stagingPath, base64Data, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } catch (readErr) {
          logger.warn(TAG, `Failed both copyAsync and readAsString fallback for ${sourceUri}`, readErr);
          await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => undefined);
          throw new Error('The selected file could not be copied into app storage.');
        }
      }
    }

    try {
      const staged = await FileSystem.getInfoAsync(stagingPath);
      const stagedSize = staged.exists && !staged.isDirectory ? staged.size ?? 0 : 0;
      if (!staged.exists || staged.isDirectory || stagedSize <= 0) {
        throw new Error('The selected file could not be copied into app storage.');
      }

      // Verified: now it becomes a book. Move is atomic within the same directory.
      await FileSystem.moveAsync({ from: stagingPath, to: destPath });

      logger.info(TAG, `Saved book to app storage: ${destPath} (${stagedSize} bytes)`);
      return { destPath, fileSize: stagedSize };
    } catch (err) {
      await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => undefined);
      if (err instanceof Error && err.message === 'The selected file could not be copied into app storage.') {
        throw err;
      }
      throw new Error('The selected file could not be copied into app storage.');
    }
  }

  /**
   * Saves a base64 cover image into app storage.
   */
  async saveCoverImage(
    fileId: string,
    base64Data: string,
    extension = 'jpg'
  ): Promise<string> {
    await this.ensureDirectories();

    if (Platform.OS === 'web') {
      return `data:image/${extension};base64,${base64Data}`;
    }

    const coverPath = `${COVERS_DIR}${fileId}.${extension}`;
    try {
      // Strip data url prefix if present
      const cleanData = base64Data.replace(/^data:image\/[a-z]+;base64,/, '');
      await FileSystem.writeAsStringAsync(coverPath, cleanData, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return coverPath;
    } catch (err) {
      logger.warn(TAG, `Failed to save cover image for ${fileId}`, err);
      await FileSystem.deleteAsync(coverPath, { idempotent: true }).catch(() => undefined);
      return '';
    }
  }

  async deleteCoverImage(coverUrl?: string, thumbnailUrl?: string): Promise<void> {
    if (Platform.OS === 'web') return;
    for (const candidate of [coverUrl, thumbnailUrl]) {
      if (!candidate) continue;
      const path = candidate.replace(/^file:\/\//, '');
      if (!path.startsWith(COVERS_DIR)) continue;
      try {
        await FileSystem.deleteAsync(path, { idempotent: true });
      } catch (err) {
        logger.warn(TAG, 'Failed to delete replaced cover image', err);
      }
    }
  }

  /**
   * Writes a text file into app-private storage (e.g. a library export).
   * Returns the path written, or throws.
   */
  async writeTextFile(fileName: string, contents: string): Promise<string> {
    return this.writeExportFile(fileName, contents, FileSystem.EncodingType.UTF8);
  }

  async writeBase64ExportFile(fileName: string, base64: string): Promise<string> {
    return this.writeExportFile(fileName, base64, FileSystem.EncodingType.Base64);
  }

  private async writeExportFile(
    fileName: string,
    contents: string,
    encoding: FileSystem.EncodingType
  ): Promise<string> {
    await this.ensureDirectories();
    const exportsDir = `${FileSystem.documentDirectory || ''}exports/`;
    const info = await FileSystem.getInfoAsync(exportsDir);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(exportsDir, { intermediates: true });
    }
    const safeName = fileName.replace(/[^\w.-]/g, '_');
    const destPath = `${exportsDir}${safeName}`;
    await FileSystem.writeAsStringAsync(destPath, contents, { encoding });
    return destPath;
  }

  private getRestoredBookPaths(bookId: string, extension: string): { destPath: string; stagingPath: string } {
    const safeId = bookId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) || `book_${Date.now()}`;
    const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 12) || 'epub';
    const destPath = `${BOOKS_DIR}${safeId}.${safeExt}`;
    return { destPath, stagingPath: `${destPath}.part` };
  }

  private async finalizeRestoredStagingFile(stagingPath: string, destPath: string): Promise<{ destPath: string; fileSize: number }> {
    const staged = await FileSystem.getInfoAsync(stagingPath);
    const fileSize = staged.exists && !staged.isDirectory ? staged.size ?? 0 : 0;
    if (!staged.exists || staged.isDirectory || fileSize <= 0) {
      throw new Error('Could not restore book file into managed storage.');
    }
    await FileSystem.moveAsync({ from: stagingPath, to: destPath });
    return { destPath, fileSize };
  }

  /**
   * Opens a chunked binary staging writer in managed storage so large backup entries stream without full JS heap buffering.
   */
  async createRestoredBookWriter(
    bookId: string,
    extension: string
  ): Promise<{
    writeChunk: (chunk: Uint8Array) => Promise<void>;
    commit: () => Promise<{ destPath: string; fileSize: number }>;
    abort: () => Promise<void>;
  }> {
    await this.ensureDirectories();
    const { destPath, stagingPath } = this.getRestoredBookPaths(bookId, extension);
    const stagingFile = new ExpoFile(stagingPath);
    stagingFile.create({ overwrite: true });
    const handle = stagingFile.open();
    let closed = false;
    const closeHandle = () => {
      if (closed) return;
      closed = true;
      handle.close();
    };
    return {
      writeChunk: async (chunk: Uint8Array) => {
        if (chunk.byteLength > 0) {
          await handle.writeBytes(chunk);
        }
      },
      commit: async () => {
        try {
          closeHandle();
          return await this.finalizeRestoredStagingFile(stagingPath, destPath);
        } catch (error) {
          await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => undefined);
          throw error;
        }
      },
      abort: async () => {
        try {
          closeHandle();
        } catch (err) {
          logger.warn(TAG, 'Failed to close staging handle on abort', err);
        }
        await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => undefined);
      },
    };
  }

  /**
   * Saves raw binary book bytes atomically into managed storage without base64 conversion.
   */
  async saveRestoredBookBytes(
    bookId: string,
    extension: string,
    bytes: Uint8Array
  ): Promise<{ destPath: string; fileSize: number }> {
    const writer = await this.createRestoredBookWriter(bookId, extension);
    try {
      await writer.writeChunk(bytes);
      return await writer.commit();
    } catch (error) {
      await writer.abort();
      throw error;
    }
  }

  /**
   * Saves raw base64 book bytes atomically into managed storage during ZIP backup restore.
   */
  async saveRestoredBookBase64(
    bookId: string,
    extension: string,
    base64Data: string
  ): Promise<{ destPath: string; fileSize: number }> {
    await this.ensureDirectories();
    const { destPath, stagingPath } = this.getRestoredBookPaths(bookId, extension);
    try {
      await FileSystem.writeAsStringAsync(stagingPath, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return await this.finalizeRestoredStagingFile(stagingPath, destPath);
    } catch (error) {
      await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Returns the size of a file in bytes, or 0 when it cannot be determined.
   */
  async getFileSize(filePath: string): Promise<number> {
    if (Platform.OS === 'web') return 0;
    try {
      const uri = toFileUri(filePath);
      const info = await FileSystem.getInfoAsync(uri);
      return info.exists && !info.isDirectory ? info.size ?? 0 : 0;
    } catch (err) {
      logger.warn(TAG, `Unable to stat file: ${filePath}`, err);
      return 0;
    }
  }

  /**
   * Reads a byte range from a file without loading the whole file into memory.
   * `length` is a number of BYTES, not characters.
   *
   * Reads are clipped to the end of the file, so asking for more than remains is
   * safe. Returns an empty string when nothing could be read.
   */
  async readRangeAsString(
    filePath: string,
    start: number,
    length: number
  ): Promise<string> {
    if (Platform.OS === 'web') {
      const full = await this.readAsString(filePath);
      return full.slice(start, start + length);
    }

    if (length <= 0 || start < 0) return '';

    try {
      const uri = toFileUri(filePath);
      return await FileSystem.readAsStringAsync(uri, {
        position: start,
        length: length,
        encoding: FileSystem.EncodingType.UTF8,
      });
    } catch (err) {
      logger.warn(TAG, `readRangeAsString failed for ${filePath}`, err);
      return '';
    }
  }

  /**
   * Reads a stored file as text (e.g., for TXT, HTML, FB2).
   */
  async readAsString(filePath: string): Promise<string> {
    if (Platform.OS === 'web') {
      const res = await fetch(filePath);
      return await res.text();
    }
    const uri = toFileUri(filePath);
    return await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.UTF8,
    });
  }

  /**
   * Reads a stored file as base64 (e.g., for EPUB or CBZ processing).
   * @deprecated Use readAsArrayBuffer for better performance.
   */
  async readAsBase64(filePath: string): Promise<string> {
    const uri = toFileUri(filePath);
    if (Platform.OS === 'web') {
      const res = await fetch(uri);
      const blob = await res.blob();
      if (blob.size > MAX_BASE64_FILE_BYTES) {
        throw new Error(
          `File exceeds maximum base64 buffer limit of 15MB (${Math.round(blob.size / (1024 * 1024))}MB). Use streaming or chunked reading instead.`
        );
      }
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }

    try {
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && !info.isDirectory && typeof info.size === 'number' && info.size > MAX_BASE64_FILE_BYTES) {
        throw new Error(
          `File exceeds maximum base64 buffer limit of 15MB (${Math.round(info.size / (1024 * 1024))}MB). Use streaming or chunked reading instead.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('exceeds maximum base64 buffer limit')) {
        throw err;
      }
    }

    return await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }

  /**
   * Opens a native BookSession handle for random-access streamed reading without JS full load.
   */
  async openBook(pathOrUri: string): Promise<{ handleId: string; size: number; seekable: boolean } | null> {
    if (nativeStorage.isAvailable()) {
      return await nativeStorage.openBookSession(pathOrUri);
    }
    const size = await this.getFileSize(pathOrUri);
    return { handleId: pathOrUri, size, seekable: true };
  }

  /**
   * Reads a byte slice from an open book session handle.
   */
  async readBookSlice(handleId: string, offset: number, length: number): Promise<ArrayBuffer> {
    if (nativeStorage.isAvailable()) {
      const base64 = await nativeStorage.readBookSession(handleId, offset, length);
      return base64 ? base64ToBuffer(base64) : new ArrayBuffer(0);
    }
    // Web / fallback: read slice using range string or array buffer slice
    return new ArrayBuffer(0);
  }

  /**
   * Closes an open native BookSession handle.
   */
  async closeBook(handleId: string): Promise<boolean> {
    if (nativeStorage.isAvailable()) {
      return await nativeStorage.closeBookSession(handleId);
    }
    return true;
  }

  /**
   * Reads a stored file as bytes for ZIP parsing (EPUB, CBZ, CBR).
   * For large publications, preference is given to native BookSession handles.
   */
  async readAsArrayBuffer(filePath: string): Promise<ArrayBuffer> {
    const uri = toFileUri(filePath);
    if (Platform.OS !== 'web') {
      try {
        const bytes = await new ExpoFile(uri).bytes();
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        return copy.buffer;
      } catch (err) {
        logger.warn(TAG, `Native byte read failed for ${uri}, falling back to base64`, err);
      }
    }
    const base64 = await this.readAsBase64(uri);
    return base64ToBuffer(base64);
  }

  /**
   * Deletes a book file and its cover image from app storage.
   */
  async deleteBookFiles(filePath: string, coverUrl?: string): Promise<void> {
    if (Platform.OS === 'web') return;

    // Only remove app-owned copies. `Book.uri` may be a SAF/content URI for a
    // user's original document and must never be passed to deleteAsync.
    if (filePath && filePath.startsWith(BOOKS_DIR)) {
      try {
        const bookInfo = await FileSystem.getInfoAsync(filePath);
        if (bookInfo.exists) {
          await FileSystem.deleteAsync(filePath, { idempotent: true });
        }
      } catch (err) {
        logger.warn(TAG, `Failed to delete book file ${filePath}`, err);
      }
    }

    if (coverUrl && coverUrl.startsWith(COVERS_DIR)) {
      try {
        const coverInfo = await FileSystem.getInfoAsync(coverUrl);
        if (coverInfo.exists) {
          await FileSystem.deleteAsync(coverUrl, { idempotent: true });
        }
      } catch (err) {
        logger.warn(TAG, `Failed to delete cover file ${coverUrl}`, err);
      }
    }
  }

  /**
   * Calculates total storage used by Lirune books and covers.
   */
  async getStorageUsage(): Promise<{ totalBytes: number; bookCount: number }> {
    if (Platform.OS === 'web') return { totalBytes: 0, bookCount: 0 };

    await this.ensureDirectories();
    let totalBytes = 0;
    let bookCount = 0;

    try {
      const [books, covers] = await Promise.all([
        FileSystem.readDirectoryAsync(BOOKS_DIR),
        FileSystem.readDirectoryAsync(COVERS_DIR),
      ]);
      const entries = await Promise.all([
        ...books.map(async (name) => ({
          kind: 'book' as const,
          info: await FileSystem.getInfoAsync(`${BOOKS_DIR}${name}`),
        })),
        ...covers.map(async (name) => ({
          kind: 'cover' as const,
          info: await FileSystem.getInfoAsync(`${COVERS_DIR}${name}`),
        })),
      ]);
      for (const { kind, info } of entries) {
        if (info.exists && !info.isDirectory) {
          totalBytes += info.size ?? 0;
          if (kind === 'book') bookCount++;
        }
      }
    } catch (err) {
      logger.warn(TAG, 'Error calculating storage usage', err);
    }

    return { totalBytes, bookCount };
  }

  async scanStorageIntegrity(): Promise<StorageIntegrityReport> {
    if (Platform.OS === 'web') return { missingBookIds: [], orphanBookFiles: [], orphanCoverFiles: [] };
    await this.ensureDirectories();
    const { getBookRepository } = await import('@/repositories');
    const books = await getBookRepository().getBooks();
    const managedBooks = books.filter((book) => book.filePath?.startsWith(BOOKS_DIR));
    const managedCovers = books.map((book) => book.coverUrl).filter((path): path is string => Boolean(path?.startsWith(COVERS_DIR)));
    const [bookFiles, coverFiles] = await Promise.all([
      FileSystem.readDirectoryAsync(BOOKS_DIR),
      FileSystem.readDirectoryAsync(COVERS_DIR),
    ]);
    const missingBookIds: string[] = [];
    for (const book of managedBooks) {
      const info = await FileSystem.getInfoAsync(book.filePath!);
      if (!info.exists) missingBookIds.push(book.id);
    }
    const knownBooks = new Set(managedBooks.map((book) => book.filePath));
    const knownCovers = new Set(managedCovers);
    return {
      missingBookIds,
      orphanBookFiles: bookFiles.map((name) => `${BOOKS_DIR}${name}`).filter((path) => !path.endsWith('.part') && !knownBooks.has(path)),
      orphanCoverFiles: coverFiles.map((name) => `${COVERS_DIR}${name}`).filter((path) => !knownCovers.has(path)),
    };
  }

  async cleanupStorageOrphans(report: StorageIntegrityReport): Promise<number> {
    if (Platform.OS === 'web') return 0;
    const candidates = [
      ...report.orphanBookFiles.filter((path) => path.startsWith(BOOKS_DIR)),
      ...report.orphanCoverFiles.filter((path) => path.startsWith(COVERS_DIR)),
    ];
    let removed = 0;
    for (const path of candidates) {
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists || info.isDirectory) continue;
      await FileSystem.deleteAsync(path, { idempotent: true });
      removed++;
    }
    return removed;
  }
}

export const fileStorage = new FileStorageService();
