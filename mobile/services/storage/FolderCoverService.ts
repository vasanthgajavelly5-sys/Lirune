import * as FileSystem from 'expo-file-system/legacy';
import { MetadataExtractor } from '../metadata/MetadataExtractor';
import { ThumbnailService } from './ThumbnailService';
import { nativeStorage, type NativeDirEntry } from './NativeStorageBridge';
import { getThumbnailPath } from '../../utils/thumbnailUtils';
import { COVERS_DIR, fileStorage } from './FileStorage';
import type { BookFormat } from '../../models/Book';

const pending = new Map<string, Promise<string | null>>();
const formats = new Set(['epub', 'cbz', 'cbr', 'cbt', 'fb2', 'pdf', 'mobi', 'azw', 'azw3', 'docx', 'odt']);

// Stable cache names include the file revision, so replaced files get fresh covers.
function cacheId(entry: NativeDirEntry): string {
  const input = JSON.stringify([entry.uri, entry.size, entry.mtime]);
  let a = 2166136261, b = 5381;
  for (let i = 0; i < input.length; i++) {
    a = Math.imul(a ^ input.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ input.charCodeAt(i);
  }
  return 'folder-' + (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16);
}

async function extract(entry: NativeDirEntry, id: string, format: BookFormat): Promise<string | null> {
  await fileStorage.ensureDirectories();
  // Metadata extraction uses an app-private copy for content URIs.
  const staged = FileSystem.cacheDirectory + id + '.' + format;
  try {
    for (const ext of ['jpg', 'jpeg', 'png', 'webp', 'gif']) {
      const thumb = getThumbnailPath(COVERS_DIR + id + '.' + ext);
      const info = await FileSystem.getInfoAsync(thumb);
      if (info.exists) return 'file://' + thumb.replace(/^file:\/\//, '');
    }
    if (!FileSystem.cacheDirectory) return null;
    const copied = await nativeStorage.copyContentUriToStorage(entry.uri, staged.replace(/^file:\/\//, ''));
    if (copied === null) await FileSystem.copyAsync({ from: entry.uri, to: staged });
    const metadata = await MetadataExtractor.extract(staged, format, entry.name, id);
    if (!metadata.coverUrl) return null;
    const thumb = (await ThumbnailService.generateThumbnail(metadata.coverUrl)) || metadata.coverUrl;
    if (thumb !== metadata.coverUrl) await fileStorage.deleteCoverImage(metadata.coverUrl);
    return thumb.startsWith('file://') ? thumb : 'file://' + thumb;
  } catch {
    return null;
  } finally {
    if (FileSystem.cacheDirectory) await FileSystem.deleteAsync(staged, { idempotent: true }).catch(() => undefined);
  }
}

export function getFolderCover(entry: NativeDirEntry): Promise<string | null> {
  const format = entry.format?.toLowerCase() || entry.name.split('.').pop()?.toLowerCase() || '';
  // Large publications are left to the reader to avoid loading entire archives for a thumbnail.
  if (entry.isDirectory || !formats.has(format) || entry.size > 64 * 1024 * 1024) return Promise.resolve(null);
  const id = cacheId(entry);
  const existing = pending.get(id);
  if (existing) return existing;
  const task = extract(entry, id, format as BookFormat).finally(() => pending.delete(id));
  pending.set(id, task);
  return task;
}
