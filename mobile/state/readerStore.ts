/**
 * Lirune Reader Mobile — Reader State Store (Zustand)
 */

import { create } from 'zustand';
import {
  Book,
  Bookmark,
  Highlight,
  Note,
  TOCItem,
  SearchResult,
} from '@/models/Book';
import { getBookRepository } from '@/repositories';
import { logger } from '@/utils/logger';
import { ProgressPersistenceQueue } from './progressPersistenceQueue';
import { useSettingsStore } from './settingsStore';
import {
  DEFAULT_DAILY_GOAL_MINUTES,
  clampDailyGoalMinutes,
  shouldTriggerDailyGoalToast,
  toLocalDayKey,
} from '@/services/reading/readingStats';

const TAG = 'ReaderStore';
const progressQueue = new ProgressPersistenceQueue((progress) =>
  getBookRepository().updateReadingProgress(progress)
);

interface ReaderState {
  currentBook: Book | null;
  progressPercent: number;
  currentCfi: string | null;
  currentChapter: string;
  chapterCount: number;
  toc: TOCItem[];

  // Annotations
  bookmarks: Bookmark[];
  highlights: Highlight[];
  notes: Note[];

  // In-book search
  searchQuery: string;
  searchResults: SearchResult[];
  isSearching: boolean;
  activeMatchIndex: number;

  // UI visibility controls
  isControlsVisible: boolean;
  isTOCVisible: boolean;
  isSearchVisible: boolean;
  isSettingsVisible: boolean;
  isAnnotationsVisible: boolean;
  dailyGoalReachedToday: boolean;

