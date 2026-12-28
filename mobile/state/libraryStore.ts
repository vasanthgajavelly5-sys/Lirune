/**
 * Lirune Reader Mobile — Library State Store (Zustand)
 */

import { create } from 'zustand';
import {
  ArchiveContainer,
  Book,
  Collection,
  ViewMode,
  SortCriterion,
  SortDirection,
  FilterType,
  ReaderSettings,
  validateReaderSettings,
} from '@/models/Book';
import { getBookRepository } from '@/repositories';
import { ImportService } from '@/services/import/ImportService';
import { fileStorage } from '@/services/storage/FileStorage';
import { shouldSkipLibraryLoad } from '@/state/hydrationGuard';
import { logger } from '@/utils/logger';

const TAG = 'LibraryStore';

interface LibraryState {
  books: Book[];
  archives: ArchiveContainer[];
  collections: Collection[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;

  // UI preferences
  viewMode: ViewMode;
  sortCriterion: SortCriterion;
  sortDirection: SortDirection;
  filter: FilterType;
  selectedCollectionId: string | 'all';
  groupBySeries: boolean;
  searchQuery: string;

  // Actions
  loadLibrary: (options?: { silent?: boolean; force?: boolean }) => Promise<void>;
  importBook: () => Promise<Book | null>;
  importItem: () => Promise<{ book?: Book; archive?: ArchiveContainer } | null>;
  deleteArchive: (archiveId: string) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;
  toggleFavorite: (bookId: string) => Promise<void>;
  toggleFinished: (bookId: string, nextFinished?: boolean) => Promise<{
    updated: Book;
    previousProgress: number;
    previousFinishedAt?: number;
    previousLastReadDate?: number;
  } | null>;
  restoreFinishedSnapshot: (
    bookId: string,
    snapshot: { progress: number; finishedAt?: number; lastReadDate?: number }
  ) => Promise<Book | null>;
  createCollection: (name: string, color?: string) => Promise<Collection>;
  renameCollection: (collectionId: string, name: string, color?: string) => Promise<Collection>;
  deleteCollection: (collectionId: string) => Promise<void>;
  addBookToCollection: (bookId: string, collectionId: string) => Promise<void>;
  removeBookFromCollection: (bookId: string, collectionId: string) => Promise<void>;
  setViewMode: (viewMode: ViewMode) => void;
  setSortCriterion: (sortCriterion: SortCriterion) => void;
  setSortDirection: (sortDirection: SortDirection) => void;
  setFilter: (filter: FilterType) => void;
  setSelectedCollectionId: (collectionId: string | 'all') => void;
  setGroupBySeries: (enabled: boolean) => void;
  setSearchQuery: (query: string) => void;
  updateBook: (book: Book) => Promise<void>;
  clearError: () => void;

  // Per-book overrides
  bookOverrides: Record<string, ReaderSettings>;
  setBookOverride: (bookId: string, settings: ReaderSettings) => Promise<void>;
  clearBookOverride: (bookId: string) => Promise<void>;
}

let inFlightLibraryPromise: Promise<void> | null = null;
let libraryLoadSeq = 0;

export const useLibraryStore = create<LibraryState>((set, get) => ({
  books: [],
  archives: [],
  collections: [],
  isLoading: false,
  hasLoaded: false,
  error: null,

  viewMode: 'grid',
  sortCriterion: 'recent',
  sortDirection: 'desc',
  filter: 'all',
  selectedCollectionId: 'all',
  groupBySeries: false,
  searchQuery: '',
  bookOverrides: {},

  loadLibrary: async (options?: { silent?: boolean; force?: boolean }) => {
    const state = get();
    if (inFlightLibraryPromise) {
      return inFlightLibraryPromise;
    }

    if (shouldSkipLibraryLoad({ isLoading: state.isLoading, hasLoaded: state.hasLoaded, force: !!options?.force })) {
      return;
    }

    // Only set full isLoading true when not yet loaded or explicitly non-silent
    if (!state.hasLoaded && !options?.silent) {
      set({ isLoading: true, error: null });
    }

    const currentReq = ++libraryLoadSeq;

    inFlightLibraryPromise = (async () => {
      const repo = getBookRepository();
      try {
        const [books, collections, archives, savedPrefs] = await Promise.all([
          repo.getBooks(),
          repo.getCollections(),
          repo.getArchives ? repo.getArchives() : Promise.resolve([]),
          (repo as any).getPreference?.('libraryPreferences', null),
        ]);

        if (currentReq !== libraryLoadSeq) {
          logger.info(TAG, 'Discarding stale library load result');
          return;
        }

        const updates: Partial<LibraryState> = {
          books,
          archives,
          collections,
          isLoading: false,
          hasLoaded: true,
          error: null,
        };

        if (savedPrefs) {
          if (savedPrefs.viewMode) updates.viewMode = savedPrefs.viewMode;
          if (savedPrefs.sortCriterion) updates.sortCriterion = savedPrefs.sortCriterion;
          if (savedPrefs.sortDirection) updates.sortDirection = savedPrefs.sortDirection;
          if (typeof savedPrefs.groupBySeries === 'boolean') updates.groupBySeries = savedPrefs.groupBySeries;
        }
        // Guarantee pull-to-refresh, reloads, or DB updates never reset the active filter
        updates.filter = get().filter;

        set(updates);

        // Self-healing backfill for existing books missing covers, thumbnails, or document previews (respect user cover overrides)
        const booksNeedingCovers = books.filter(
          (b) =>
            (!b.coverUrl || !b.thumbnailUrl || b.coverColor === '#4f46e5') &&
            !(b.coverUrl === undefined && !b.thumbnailUrl && typeof b.metadata?.previewText === 'string' && b.metadata.previewText.length > 0 && ['txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'csv', 'tsv', 'html', 'rtf', 'doc', 'eml', 'mbox', 'vcf', 'ics'].includes(b.format)) &&
            (b.filePath || b.uri) &&
            !((b.metadata?.metadataOverrides as Record<string, unknown> | undefined)?.cover === true)
        );
        if (booksNeedingCovers.length > 0) {
          void backfillMissingCovers(booksNeedingCovers);
        }
      } catch (err) {
        if (currentReq === libraryLoadSeq) {
          logger.error(TAG, 'Failed to load library', err);
          set({ isLoading: false, error: 'Could not load library books.' });
        }
      } finally {
        inFlightLibraryPromise = null;
      }
    })();

    return inFlightLibraryPromise;
  },

  importItem: async () => {
    set({ error: null });
    const result = await ImportService.pickAndImportBook();

    if (result.cancelled) {
      return null;
    }

    if (!result.success || (!result.book && !result.archive)) {
      const errorMsg = result.error?.userMessage || 'Failed to import file.';
      set({ error: errorMsg });
      return null;
    }

    await get().loadLibrary({ force: true });
    return { book: result.book, archive: result.archive };
  },

  importBook: async () => {
    const imported = await get().importItem();
    return imported?.book || null;
  },

  deleteArchive: async (archiveId: string) => {
    const repo = getBookRepository();
    const arch = get().archives.find((a) => a.id === archiveId);
    try {
      await repo.deleteArchive?.(archiveId);
      if (arch?.managedUri) {
        const FileSystem = await import('expo-file-system/legacy');
        await FileSystem.deleteAsync(arch.managedUri, { idempotent: true }).catch(() => {});
      }
      set((state) => ({
        archives: state.archives.filter((a) => a.id !== archiveId),
      }));
    } catch (err) {
      logger.error(TAG, `Failed to delete archive ${archiveId}`, err);
      set({ error: 'Could not delete archive folder.' });
    }
  },

  deleteBook: async (bookId: string) => {
    const repo = getBookRepository();
    const book = get().books.find((b) => b.id === bookId);
    try {
      await repo.removeBook(bookId);
      if (book) {
        if (book.filePath) {
          await fileStorage.deleteBookFiles(book.filePath, book.coverUrl);
        } else if (book.coverUrl) {
          await fileStorage.deleteBookFiles('', book.coverUrl);
        }
      }
      set((state) => ({
        books: state.books.filter((b) => b.id !== bookId),
        collections: state.collections.map((c) => ({
          ...c,
          bookIds: c.bookIds.filter((id) => id !== bookId),
        })),
      }));
    } catch (err) {
      logger.error(TAG, `Failed to delete book ${bookId}`, err);
      set({ error: 'Could not delete book.' });
    }
  },

  toggleFavorite: async (bookId: string) => {
    const repo = getBookRepository();
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return;

    const updated: Book = { ...book, isFavorite: !book.isFavorite };
    set((state) => ({
      books: state.books.map((b) => (b.id === bookId ? updated : b)),
    }));

    try {
      await repo.updateBook(updated);
    } catch (err) {
      logger.error(TAG, `Failed to update favorite status for ${bookId}`, err);
    }
  },

  toggleFinished: async (bookId: string, nextFinished?: boolean) => {
    const repo = getBookRepository();
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return null;

    const wasFinished = Boolean(book.finishedAt) || book.progress >= 100;
    const finished = typeof nextFinished === 'boolean' ? nextFinished : !wasFinished;
    const now = Date.now();
    const previousProgress = book.progress;
    const previousFinishedAt = book.finishedAt;
    const previousLastReadDate = book.lastReadDate;

    const nextMeta = { ...(book.metadata || {}) } as Record<string, unknown>;
    if (finished) {
      nextMeta.finishedAt = now;
    } else {
      delete nextMeta.finishedAt;
    }

    const updated: Book = {
      ...book,
      progress: finished ? 100 : 0,
      finishedAt: finished ? now : undefined,
      lastReadDate: finished ? (book.lastReadDate || now) : book.lastReadDate,
      metadata: nextMeta,
    };

    set((state) => ({
      books: state.books.map((b) => (b.id === bookId ? updated : b)),
    }));

    try {
      await repo.updateBook(updated);
    } catch (err) {
      logger.error(TAG, `Failed to update finished state for ${bookId}`, err);
    }
    return { updated, previousProgress, previousFinishedAt, previousLastReadDate };
  },

  restoreFinishedSnapshot: async (bookId, snapshot) => {
    const repo = getBookRepository();
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return null;

    const nextMeta = { ...(book.metadata || {}) } as Record<string, unknown>;
    if (snapshot.finishedAt !== undefined) {
      nextMeta.finishedAt = snapshot.finishedAt;
    } else {
      delete nextMeta.finishedAt;
    }

    const reverted: Book = {
      ...book,
      progress: snapshot.progress,
      finishedAt: snapshot.finishedAt,
      lastReadDate: snapshot.lastReadDate,
      metadata: nextMeta,
    };

    set((state) => ({
      books: state.books.map((b) => (b.id === bookId ? reverted : b)),
    }));

    try {
      await repo.updateBook(reverted);
    } catch (err) {
      logger.error(TAG, `Failed to restore finished snapshot for ${bookId}`, err);
    }
    return reverted;
  },

  createCollection: async (name: string, color = '#7C5CFF') => {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Enter a collection name.');
    if (get().collections.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      throw new Error('A collection with that name already exists.');
    }
    const repo = getBookRepository();
    const newColl: Collection = {
      id: 'coll_' + Date.now(),
      name: trimmed,
      color,
      bookIds: [],
      dateCreated: Date.now(),
      dateModified: Date.now(),
    };

    try {
      await repo.addCollection(newColl);
      set((state) => ({
        collections: [...state.collections, newColl],
      }));
      return newColl;
    } catch (err) {
      logger.error(TAG, 'Failed to create collection', err);
      throw err;
    }
  },

  renameCollection: async (collectionId: string, name: string, color?: string) => {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Enter a collection name.');
    const existing = get().collections.find((c) => c.id === collectionId);
    if (!existing) throw new Error('Collection not found.');
    if (get().collections.some((c) => c.id !== collectionId && c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      throw new Error('A collection with that name already exists.');
    }
    const updated: Collection = {
      ...existing,
      name: trimmed,
      color: color ?? existing.color,
      dateModified: Date.now(),
    };
    const repo = getBookRepository();
    try {
      await repo.updateCollection(updated);
      set((state) => ({
        collections: state.collections.map((c) => (c.id === collectionId ? updated : c)),
      }));
      return updated;
    } catch (err) {
      logger.error(TAG, `Failed to rename collection ${collectionId}`, err);
      throw err;
    }
  },

  deleteCollection: async (collectionId: string) => {
    const repo = getBookRepository();
    try {
      await repo.removeCollection(collectionId);
      set((state) => ({
        collections: state.collections.filter((c) => c.id !== collectionId),
        books: state.books.map((b) =>
          b.collectionIds.includes(collectionId)
            ? { ...b, collectionIds: b.collectionIds.filter((cid) => cid !== collectionId) }
            : b
        ),
        selectedCollectionId:
          state.selectedCollectionId === collectionId ? 'all' : state.selectedCollectionId,
      }));
    } catch (err) {
      logger.error(TAG, `Failed to delete collection ${collectionId}`, err);
    }
  },

  addBookToCollection: async (bookId: string, collectionId: string) => {
    const repo = getBookRepository();
    try {
      await repo.addBookToCollection(bookId, collectionId);
      set((state) => ({
        books: state.books.map((b) =>
          b.id === bookId
            ? { ...b, collectionIds: [...new Set([...b.collectionIds, collectionId])] }
            : b
        ),
        collections: state.collections.map((c) =>
          c.id === collectionId
            ? { ...c, bookIds: [...new Set([...c.bookIds, bookId])] }
            : c
        ),
      }));
    } catch (err) {
      logger.error(TAG, 'Failed to add book to collection', err);
    }
  },

  removeBookFromCollection: async (bookId: string, collectionId: string) => {
    const repo = getBookRepository();
    try {
      await repo.removeBookFromCollection(bookId, collectionId);
      set((state) => ({
        books: state.books.map((b) =>
          b.id === bookId
            ? { ...b, collectionIds: b.collectionIds.filter((c) => c !== collectionId) }
            : b
        ),
        collections: state.collections.map((c) =>
          c.id === collectionId
            ? { ...c, bookIds: c.bookIds.filter((id) => id !== bookId) }
            : c
        ),
      }));
    } catch (err) {
      logger.error(TAG, 'Failed to remove book from collection', err);
    }
  },

  setViewMode: (viewMode) => {
    set({ viewMode });
    const repo = getBookRepository();
    repo.setPreference?.('libraryPreferences', {
      viewMode,
      sortCriterion: get().sortCriterion,
      sortDirection: get().sortDirection,
      filter: get().filter,
      groupBySeries: get().groupBySeries,
    });
  },

  setSortCriterion: (sortCriterion) => {
    set({ sortCriterion });
    const repo = getBookRepository();
    repo.setPreference?.('libraryPreferences', {
      viewMode: get().viewMode,
      sortCriterion,
      sortDirection: get().sortDirection,
      filter: get().filter,
      groupBySeries: get().groupBySeries,
    });
  },

  setSortDirection: (sortDirection) => {
    set({ sortDirection });
    const repo = getBookRepository();
    repo.setPreference?.('libraryPreferences', {
      viewMode: get().viewMode,
      sortCriterion: get().sortCriterion,
      sortDirection,
      filter: get().filter,
      groupBySeries: get().groupBySeries,
    });
  },

  setFilter: (filter) => {
    set({ filter });
    const repo = getBookRepository();
    repo.setPreference?.('libraryPreferences', {
      viewMode: get().viewMode,
      sortCriterion: get().sortCriterion,
      sortDirection: get().sortDirection,
      filter,
      groupBySeries: get().groupBySeries,
    });
  },

  setSelectedCollectionId: (selectedCollectionId) => {
    set({ selectedCollectionId });
  },

  setGroupBySeries: (groupBySeries) => {
    set({ groupBySeries });
    const repo = getBookRepository();
    repo.setPreference?.('libraryPreferences', {
      viewMode: get().viewMode,
      sortCriterion: get().sortCriterion,
      sortDirection: get().sortDirection,
      filter: get().filter,
      groupBySeries,
    });
  },

  setSearchQuery: (searchQuery) => {
    set({ searchQuery });
  },

  updateBook: async (updated) => {
    try {
      await getBookRepository().updateBook(updated);
      set((state) => ({
        books: state.books.map((b) => (b.id === updated.id ? updated : b)),
      }));
    } catch (err) {
      logger.error(TAG, `Failed to update book metadata for ${updated.id}`, err);
      throw err;
    }
  },

  clearError: () => set({ error: null }),

  setBookOverride: async (bookId: string, settings: ReaderSettings) => {
    const valid = validateReaderSettings(settings);
    const updated = { ...get().bookOverrides, [bookId]: valid };
    set({ bookOverrides: updated });
    const repo = getBookRepository();
    try { await repo.setPreference?.('bookOverrides', updated); }
    catch (err) { logger.warn(TAG, 'Failed to persist bookOverrides', err); }
  },

  clearBookOverride: async (bookId: string) => {
    const updated = { ...get().bookOverrides };
    delete updated[bookId];
    set({ bookOverrides: updated });
    const repo = getBookRepository();
    try { await repo.setPreference?.('bookOverrides', updated); }
    catch (err) { logger.warn(TAG, 'Failed to persist bookOverrides after clear', err); }
  },
}));

let isBackfillingCovers = false;
async function backfillMissingCovers(booksToHeal: Book[]): Promise<void> {
  if (isBackfillingCovers || booksToHeal.length === 0) return;
  isBackfillingCovers = true;
  try {
    const { MetadataExtractor, cleanTitleFromFilename } = await import('@/services/metadata/MetadataExtractor');
    const { ThumbnailService } = await import('@/services/storage/ThumbnailService');
    const { mergeExtractedMetadata } = await import('../../shared/metadataOverrides.js');
    const repo = getBookRepository();

    for (const book of booksToHeal) {
      const sourcePath = book.filePath || book.uri;
      if (!sourcePath) continue;

      try {
        const meta = await MetadataExtractor.extract(
          sourcePath,
          book.format,
          book.title,
          book.id
        );

        let thumb: string | null = null;
        if (meta.coverUrl) {
          try {
            thumb = await ThumbnailService.generateThumbnail(meta.coverUrl);
          } catch {}
        }

        const fallbackName = cleanTitleFromFilename(book.title);
        const extractedPatch = {
          title: book.title === fallbackName && meta.title ? meta.title : meta.title || book.title,
          author: (book.author === 'Unknown' || book.author === 'Unknown Author') && meta.author ? meta.author : book.author,
          description: meta.description,
          coverUrl: meta.coverUrl,
          thumbnailUrl: thumb || meta.coverUrl,
          coverColor: meta.coverColor,
          metadata: meta.metadata,
        };
        const merged = mergeExtractedMetadata(book, extractedPatch);
        const updatedBook: Book = {
          ...merged,
          chapterCount: (book.chapterCount ?? 1) > 1 ? (book.chapterCount ?? 1) : (meta.chapterCount || book.chapterCount || 1),
        };

        if (meta.coverUrl || thumb || meta.metadata?.previewText || meta.title !== book.title) {
          await repo.addBook(updatedBook);
          try {
            const { getDatabase } = await import('@/services/database/Database');
            const db = await getDatabase();
            if (db) {
              await db.runAsync('UPDATE books SET cover_path = ? WHERE id = ?;', [meta.coverUrl || null, book.id]);
            }
          } catch {}

          useLibraryStore.setState((state) => ({
            books: state.books.map((b) => (b.id === book.id ? updatedBook : b)),
          }));
        }
      } catch (err) {
        logger.warn(TAG, `Failed backfilling cover for book ${book.id} (${book.title})`, err);
      }
    }
  } catch (err) {
    logger.warn(TAG, 'Error in backfillMissingCovers', err);
  } finally {
    isBackfillingCovers = false;
  }
}