  // Actions
  consumeGoalToast: () => void;
  openBook: (book: Book) => Promise<void>;
  closeBook: () => Promise<void>;
  /** Writes every queued progress update, for when the app is leaving the foreground. */
  flushPendingProgress: () => Promise<void>;
  updateProgress: (progressPercent: number, cfi?: string, chapter?: string) => Promise<void>;
  toggleBookmark: () => Promise<void>;
  deleteBookmark: (id: string) => Promise<void>;
  addHighlight: (text: string, color: string, cfiRange: string, note?: string) => Promise<void>;
  deleteHighlight: (id: string) => Promise<void>;
  addNote: (text: string, cfi: string, chapter?: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  setTOC: (toc: TOCItem[]) => void;
  setSearchQuery: (query: string) => void;
  setSearchResults: (results: SearchResult[]) => void;
  setIsSearching: (isSearching: boolean) => void;
  setActiveMatchIndex: (index: number) => void;
  toggleControls: () => void;
  setControlsVisible: (visible: boolean) => void;
  setTOCVisible: (visible: boolean) => void;
  setSearchVisible: (visible: boolean) => void;
  setSettingsVisible: (visible: boolean) => void;
  setAnnotationsVisible: (visible: boolean) => void;
  setReadingSessionActive: (active: boolean) => Promise<void>;
}

let activeOpenSession = 0;
let sessionStartedAt = 0;
let sessionBaseTimeSpent = 0;
let sessionInitialTimeSpent = 0;
let sessionRecordedMs = 0;
let sessionSubsecondMs = 0;
let lastTrackedProgress = 0;
let lastTrackedCfi = '';

function getSessionTimeSpent(): number {
  return sessionBaseTimeSpent + (sessionStartedAt ? Math.max(0, Date.now() - sessionStartedAt) : 0);
}

async function recordSessionTime(): Promise<void> {
  const elapsed = Math.floor(getSessionTimeSpent() - sessionInitialTimeSpent - sessionRecordedMs);
  if (elapsed <= 0) return;
  const repo = getBookRepository();
  const dailyTotals = await repo.getPreference<Record<string, number>>('readingDailyTotals', {});
  const now = Date.now();
  const today = toLocalDayKey(now);
  const updatedTodayMs = Math.max(0, Number(dailyTotals?.[today]) || 0) + elapsed;
  const updated = { ...(dailyTotals || {}), [today]: updatedTodayMs };
  const cutoff = toLocalDayKey(now - 366 * 24 * 60 * 60 * 1000);
  for (const day of Object.keys(updated)) if (day < cutoff) delete updated[day];
  await repo.setPreference('readingDailyTotals', updated);

  const wholeSeconds = Math.floor((sessionSubsecondMs + elapsed) / 1000);
  sessionSubsecondMs = (sessionSubsecondMs + elapsed) % 1000;
  if (wholeSeconds > 0 && repo.recordReadingDayDelta) {
    await repo.recordReadingDayDelta(today, wholeSeconds, 0, 0);
  }
  sessionRecordedMs += elapsed;

  const [rawGoal, celebratedDay, rows] = await Promise.all([
    repo.getPreference<number>('dailyGoalMinutes', DEFAULT_DAILY_GOAL_MINUTES),
    repo.getPreference<string>('dailyGoalCelebratedDate', ''),
    repo.getReadingDays ? repo.getReadingDays() : Promise.resolve([]),
  ]);
  const goalMinutes = clampDailyGoalMinutes(rawGoal);
  const todayRow = rows.find((row) => row.date === today);
  const todaySeconds = Math.max(
    todayRow?.seconds ?? 0,
    Math.floor(updatedTodayMs / 1000)
  );
  if (shouldTriggerDailyGoalToast(celebratedDay, today, todaySeconds, goalMinutes)) {
    await repo.setPreference('dailyGoalCelebratedDate', today);
    useReaderStore.setState({ dailyGoalReachedToday: true });
  }
}

async function recordReadingActivity(pagesDelta: number): Promise<void> {
  if (pagesDelta <= 0) return;
  const repo = getBookRepository();
  const existing = await repo.getPreference<Record<string, { pages: number; words: number }>>('readingDailyProgress', {});
  const now = Date.now();
  const today = toLocalDayKey(now);
  const current = existing?.[today] || { pages: 0, words: 0 };
  const wordsDelta = pagesDelta * 250;
  const pages = Math.max(0, Number(current.pages) || 0) + pagesDelta;
  const words = Math.max(0, Number(current.words) || 0) + wordsDelta;
  const updated = { ...(existing || {}), [today]: { pages, words } };
  const cutoff = toLocalDayKey(now - 366 * 24 * 60 * 60 * 1000);
  for (const day of Object.keys(updated)) if (day < cutoff) delete updated[day];
  await repo.setPreference('readingDailyProgress', updated);
  if (repo.recordReadingDayDelta) {
    await repo.recordReadingDayDelta(today, 0, pagesDelta, wordsDelta);
  }
}

export function getActiveOpenSession(): number {
  return activeOpenSession;
}

export const useReaderStore = create<ReaderState>((set, get) => ({
  currentBook: null,
  progressPercent: 0,
  currentCfi: null,
  currentChapter: 'Reading',
  chapterCount: 0,
  toc: [],

  bookmarks: [],
  highlights: [],
  notes: [],

  searchQuery: '',
  searchResults: [],
  isSearching: false,
  activeMatchIndex: 0,

  isControlsVisible: true,
  isTOCVisible: false,
  isSearchVisible: false,
  isSettingsVisible: false,
  isAnnotationsVisible: false,
  dailyGoalReachedToday: false,

  consumeGoalToast: () => set({ dailyGoalReachedToday: false }),

  openBook: async (book: Book) => {
    const sessionId = ++activeOpenSession;
    logger.info(TAG, `Opening book session #${sessionId} [id: ${book.id}]`);
    const repo = getBookRepository();

    const prevBook = get().currentBook;
    if (prevBook) {
      await get().setReadingSessionActive(false);
      await get().flushPendingProgress();
    }

    if (sessionId !== activeOpenSession) {
      logger.info(TAG, `Aborted opening book [id: ${book.id}]: superseded before query [session #${sessionId} vs active #${activeOpenSession}]`);
      return;
    }

    // Populate currentBook immediately so /reader navigation sees it without racing SQLite queries
    set({
      currentBook: book,
      progressPercent: book.isDirectOpen ? 0 : (book.progress ?? 0),
      currentCfi: book.isDirectOpen ? null : (book.currentCfi ?? null),
      currentChapter: book.isDirectOpen ? 'Chapter 1' : (book.currentChapter ?? 'Chapter 1'),
      chapterCount: book.chapterCount || 1,
      toc: [],
      bookmarks: [],
      highlights: [],
      notes: [],
      searchQuery: '',
      searchResults: [],
      isSearching: false,
      activeMatchIndex: 0,
      isControlsVisible: false, // Default to clean immersion
      isTOCVisible: false,
      isSearchVisible: false,
      isSettingsVisible: false,
      isAnnotationsVisible: false,
    });

    if (book.isDirectOpen) {
      return;
    }

    const [bookmarks, highlights, notes, savedProgress] = await Promise.all([
      repo.getBookmarks(book.id),
      repo.getHighlights(book.id),
      repo.getNotes(book.id),
      repo.getReadingProgress(book.id),
    ]);

    if (sessionId !== activeOpenSession) {
      logger.info(TAG, `Discarded loaded state for book [id: ${book.id}]: superseded after query [session #${sessionId} vs active #${activeOpenSession}]`);
      return;
    }

    set({
      currentBook: book,
      progressPercent: savedProgress?.progressPercent ?? book.progress ?? 0,
      currentCfi: savedProgress?.cfi ?? book.currentCfi ?? null,
      currentChapter: savedProgress?.chapter ?? book.currentChapter ?? 'Chapter 1',
      chapterCount: book.chapterCount || 1,
      bookmarks,
      highlights,
      notes,
    });
    sessionBaseTimeSpent = savedProgress?.timeSpent ?? 0;
    sessionInitialTimeSpent = sessionBaseTimeSpent;
    sessionRecordedMs = 0;
    sessionStartedAt = Date.now();
    lastTrackedProgress = savedProgress?.progressPercent ?? book.progress ?? 0;
    lastTrackedCfi = savedProgress?.cfi ?? book.currentCfi ?? '';
    if (!book.isArchiveEntry && !book.isDirectOpen) {
      const openedAt = Date.now();
      void repo.updateBook({ ...book, lastReadDate: openedAt }).catch(() => {});
    }
  },

  closeBook: async () => {
    activeOpenSession++;
    const { currentBook } = get();
    const closingTempCache = currentBook?.tempCachePath || null;
    if (currentBook) {
      await get().setReadingSessionActive(false);
      await get().flushPendingProgress();
    }

    set({
      currentBook: null,
      progressPercent: 0,
      currentCfi: null,
      currentChapter: '',
      toc: [],
      bookmarks: [],
      highlights: [],
      notes: [],
    });
    sessionStartedAt = 0;
    sessionBaseTimeSpent = 0;
    sessionInitialTimeSpent = 0;
    sessionRecordedMs = 0;
    sessionSubsecondMs = 0;
    if (closingTempCache) {
      try {
        const { nativeStorage } = await import('@/services/storage/NativeStorageBridge');
        await nativeStorage.cleanupArchiveTemp(closingTempCache);
      } catch (err) {
        logger.warn(TAG, 'Failed to clean archive temp cache file', err);
      }
    }
  },

  /**
   * Pushes the current reading position into the queue and waits for the write.
   *
   * Called when the reader closes and when the app leaves the foreground: Android
   * can kill a backgrounded process without warning, and a position that was still
   * sitting in the queue was a chapter the reader lost.
   */
  flushPendingProgress: async () => {
    const { currentBook, progressPercent, currentCfi, currentChapter } = get();
    if (!currentBook || currentBook.isDirectOpen) return;
    await progressQueue.enqueue({
      bookId: currentBook.id,
      cfi: currentCfi || '',
      chapter: currentChapter,
      progressPercent,
      timeSpent: getSessionTimeSpent(),
      lastRead: Date.now(),
    });
    await progressQueue.flush(currentBook.id);
  },

  updateProgress: async (progressPercent: number, cfi?: string, chapter?: string) => {
    const { currentBook } = get();
    if (!currentBook) return;

    const clampedPercent = Math.min(100, Math.max(0, Math.round(progressPercent)));
    if (currentBook.isDirectOpen) {
      set({
        progressPercent: clampedPercent,
        currentCfi: cfi !== undefined ? cfi : get().currentCfi,
        currentChapter: chapter !== undefined ? chapter : get().currentChapter,
      });
      return;
    }
    const nextCfi = cfi !== undefined ? cfi : get().currentCfi || '';
    const isInitialZeroScroll = nextCfi === 'scroll:0' && lastTrackedCfi === '' && clampedPercent === 0;
    if (!isInitialZeroScroll && (nextCfi !== lastTrackedCfi || clampedPercent > lastTrackedProgress)) {
      const pctGain = Math.max(0, clampedPercent - lastTrackedProgress);
      const estimatedPages = Math.max(1, Math.min(50, Math.round((pctGain / 100) * Math.max(20, (currentBook.chapterCount || 1) * 12))));
      lastTrackedCfi = nextCfi;
      if (clampedPercent > lastTrackedProgress) lastTrackedProgress = clampedPercent;
      void recordReadingActivity(pctGain > 0 ? estimatedPages : 1);
    }
    set({
      progressPercent: clampedPercent,
      currentCfi: cfi !== undefined ? cfi : get().currentCfi,
      currentChapter: chapter !== undefined ? chapter : get().currentChapter,
    });

    await progressQueue.enqueue({
      bookId: currentBook.id,
      cfi: cfi || get().currentCfi || '',
      chapter: chapter || get().currentChapter,
      progressPercent: clampedPercent,
      timeSpent: getSessionTimeSpent(),
      lastRead: Date.now(),
    });
  },

  toggleBookmark: async () => {
    const { currentBook, currentCfi, currentChapter, bookmarks } = get();
    if (!currentBook || currentBook.isDirectOpen) return;

    const repo = getBookRepository();
    const existing = bookmarks.find((b) => b.cfi === currentCfi);

    if (existing) {
      await repo.removeBookmark(existing.id);
      set({ bookmarks: bookmarks.filter((b) => b.id !== existing.id) });
    } else {
      const newBm: Bookmark = {
        id: 'bm_' + Date.now(),
        bookId: currentBook.id,
        cfi: currentCfi || `page:${get().progressPercent}`,
        chapter: currentChapter,
        dateCreated: Date.now(),
      };
      await repo.addBookmark(newBm);
      set({ bookmarks: [newBm, ...bookmarks] });
    }
  },

  deleteBookmark: async (id: string) => {
    const repo = getBookRepository();
    await repo.removeBookmark(id);
    set((state) => ({ bookmarks: state.bookmarks.filter((b) => b.id !== id) }));
  },

  addHighlight: async (text: string, color: string, cfiRange: string, note?: string) => {
    const { currentBook, currentChapter, highlights } = get();
    if (!currentBook || currentBook.isDirectOpen) return;

    const newHl: Highlight = {
      id: 'hl_' + Date.now(),
      bookId: currentBook.id,
      cfiRange,
      text,
      color,
      note,
      chapter: currentChapter,
      dateCreated: Date.now(),
    };

    const repo = getBookRepository();
    await repo.addHighlight(newHl);
    set({ highlights: [newHl, ...highlights] });
  },

  deleteHighlight: async (id: string) => {
    const repo = getBookRepository();
    await repo.removeHighlight(id);
    set((state) => ({ highlights: state.highlights.filter((h) => h.id !== id) }));
  },

  addNote: async (text: string, cfi: string, chapter?: string) => {
    const { currentBook, notes } = get();
    if (!currentBook || currentBook.isDirectOpen) return;

    const newNote: Note = {
      id: 'note_' + Date.now(),
      bookId: currentBook.id,
      cfi,
      text,
      chapter: chapter || get().currentChapter,
      dateCreated: Date.now(),
      dateModified: Date.now(),
    };

    const repo = getBookRepository();
    await repo.addNote(newNote);
    set({ notes: [newNote, ...notes] });
  },

  deleteNote: async (id: string) => {
    const repo = getBookRepository();
    await repo.removeNote(id);
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }));
  },

  setTOC: (toc) => set({ toc }),

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setSearchResults: (searchResults) => set({ searchResults }),

  setIsSearching: (isSearching) => set({ isSearching }),

  setActiveMatchIndex: (activeMatchIndex) => set({ activeMatchIndex }),

  toggleControls: () => set((state) => ({ isControlsVisible: !state.isControlsVisible })),

  setControlsVisible: (isControlsVisible) => set({ isControlsVisible }),

  setTOCVisible: (isTOCVisible) =>
    set({
      isTOCVisible,
      isSearchVisible: false,
      isSettingsVisible: false,
      isAnnotationsVisible: false,
    }),

  setSearchVisible: (isSearchVisible) =>
    set({
      isSearchVisible,
      isTOCVisible: false,
      isSettingsVisible: false,
      isAnnotationsVisible: false,
    }),

  setSettingsVisible: (isSettingsVisible) =>
    set({
      isSettingsVisible,
      isTOCVisible: false,
      isSearchVisible: false,
      isAnnotationsVisible: false,
    }),

  setAnnotationsVisible: (isAnnotationsVisible) =>
    set({
      isAnnotationsVisible,
      isTOCVisible: false,
      isSearchVisible: false,
      isSettingsVisible: false,
    }),

  setReadingSessionActive: async (active) => {
    const currentBook = get().currentBook;
    if (!currentBook || currentBook.isDirectOpen) return;
    if (active) {
      if (!sessionStartedAt) sessionStartedAt = Date.now();
    } else if (sessionStartedAt) {
      await recordSessionTime();
      sessionBaseTimeSpent = getSessionTimeSpent();
      sessionStartedAt = 0;
    }
  },
}));

/**
 * Resets reader display settings to defaults by delegating to the settings store.
 */
export function resetToDefaults(): Promise<void> {
  return useSettingsStore.getState().resetReaderSettings();
}
