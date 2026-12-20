/**
 * Lirune Reader Mobile — Library Screen (Redesigned)
 * Calm, private, focused reading home with Lirune side navigation,
 * simplified filters (All, Reading, Favorites), long-press context menu,
 * authentic empty state, and first-launch guide.
 */

import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  TextInput,
  useWindowDimensions,
  Modal,
  Pressable,
  Linking,
  Platform,
} from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useLibraryStore } from '@/state/libraryStore';
import { useReaderStore } from '@/state/readerStore';
import { useSettingsStore } from '@/state/settingsStore';
import { useThemeContext } from '@/theme/ThemeContext';
import { BorderRadius, Spacing, Typography } from '@/theme';
import { BookCard } from '@/components/BookCard';
import { ThumbnailService } from '@/services/storage/ThumbnailService';
import { getStoredCoverUri } from '@/utils/thumbnailUtils';
import { ArchiveContainer, Book, FilterType } from '@/models/Book';
import { ArchiveFolderModal } from '@/components/ArchiveFolderModal';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import { BookContextSheet } from '@/components/BookContextSheet';
import { BookDetailsModal } from '@/components/BookDetailsModal';
import { AddToCollectionModal } from '@/components/AddToCollectionModal';
import { LiruneDialog } from '@/components/LiruneDialog';
import { LiruneToast } from '@/components/LiruneToast';
import { WelcomeGuideModal } from '@/components/WelcomeGuideModal';
import { StoragePermissionModal } from '@/components/StoragePermissionModal';
import {
  EmptyLibraryState,
  EmptyFavoritesState,
  EmptyCollectionsFilterState,
} from '@/components/EmptyState';
import { perf, scheduleAfterPaint } from '@/utils/perf';
import { ImportQueuePill } from '@/components/ImportQueuePill';
import { fileStorage } from '@/services/storage/FileStorage';
import { classifyLayout, getLibraryGridColumns } from '@/services/layout/responsiveLayout';
import { useLibraryGreeting } from '@/hooks/useLibraryGreeting';
import { LibraryGreetingHeader } from '@/components/LibraryGreetingHeader';
import { LibraryCategoryPills } from '@/components/LibraryCategoryPills';
import { LiruneHeadingDivider } from '@/components/LiruneHeadingDivider';
import { LIBRARY_SORT_OPTIONS } from '@/services/library/grouping';

export default function LibraryScreen() {
  const router = useRouter();
  const { colors } = useThemeContext();

  const {
    books,
    archives,
    collections,
    isLoading,
    error,
    viewMode,
    sortCriterion,
    sortDirection,
    filter,
    selectedCollectionId,
    selectedTag,
    groupBySeries,
    loadLibrary,
    importItem,
    deleteArchive,
    deleteBook,
    updateBook,
    toggleFavorite,
    toggleFinished,
    restoreFinishedSnapshot,
    setViewMode,
    setFilter,
    setSortCriterion,
    setSortDirection,
    setSelectedCollectionId,
    setSelectedTag,
    setGroupBySeries,
    addBookToCollection,
    removeBookFromCollection,
    createCollection,
    clearError,
    hasLoaded: isLibraryLoaded,
  } = useLibraryStore();

  const { openBook } = useReaderStore();
  const {
    hasCompletedWelcome,
    setHasCompletedWelcome,
    hasSeenPermissionPrompt,
    setHasSeenPermissionPrompt,
    isLoaded: isSettingsLoaded,
  } = useSettingsStore();

  const [isImporting, setIsImporting] = useState(false);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [isContextSheetVisible, setIsContextSheetVisible] = useState(false);
  const [isDetailsModalVisible, setIsDetailsModalVisible] = useState(false);
  const [isCollectionModalVisible, setIsCollectionModalVisible] = useState(false);
  const [bookToDelete, setBookToDelete] = useState<Book | null>(null);
  const [isWelcomeGuideVisible, setIsWelcomeGuideVisible] = useState(false);
  const [isPermissionModalVisible, setIsPermissionModalVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{ label: string; onPress: () => void } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSortSheetVisible, setIsSortSheetVisible] = useState(false);
  const [activeArchive, setActiveArchive] = useState<ArchiveContainer | null>(null);
  const [archiveToDelete, setArchiveToDelete] = useState<ArchiveContainer | null>(null);
  const [isInfoModalVisible, setIsInfoModalVisible] = useState(false);

  useEffect(() => {
    if (!isLibraryLoaded) {
      loadLibrary();
    }
  }, [isLibraryLoaded, loadLibrary]);

  // Show first-launch welcome guide ONLY if stores have finished loading from SQLite,
  // user has never completed it, and there are no books yet.
  // After the guide completes (or is skipped), the StoragePermissionModal fires.
  // For returning users who skipped permission previously: also show permission prompt
  // on first load (only once, gated by hasSeenPermissionPrompt).
  useEffect(() => {
    if (!isSettingsLoaded || !isLibraryLoaded) return;
    if (useReaderStore.getState().currentBook) return;

    if (!hasCompletedWelcome && books.length === 0 && archives.length === 0) {
      // Fresh install: show intro first
      setIsWelcomeGuideVisible(true);
    } else if (!hasSeenPermissionPrompt) {
      // Already has books or skipped intro, but never saw permission prompt
      setIsPermissionModalVisible(true);
    }
  }, [isSettingsLoaded, isLibraryLoaded, hasCompletedWelcome, hasSeenPermissionPrompt, books.length, archives.length]);

  // Filter & Sort books (Simplified to All, Reading, Favorites)
  const filteredBooks = useMemo(() => {
    let result = [...books];

    // 1. Collection filter
    if (selectedCollectionId !== 'all') {
      result = result.filter((b) => b.collectionIds.includes(selectedCollectionId));
    }

    // 1b. Tag filter
    if (selectedTag) {
      result = result.filter((b) => Array.isArray(b.metadata?.tags) && b.metadata.tags.map(String).includes(selectedTag));
    }

    // 2. Status filter — All, Reading, Favorites, Finished
    switch (filter) {
      case 'favorites':
        result = result.filter((b) => b.isFavorite);
        break;
      case 'reading':
        result = result.filter((b) => !b.finishedAt && b.progress > 0 && b.progress < 100);
        break;
      case 'finished':
        result = result.filter((b) => Boolean(b.finishedAt) || b.progress >= 100);
        break;
      case 'all':
      default:
        break;
    }

    const query = searchQuery.trim().toLocaleLowerCase();
    if (query) {
      result = result.filter((b) => `${b.title} ${b.author} ${b.format} ${b.metadata?.series || ''} ${b.metadata?.publisher || ''} ${Array.isArray(b.metadata?.tags) ? b.metadata.tags.join(' ') : ''}`.toLocaleLowerCase().includes(query));
    }

    // Containers (ZIP) appear only in Folders, never as library books
    result = result.filter((b) => (b.format as string) !== 'zip');

    // 3. Sorting
    result.sort((a, b) => {
      let cmp = 0;
      switch (sortCriterion) {
        case 'title':
          cmp = a.title.localeCompare(b.title);
          break;
        case 'author':
          cmp = a.author.localeCompare(b.author);
          break;
        case 'progress':
          cmp = a.progress - b.progress;
          break;
        case 'added':
          cmp = a.dateAdded - b.dateAdded;
          break;
        case 'format':
          cmp = a.format.localeCompare(b.format) || a.title.localeCompare(b.title);
          break;
        case 'series': {
          const aSeries = String(a.metadata?.series || '').trim().toLocaleLowerCase();
          const bSeries = String(b.metadata?.series || '').trim().toLocaleLowerCase();
          if (!aSeries && bSeries) return 1;
          if (aSeries && !bSeries) return -1;
          const seriesOrder = aSeries.localeCompare(bSeries);
          const aIndex = Number(a.metadata?.seriesIndex ?? a.metadata?.seriesNumber ?? Number.POSITIVE_INFINITY);
          const bIndex = Number(b.metadata?.seriesIndex ?? b.metadata?.seriesNumber ?? Number.POSITIVE_INFINITY);
          cmp = seriesOrder || aIndex - bIndex || a.title.localeCompare(b.title);
          break;
        }
        case 'recent':
        default:
          cmp = (a.lastReadDate || a.dateAdded) - (b.lastReadDate || b.dateAdded);
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return result;
  }, [books, selectedCollectionId, selectedTag, filter, sortCriterion, sortDirection, searchQuery]);

  // Background migration for legacy book covers to ~400px thumbnails
  const migrationTriggeredRef = useRef(false);
  useEffect(() => {
    if (isLibraryLoaded && books.length > 0 && !migrationTriggeredRef.current) {
      migrationTriggeredRef.current = true;
      return scheduleAfterPaint(() => {
        void ThumbnailService.migrateExistingCovers(books);
      });
    }
  }, [isLibraryLoaded, books]);

  // Live refresh whenever library tab comes into focus
  useFocusEffect(
    useCallback(() => {
      void loadLibrary({ force: true, silent: true });
    }, [loadLibrary])
  );

  const filteredArchives = useMemo(() => {
    if (selectedCollectionId !== 'all' || filter !== 'all') return [];
    const q = searchQuery.trim().toLocaleLowerCase();
    return archives.filter((a) => !q || `${a.name} ${a.originalName}`.toLocaleLowerCase().includes(q));
  }, [archives, selectedCollectionId, filter, searchQuery]);

  // Actions
  const handleOpenBook = useCallback(async (book: Book) => {
    perf.mark('waterfall-tap');
    await openBook(book);
    router.push({
      pathname: '/reader',
      params: { bookId: book.id },
    });
  }, [openBook, router]);

  const handleImport = async () => {
    setIsImporting(true);
    try {
      const imported = await importItem();
      if (imported?.book) {
        setToastMessage(`"${imported.book.title}" added to your library`);
        await handleOpenBook(imported.book);
      } else if (imported?.archive) {
        setToastMessage(
          `Archive folder "${imported.archive.name}" added (${imported.archive.supportedBookCount} books inside)`
        );
      }
    } finally {
      setIsImporting(false);
    }
  };

    const handleToggleFavorite = useCallback(async (book: Book) => {
      await toggleFavorite(book.id);
      setToastAction(null);
      setToastMessage(
        book.isFavorite ? 'Removed from favorites' : 'Added to favorites'
      );
    }, [toggleFavorite]);

    const handleToggleFinished = useCallback(async (book: Book) => {
      const outcome = await toggleFinished(book.id);
      if (!outcome) return;
      setSelectedBook((prev) => (prev?.id === book.id ? outcome.updated : prev));
      const markedFinished = Boolean(outcome.updated.finishedAt) || outcome.updated.progress >= 100;
      setToastAction({
        label: 'Undo',
        onPress: () => {
          void restoreFinishedSnapshot(book.id, {
            progress: outcome.previousProgress,
            finishedAt: outcome.previousFinishedAt,
            lastReadDate: outcome.previousLastReadDate,
          }).then((reverted) => {
            if (reverted) {
              setSelectedBook((prev) => (prev?.id === book.id ? reverted : prev));
            }
          });
        },
      });
      setToastMessage(
        markedFinished
          ? `Marked "${book.title}" as finished`
          : `Marked "${book.title}" as unread`
      );
    }, [toggleFinished, restoreFinishedSnapshot]);

    const handleSaveBookMetadata = useCallback(async (updatedBook: Book) => {
      try {
        const meta = (updatedBook.metadata || {}) as Record<string, unknown>;
        const existingOverrides = ((meta.metadataOverrides as Record<string, boolean>) || {});
        const taggedBook: Book = {
          ...updatedBook,
          metadata: {
            ...meta,
            isMetadataEdited: true,
            metadataOverrides: {
              ...existingOverrides,
              title: true,
              author: true,
              description: true,
              publisher: true,
              series: true,
              seriesIndex: true,
              tags: true,
            },
          },
        };
        await updateBook(taggedBook);
        setSelectedBook(taggedBook);
        setToastMessage('Book details saved');
      } catch {
        setToastMessage('Book details could not be saved');
        throw new Error('Book details could not be saved');
      }
    }, [updateBook]);

    const handleChangeBookCover = useCallback(async (book: Book) => {
      try {
        const result = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true, base64: false });
        if (result.canceled || !result.assets?.[0]) return;
        const asset = result.assets[0];
        const fileInfo = await FileSystem.getInfoAsync(asset.uri);
        const size = asset.size || ('size' in fileInfo ? fileInfo.size : undefined) || 0;
        if (size > 8 * 1024 * 1024) {
          setToastMessage('Cover images must be smaller than 8 MB');
          return;
        }
        const mimeExtension: Record<string, string> = {
          'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
        };
        const extension = mimeExtension[asset.mimeType || ''] || asset.name.split('.').pop()?.toLowerCase();
        if (!extension || !['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
          setToastMessage('Choose a JPG, PNG, or WebP image');
          return;
        }
        const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
        const coverUrl = await fileStorage.saveCoverImage(`${book.id}-custom-${Date.now()}`, base64, extension === 'jpeg' ? 'jpg' : extension);
        if (!coverUrl) throw new Error('Cover image could not be saved');
        const thumbnailUrl = await ThumbnailService.generateThumbnail(coverUrl);
        const prevMeta = (book.metadata || {}) as Record<string, unknown>;
        const prevOverrides = ((prevMeta.metadataOverrides as Record<string, boolean>) || {});
        const updatedBook: Book = {
          ...book,
          coverUrl,
          thumbnailUrl: thumbnailUrl || coverUrl,
          metadata: {
            ...prevMeta,
            isMetadataEdited: true,
            metadataOverrides: { ...prevOverrides, cover: true },
          },
        };
        await updateBook(updatedBook);
        await fileStorage.deleteCoverImage(book.coverUrl, book.thumbnailUrl);
        setSelectedBook(updatedBook);
        setToastMessage('Cover image updated');
      } catch {
        setToastMessage('Cover image could not be updated');
      }
    }, [updateBook]);

    const handleUpdateBookTags = useCallback(async (book: Book, nextTags: string[]) => {
      try {
        const meta = (book.metadata || {}) as Record<string, unknown>;
        const existingOverrides = ((meta.metadataOverrides as Record<string, boolean>) || {});
        const cleanTags = [...new Set(nextTags.map((t) => t.trim()).filter(Boolean))].slice(0, 50);
        const updatedBook: Book = {
          ...book,
          metadata: {
            ...meta,
            tags: cleanTags,
            isMetadataEdited: true,
            metadataOverrides: { ...existingOverrides, tags: true },
          },
        };
        await updateBook(updatedBook);
        setSelectedBook(updatedBook);
        setToastMessage('Tags updated');
      } catch {
        setToastMessage('Tags could not be updated');
      }
    }, [updateBook]);

    const handleRemoveBookCover = useCallback(async (book: Book) => {
      try {
        const prevMeta = (book.metadata || {}) as Record<string, unknown>;
        const prevOverrides = ((prevMeta.metadataOverrides as Record<string, boolean>) || {});
        const updatedBook: Book = {
          ...book,
          coverUrl: undefined,
          thumbnailUrl: undefined,
          metadata: {
            ...prevMeta,
            isMetadataEdited: true,
            metadataOverrides: { ...prevOverrides, cover: true },
          },
        };
        await updateBook(updatedBook);
        await fileStorage.deleteCoverImage(book.coverUrl, book.thumbnailUrl);
        setSelectedBook(updatedBook);
        setToastMessage('Cover image removed');
      } catch {
        setToastMessage('Cover image could not be removed');
      }
    }, [updateBook]);

    const handleConfirmDelete = async () => {
      if (bookToDelete) {
        const title = bookToDelete.title;
        await deleteBook(bookToDelete.id);
        setBookToDelete(null);
        setToastMessage(`"${title}" removed from library`);
      }
    };

    const handleToggleCollection = async (collectionId: string, bookId: string) => {
      const coll = collections.find((c) => c.id === collectionId);
      if (!coll) return;
      if (coll.bookIds.includes(bookId)) {
        await removeBookFromCollection(bookId, collectionId);
      } else {
        await addBookToCollection(bookId, collectionId);
      }
      // Refresh selected book state
      const updated = books.find((b) => b.id === bookId);
      if (updated) setSelectedBook(updated);
    };

    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const windowLayout = classifyLayout({ width: windowWidth, height: windowHeight });
    const isTablet = windowLayout !== 'compact';
    const isCompactLayout = windowLayout === 'compact';
    const gridColumns = useMemo(() => {
      return getLibraryGridColumns(windowLayout, viewMode);
    }, [viewMode, windowLayout]);

    const availableCardWidth = isTablet ? windowWidth - 84 : windowWidth;

    const renderBookItem = useCallback(
      ({ item }: { item: Book }) => (
        <BookCard
          book={item}
          viewMode={viewMode}
          columnsCount={gridColumns}
          availableWidth={availableCardWidth}
          onPress={() => handleOpenBook(item)}
          onLongPress={() => {
            setSelectedBook(item);
            setIsContextSheetVisible(true);
          }}
          onToggleFavorite={() => void handleToggleFavorite(item)}
        />
      ),
      [viewMode, gridColumns, availableCardWidth, handleOpenBook, handleToggleFavorite]
    );

    const activeSortLabel = LIBRARY_SORT_OPTIONS.find((option) => option.id === sortCriterion)?.label || 'Recently read';

    const readingCount = useMemo(
      () => books.filter((b) => !b.finishedAt && b.progress > 0 && b.progress < 100).length,
      [books]
    );
    const finishedCount = useMemo(
      () => books.filter((b) => Boolean(b.finishedAt) || b.progress >= 100).length,
      [books]
    );
    const continueBooks = useMemo(
      () => books
        .filter((book) =>
          book.availability === 'available'
          && !book.isArchiveEntry
          && Number(book.lastReadDate) > 0
          && !book.finishedAt
          && book.progress < 100
        )
        .sort((a, b) => (b.lastReadDate || 0) - (a.lastReadDate || 0))
        .slice(0, 2),
      [books]
    );
    const [failedContinueCovers, setFailedContinueCovers] = useState<Record<string, boolean>>({});
    const libraryGreeting = useLibraryGreeting({ books, enabled: isLibraryLoaded });
    const favoritesCount = useMemo(
      () => books.filter((b) => b.isFavorite).length,
      [books]
    );
    const availableTags = useMemo(() => {
      const set = new Set<string>();
      for (const b of books) {
        if (Array.isArray(b.metadata?.tags)) {
          for (const raw of b.metadata.tags) {
            const cleaned = String(raw || '').trim();
            if (cleaned) set.add(cleaned);
          }
        }
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [books]);
    const seriesGroups = useMemo(() => {
      if (!groupBySeries) return [];
      const groups = new Map<string, Book[]>();
      const standalone: Book[] = [];
      for (const b of filteredBooks) {
        const s = typeof b.metadata?.series === 'string' ? b.metadata.series.trim() : '';
        if (!s) standalone.push(b);
        else {
          const list = groups.get(s) || [];
          list.push(b);
          groups.set(s, list);
        }
      }
      const ordered = Array.from(groups.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([title, items]) => ({
          title,
          items: items.slice().sort((a, b) => {
            const ai = Number(a.metadata?.seriesIndex ?? a.metadata?.seriesNumber ?? Number.POSITIVE_INFINITY);
            const bi = Number(b.metadata?.seriesIndex ?? b.metadata?.seriesNumber ?? Number.POSITIVE_INFINITY);
            return ai - bi || a.title.localeCompare(b.title);
          }),
        }));
      if (standalone.length > 0) ordered.push({ title: 'Standalone', items: standalone });
      return ordered;
    }, [groupBySeries, filteredBooks]);

    // Filter tabs with persisted status and favorite counts.
    const filterChips: { id: FilterType; label: string; count: number }[] = [
      { id: 'all', label: 'All', count: books.length },
      { id: 'reading', label: 'Reading', count: readingCount },
      { id: 'favorites', label: 'Favorites', count: favoritesCount },
      { id: 'finished', label: 'Finished', count: finishedCount },
    ];

    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        {/* Lirune Header */}
        <View style={[styles.header, isCompactLayout && styles.headerCompact, { borderBottomColor: colors.borderSubtle }]}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerLeft}>
              <LiruneNavButton />
              <Text
                style={[styles.appTitle, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                Lirune
              </Text>
            </View>

            <View style={styles.headerActions}>
              {/* Import Button */}
              <TouchableOpacity
                style={[styles.importButton, { backgroundColor: colors.accent }]}
                onPress={handleImport}
                disabled={isImporting}
                accessibilityRole="button"
                accessibilityLabel="Import book"
                activeOpacity={0.8}
              >
                {isImporting ? (
                  <ActivityIndicator size="small" color={colors.accentForeground} />
                ) : (
                  <>
                    <Ionicons name="add" size={18} color={colors.accentForeground} />
                    <Text style={[styles.importButtonText, { color: colors.accentForeground }]}>
                      Import
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {/* View Mode Toggle (Grid -> List -> Compact) */}
              <TouchableOpacity
                style={[styles.headerIconButton, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setViewMode(viewMode === 'grid' ? 'list' : viewMode === 'list' ? 'compact' : 'grid')}
                accessibilityRole="button"
                accessibilityLabel={`Current view: ${viewMode}. Tap to change.`}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={viewMode === 'grid' ? 'grid-outline' : viewMode === 'list' ? 'list-outline' : 'menu-outline'}
                  size={18}
                  color={colors.text}
                />
              </TouchableOpacity>

              {/* Toolbar Info Button */}
              <TouchableOpacity
                style={[styles.headerIconButton, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setIsInfoModalVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="About Lirune Reader"
                activeOpacity={0.7}
              >
                <Ionicons name="information-circle-outline" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          {isCompactLayout && (
            <View style={styles.compactGreeting}>
              <LibraryGreetingHeader
                title={libraryGreeting}
              />
            </View>
          )}
        </View>

        {!isCompactLayout && (
          <View style={styles.tabletGreetingRow}>
            <LibraryGreetingHeader title={libraryGreeting} align="left" />
          </View>
        )}

        {books.length > 0 && (
          <View style={!isCompactLayout ? styles.tabletSearchControlsRow : undefined}>
            <View
              style={[
                styles.searchBox,
                !isCompactLayout && styles.tabletSearchBox,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle },
              ]}
            >
              <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search title, author, or format"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Search library"
                returnKeyType="search"
                style={[styles.searchInput, { color: colors.text }]}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Status filters + inline Sort button */}
        <View style={styles.filterSortRow}>
          <LibraryCategoryPills
            options={filterChips}
            selectedId={filter}
            onSelect={setFilter}
          />
          <TouchableOpacity
            style={[
              styles.inlineSortButton,
              { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
            ]}
            onPress={() => setIsSortSheetVisible(true)}
            hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${activeSortLabel}, ${sortDirection === 'asc' ? 'ascending' : 'descending'}`}
          >
            <Ionicons name="swap-vertical-outline" size={14} color={colors.textSecondary} />
            <Text numberOfLines={1} style={[styles.inlineSortText, { color: colors.text }]}>
              Sort
            </Text>
            <Ionicons name={sortDirection === 'asc' ? 'arrow-up' : 'arrow-down'} size={12} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Collection Filter row (if collections exist) */}
        {collections.length > 0 && (
          <View style={styles.collectionsRow}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScrollContent}
            >
              <TouchableOpacity
                style={[
                  styles.collectionPill,
                  {
                    backgroundColor:
                      selectedCollectionId === 'all'
                        ? colors.accentSoft
                        : colors.surfaceElevated,
                    borderColor:
                      selectedCollectionId === 'all'
                        ? colors.accent
                        : colors.borderSubtle,
                  },
                ]}
                onPress={() => setSelectedCollectionId('all')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.collectionPillText,
                    {
                      color:
                        selectedCollectionId === 'all'
                          ? colors.text
                          : colors.textSecondary,
                      fontWeight: selectedCollectionId === 'all' ? '700' : '500',
                    },
                  ]}
                >
                  All Collections
                </Text>
              </TouchableOpacity>

              {collections.map((coll) => {
                const isSelected = selectedCollectionId === coll.id;
                return (
                  <TouchableOpacity
                    key={coll.id}
                    style={[
                      styles.collectionPill,
                      {
                        backgroundColor: isSelected
                          ? colors.accentSoft
                          : colors.surfaceElevated,
                        borderColor: isSelected ? colors.accent : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => setSelectedCollectionId(coll.id)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.collDot,
                        { backgroundColor: coll.color || colors.accentAlternative },
                      ]}
                    />
                    <Text
                      style={[
                        styles.collectionPillText,
                        {
                          color: isSelected ? colors.text : colors.textSecondary,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      {coll.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {availableTags.length > 0 && (
          <View style={styles.collectionsRow}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScrollContent}
            >
              <TouchableOpacity
                style={[
                  styles.collectionPill,
                  {
                    backgroundColor: !selectedTag ? colors.accentSoft : colors.surfaceElevated,
                    borderColor: !selectedTag ? colors.accent : colors.borderSubtle,
                  },
                ]}
                onPress={() => setSelectedTag(null)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.collectionPillText,
                    { color: !selectedTag ? colors.text : colors.textSecondary, fontWeight: !selectedTag ? '700' : '500' },
                  ]}
                >
                  All Tags
                </Text>
              </TouchableOpacity>
              {availableTags.map((tag) => {
                const isSelected = selectedTag === tag;
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[
                      styles.collectionPill,
                      {
                        backgroundColor: isSelected ? colors.accentSoft : colors.surfaceElevated,
                        borderColor: isSelected ? colors.accent : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => setSelectedTag(isSelected ? null : tag)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="pricetag-outline" size={12} color={isSelected ? colors.accent : colors.textMuted} style={{ marginRight: 4 }} />
                    <Text
                      style={[
                        styles.collectionPillText,
                        { color: isSelected ? colors.text : colors.textSecondary, fontWeight: isSelected ? '700' : '500' },
                      ]}
                    >
                      {tag}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {continueBooks.length > 0 && (
          <View style={styles.continueSection}>
            <View style={styles.continueHeadingWrap}>
              <Text style={[styles.continueKicker, { color: colors.textSecondary }]}>
                Continue reading
              </Text>
              <LiruneHeadingDivider color={colors.accent} testID="divider-continue-reading" />
            </View>
            <View style={styles.continueGrid}>
              {continueBooks.map((item) => {
                const coverUri = getStoredCoverUri(item);
                const coverFailed = Boolean(failedContinueCovers[item.id]);
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.continueCard, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}
                    onPress={() => void handleOpenBook(item)}
                    activeOpacity={0.82}
                    accessibilityRole="button"
                    accessibilityLabel={`Continue reading ${item.title}, by ${item.author || 'Unknown author'}, ${Math.round(item.progress)} percent complete`}
                  >
                    <View style={[styles.continueCover, { backgroundColor: colors.surfaceElevated }]}>
                      {coverUri && !coverFailed ? (
                        <Image
                          source={{ uri: coverUri }}
                          style={styles.continueCoverImage}
                          resizeMode="cover"
                          onError={() => setFailedContinueCovers((prev) => ({ ...prev, [item.id]: true }))}
                          accessible={false}
                        />
                      ) : (
                        <Ionicons name="book-outline" size={22} color={colors.accent} />
                      )}
                    </View>
                    <View style={styles.continueInfo}>
                      <Text style={[styles.continueTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
                      <Text style={[styles.continueAuthor, { color: colors.textSecondary }]} numberOfLines={1}>{item.author || 'Unknown author'}</Text>
                      <View style={styles.continueProgressRow}>
                        <View style={[styles.continueProgressTrack, { backgroundColor: colors.borderSubtle }]}>
                          <View style={[styles.continueProgressFill, { width: `${Math.max(0, Math.min(100, item.progress))}%`, backgroundColor: colors.accent }]} />
                        </View>
                        <Text style={[styles.continueProgressText, { color: colors.textSecondary }]}>{Math.round(item.progress)}%</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Book List / Grid / Empty States */}
        {(!isLibraryLoaded || isLoading) && books.length === 0 && archives.length === 0 ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : filteredBooks.length === 0 && filteredArchives.length === 0 ? (
          books.length === 0 && archives.length === 0 ? (
            <EmptyLibraryState
              onImport={handleImport}
              onOpenGuide={() => setIsWelcomeGuideVisible(true)}
            />
          ) : filter === 'favorites' ? (
            <EmptyFavoritesState />
          ) : selectedCollectionId !== 'all' ? (
            <EmptyCollectionsFilterState />
          ) : (
            <View style={styles.emptyCentered}>
              <Ionicons name="filter-outline" size={48} color={colors.textMuted} />
              <Text style={[styles.emptyFilteredTitle, { color: colors.text }]}>
                No books match this filter
              </Text>
              <TouchableOpacity
                style={[styles.clearFilterBtn, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => {
                  setFilter('all');
                  setSelectedCollectionId('all');
                }}
              >
                <Text style={[styles.clearFilterText, { color: colors.accent }]}>
                  Show All Books
                </Text>
              </TouchableOpacity>
            </View>
          )
        ) : (
          <>
            <View style={styles.tabletLibraryHeader}>
              <View style={styles.libraryHeaderBar}>
                <View style={styles.libraryTitleRow}>
                  <Text style={[styles.tabletSectionTitle, { color: colors.text }]}>My Library</Text>
                  <Text style={[styles.tabletBookCount, { color: colors.textSecondary }]}>
                    {books.length} {books.length === 1 ? 'book' : 'books'}
                  </Text>
                </View>
              </View>
              <LiruneHeadingDivider color={colors.accent} testID="divider-my-library" />
            </View>
            {groupBySeries ? (
              <FlatList
                data={seriesGroups}
                key="grouped_series"
                numColumns={1}
                keyExtractor={(group) => group.title}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                  <RefreshControl
                    refreshing={isLoading}
                    onRefresh={loadLibrary}
                    tintColor={colors.accent}
                  />
                }
                renderItem={({ item: group }) => (
                  <View style={styles.seriesGroupContainer}>
                    <View style={[styles.seriesGroupHeader, { borderBottomColor: colors.borderSubtle }]}>
                      <Text style={[styles.seriesGroupTitle, { color: colors.text }]}>{group.title}</Text>
                      <Text style={[styles.seriesGroupCount, { color: colors.textSecondary }]}>
                        {group.items.length} {group.items.length === 1 ? 'book' : 'books'}
                      </Text>
                    </View>
                    <View style={viewMode === 'grid' ? styles.seriesGridRow : undefined}>
                      {group.items.map((book) => (
                        <React.Fragment key={book.id}>
                          {renderBookItem({ item: book })}
                        </React.Fragment>
                      ))}
                    </View>
                  </View>
                )}
              />
            ) : (
            <FlatList
              data={filteredBooks}
              key={viewMode === 'grid' ? `grid_${gridColumns}_cols` : `single_col_${viewMode}`}
              numColumns={gridColumns}
              keyExtractor={(item) => item.id}
              columnWrapperStyle={viewMode === 'grid' ? styles.gridRow : undefined}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              initialNumToRender={8}
              maxToRenderPerBatch={6}
              windowSize={5}
              removeClippedSubviews={true}
              refreshControl={
                <RefreshControl
                  refreshing={isLoading}
                  onRefresh={loadLibrary}
                  tintColor={colors.accent}
                />
              }
              renderItem={renderBookItem}
              ListHeaderComponent={
                filteredArchives.length > 0 ? (
                  <View style={styles.archiveSection}>
                    {filteredArchives.map((arch) => (
                      <TouchableOpacity
                        key={arch.id}
                        style={[
                          styles.archiveFolderCard,
                          { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                        ]}
                        onPress={() => setActiveArchive(arch)}
                        onLongPress={() => setArchiveToDelete(arch)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open archive folder ${arch.name}, ${arch.supportedBookCount} books inside`}
                      >
                        <View style={[styles.archiveFolderIconWrap, { backgroundColor: colors.accentSoft }]}>
                          <Ionicons name="folder-open" size={24} color={colors.accent} />
                        </View>
                        <View style={styles.archiveFolderInfo}>
                          <Text style={[styles.archiveFolderName, { color: colors.text }]} numberOfLines={1}>
                            {arch.name}
                          </Text>
                          <Text style={[styles.archiveFolderMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                            {arch.supportedBookCount} book{arch.supportedBookCount === 1 ? '' : 's'} inside · {arch.format.toUpperCase()} Folder
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.archiveFolderDeleteBtn}
                          onPress={() => setArchiveToDelete(arch)}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove archive folder ${arch.name}`}
                        >
                          <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : undefined
              }
            />
            )}
          </>
        )}

        {/* Book Context Sheet (Long Press) */}
        <Modal
          visible={isSortSheetVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setIsSortSheetVisible(false)}
        >
          <View style={styles.sortModalBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setIsSortSheetVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Close sorting options"
            />
            <View style={[styles.sortModalSheet, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
              <View style={styles.sortModalHeader}>
                <Text style={[styles.sortModalTitle, { color: colors.text }]}>Sort books</Text>
                <TouchableOpacity
                  onPress={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
                  accessibilityRole="button"
                  accessibilityLabel={`Sort ${sortDirection === 'asc' ? 'descending' : 'ascending'}`}
                  style={[styles.sortDirectionButton, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}
                >
                  <Ionicons name={sortDirection === 'asc' ? 'arrow-up' : 'arrow-down'} size={15} color={colors.textSecondary} />
                  <Text style={[styles.libraryControlText, { color: colors.text }]}>
                    {sortDirection === 'asc' ? 'Ascending' : 'Descending'}
                  </Text>
                </TouchableOpacity>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                <TouchableOpacity
                  style={[styles.sortOption, { borderBottomColor: colors.borderSubtle }]}
                  onPress={() => {
                    setGroupBySeries(!groupBySeries);
                    setIsSortSheetVisible(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: groupBySeries }}
                  accessibilityLabel={`Group by series${groupBySeries ? ', enabled' : ''}`}
                >
                  <Text style={[styles.libraryControlText, { color: groupBySeries ? colors.accent : colors.text }]}>
                    Group by series
                  </Text>
                  <Ionicons
                    name={groupBySeries ? 'checkbox' : 'square-outline'}
                    size={19}
                    color={groupBySeries ? colors.accent : colors.textSecondary}
                  />
                </TouchableOpacity>
                {LIBRARY_SORT_OPTIONS.map((option) => {
                  const selected = sortCriterion === option.id;
                  return (
                    <TouchableOpacity
                      key={option.id}
                      style={[styles.sortOption, { borderBottomColor: colors.borderSubtle }]}
                      onPress={() => {
                        setSortCriterion(option.id);
                        setIsSortSheetVisible(false);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`Sort by ${option.label}${selected ? ', selected' : ''}`}
                    >
                      <Text style={[styles.libraryControlText, { color: selected ? colors.accent : colors.text }]}>
                        {option.label}
                      </Text>
                      {selected && <Ionicons name="checkmark" size={18} color={colors.accent} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>

        <BookContextSheet
          visible={isContextSheetVisible}
          book={selectedBook}
          onClose={() => setIsContextSheetVisible(false)}
          onOpen={(b) => handleOpenBook(b)}
          onToggleFavorite={(b) => handleToggleFavorite(b)}
          onToggleFinished={(b) => handleToggleFinished(b)}
          onAddToCollection={(b) => {
            setSelectedBook(b);
            setIsCollectionModalVisible(true);
          }}
          onViewDetails={(b) => {
            setSelectedBook(b);
            setIsDetailsModalVisible(true);
          }}
          onDelete={(b) => setBookToDelete(b)}
        />

        {/* Book Details Modal */}
        <BookDetailsModal
          visible={isDetailsModalVisible}
          book={selectedBook}
          onClose={() => setIsDetailsModalVisible(false)}
          onRead={(b) => handleOpenBook(b)}
          onToggleFavorite={(b) => handleToggleFavorite(b)}
          onToggleFinished={(b) => handleToggleFinished(b)}
          onDelete={(b) => setBookToDelete(b)}
          onSaveMetadata={handleSaveBookMetadata}
          onChangeCover={handleChangeBookCover}
          onRemoveCover={handleRemoveBookCover}
          onUpdateTags={handleUpdateBookTags}
        />

        {/* Collection Assignment Modal */}
        <AddToCollectionModal
          visible={isCollectionModalVisible}
          book={selectedBook}
          collections={collections}
          onClose={() => setIsCollectionModalVisible(false)}
          onToggleBookInCollection={handleToggleCollection}
          onCreateCollection={async (name) => {
            await createCollection(name);
          }}
        />

        {/* Delete Confirmation Themed Dialog */}
        <LiruneDialog
          visible={!!bookToDelete}
          title="Remove Book"
          message={`Are you sure you want to remove "${bookToDelete?.title}" from your library? The book file will be deleted from your device.`}
          icon="trash-outline"
          confirmText="Remove"
          cancelText="Cancel"
          isDestructive={true}
          onConfirm={handleConfirmDelete}
          onCancel={() => setBookToDelete(null)}
        />

        {/* Error Themed Dialog */}
        <LiruneDialog
          visible={!!error}
          title="Notice"
          message={error || ''}
          icon="alert-circle-outline"
          confirmText="OK"
          onConfirm={clearError}
        />

        {/* First-Launch Welcome Guide Modal */}
        <WelcomeGuideModal
          visible={isWelcomeGuideVisible}
          onDismiss={async () => {
            setIsWelcomeGuideVisible(false);
            await setHasCompletedWelcome(true);
            // Chain into storage permission prompt
            if (!hasSeenPermissionPrompt) {
              setIsPermissionModalVisible(true);
            }
          }}
        />

        {/* Storage Permission Modal — shown after intro OR immediately if intro was skipped */}
        <StoragePermissionModal
          visible={isPermissionModalVisible}
          onComplete={async (granted) => {
            setIsPermissionModalVisible(false);
            await setHasSeenPermissionPrompt(true);
            if (granted) {
              // Launch system permission settings
              const { nativeStorage } = await import('@/services/storage/NativeStorageBridge');
              await nativeStorage.requestAllFilesAccess();
            }
          }}
        />

        {/* Subtle Themed Feedback Toast */}
        <LiruneToast
          visible={!!toastMessage}
          message={toastMessage || ''}
          actionLabel={toastAction?.label}
          onAction={toastAction?.onPress}
          duration={toastAction ? 5000 : 3000}
          onDismiss={() => {
            setToastMessage(null);
            setToastAction(null);
          }}
        />

        {/* Import Queue Floating Pill */}
        <ImportQueuePill />

        {/* Virtual Archive Folder Browser */}
        <ArchiveFolderModal
          visible={!!activeArchive}
          archive={activeArchive}
          onClose={() => setActiveArchive(null)}
          onOpenEntryBook={(virtualBook) => handleOpenBook(virtualBook)}
          onImportedEntryToLibrary={(book) => {
            void loadLibrary({ force: true, silent: true });
            setToastMessage(`"${book.title}" imported to Library`);
          }}
        />

        {/* Delete Archive Confirmation */}
        <LiruneDialog
          visible={!!archiveToDelete}
          title="Remove Archive Folder"
          message={`Remove "${archiveToDelete?.name}" from your library? Reading progress inside this archive will be removed too.`}
          icon="folder-outline"
          confirmText="Remove"
          cancelText="Cancel"
          isDestructive={true}
          onConfirm={async () => {
            if (archiveToDelete) {
              await deleteArchive(archiveToDelete.id);
              setToastMessage('Archive folder removed');
            }
            setArchiveToDelete(null);
          }}
          onCancel={() => setArchiveToDelete(null)}
        />

        {/* Toolbar Info Modal */}
        <Modal
          visible={isInfoModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsInfoModalVisible(false)}
        >
          <Pressable style={styles.infoModalBackdrop} onPress={() => setIsInfoModalVisible(false)}>
            <Pressable
              style={[styles.infoModalCard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
              onPress={() => { }}
            >
              <View style={styles.infoModalHead}>
                <View style={[styles.infoModalIconOrb, { backgroundColor: colors.surfaceElevated }]}>
                  <Image source={require('../../assets/icon.png')} style={{ width: 36, height: 36, borderRadius: 9 }} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.infoModalTitle, { color: colors.text }]}>Lirune Reader</Text>
                  <Text style={[styles.infoModalTagline, { color: colors.textSecondary }]}>A beautiful home for your books.</Text>
                </View>
              </View>
              <View style={[styles.infoModalDivider, { backgroundColor: colors.borderSubtle }]} />
              <View style={styles.infoModalMetaRow}>
                <Text style={[styles.infoModalKey, { color: colors.textMuted }]}>Version</Text>
                <Text style={[styles.infoModalVal, { color: colors.text }]}>
                  {Platform.OS === 'ios' ? '5.1.0' : (Constants.expoConfig?.version ?? '5.1.4')}
                </Text>
              </View>
              <View style={styles.infoModalMetaRow}>
                <Text style={[styles.infoModalKey, { color: colors.textMuted }]}>Created by</Text>
                <Text style={[styles.infoModalVal, { color: colors.text }]}>Vasanth Gajavelly</Text>
              </View>
              <View style={styles.infoModalMetaRow}>
                <Text style={[styles.infoModalKey, { color: colors.textMuted }]}>Website</Text>
                <TouchableOpacity onPress={() => { void Linking.openURL('https://lirune-reader.web.app').catch(() => { }); }} accessibilityRole="link">
                  <Text style={[styles.infoModalLink, { color: colors.accent }]}>Lirune Dev ↗</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.infoModalMetaRow}>
                <Text style={[styles.infoModalKey, { color: colors.textMuted }]}>Licence</Text>
                <Text style={[styles.infoModalVal, { color: colors.text }]}>GNU GPL v3.0</Text>
              </View>
              <View style={styles.infoModalActions}>
                <TouchableOpacity
                  style={[styles.infoModalBtn, { backgroundColor: colors.accent }]}
                  onPress={() => {
                    setIsInfoModalVisible(false);
                    router.push('/about');
                  }}
                >
                  <Text style={{ color: colors.accentForeground, fontWeight: '700', fontSize: 13 }}>Full About</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.infoModalBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle, borderWidth: 1 }]}
                  onPress={() => setIsInfoModalVisible(false)}
                >
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Close</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    );
  }

const styles = StyleSheet.create({
    safeArea: {
      flex: 1,
    },
    header: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    headerCompact: {
      gap: 8,
    },
    headerTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    compactGreeting: {
      paddingTop: 4,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
      minWidth: 0,
    },
    continueSection: {
      marginTop: Spacing.sm,
      marginBottom: 4,
    },
    continueGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: Spacing.md,
    },
    continueCard: {
      flexGrow: 1,
      flexBasis: 280,
      minHeight: 88,
      borderWidth: 1,
      borderRadius: BorderRadius.xl,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.md,
      padding: Spacing.md,
    },
    continueCover: {
      width: 52,
      height: 72,
      borderRadius: BorderRadius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      flexShrink: 0,
    },
    continueCoverImage: {
      width: '100%',
      height: '100%',
    },
    continueInfo: {
      flex: 1,
      minWidth: 0,
    },
    continueHeadingWrap: {
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    continueKicker: {
      ...Typography.labelSmall,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    continueTitle: {
      marginTop: 2,
      ...Typography.titleSmall,
      fontWeight: '800',
    },
    continueAuthor: {
      ...Typography.bodySmall,
      marginTop: 1,
    },
    continueProgressRow: {
      marginTop: Spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    continueProgressTrack: {
      flex: 1,
      height: 4,
      borderRadius: 2,
      overflow: 'hidden',
    },
    continueProgressFill: {
      height: 4,
      borderRadius: 2,
    },
    continueProgressText: {
      width: 32,
      textAlign: 'right',
      fontSize: 10,
    },
    brandTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    logoIconSmall: {
      width: 22,
      height: 22,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    appTitle: {
      fontSize: 18,
      fontWeight: '700',
      letterSpacing: -0.3,
      flexShrink: 1,
    },
    bookCountSubtitle: {
      fontSize: 11,
      marginTop: 1,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerIconButton: {
      width: 44,
      height: 44,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    importButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      minHeight: 44,
      borderRadius: 11,
      gap: 4,
    },
    importButtonText: {
      fontSize: 13,
      fontWeight: '700',
    },
    tabletGreetingRow: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 6,
    },
    tabletLibraryHeader: {
      flexDirection: 'column',
      alignItems: 'stretch',
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 6,
    },
    libraryHeaderBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
    },
    filterSortRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 8,
    },
    inlineSortButton: {
      height: 38,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 11,
      borderWidth: 1,
      borderRadius: 999,
      flexShrink: 0,
    },
    inlineSortText: {
      fontSize: 12,
      fontWeight: '600',
    },
    libraryTitleRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 10,
      flexShrink: 1,
    },
    tabletSectionTitle: {
      ...Typography.titleMedium,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    tabletBookCount: {
      fontSize: 13,
      fontWeight: '500',
    },
    tabletSearchControlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingHorizontal: 16,
      paddingTop: 4,
      paddingBottom: 6,
    },
    searchBox: {
      marginHorizontal: 16,
      marginTop: 10,
      minHeight: 42,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderRadius: 12,
    },
    tabletSearchBox: {
      flex: 1,
      maxWidth: 480,
      marginHorizontal: 0,
      marginTop: 0,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 8,
      fontSize: 14,
    },
    libraryControlText: {
      flexShrink: 1,
      fontSize: 12,
      fontWeight: '600',
    },
    sortModalBackdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.48)',
    },
    sortModalSheet: {
      maxHeight: '75%',
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 28,
    },
    sortModalHeader: {
      gap: 12,
      paddingBottom: 10,
    },
    sortModalTitle: {
      fontSize: 18,
      fontWeight: '700',
    },
    sortDirectionButton: {
      alignSelf: 'flex-start',
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderRadius: 10,
    },
    sortOption: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    collectionsRow: {
      paddingBottom: 8,
    },
    chipsScrollContent: {
      paddingHorizontal: 16,
      gap: 8,
    },
    collectionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 14,
      borderWidth: 1,
      gap: 6,
    },
    collDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    collectionPillText: {
      fontSize: 12,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 36,
    },
    gridRow: {
      justifyContent: 'flex-start',
      gap: 12,
    },
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyCentered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 32,
      gap: 12,
    },
    emptyFilteredTitle: {
      fontSize: 16,
      fontWeight: '600',
      textAlign: 'center',
    },
    clearFilterBtn: {
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderRadius: 12,
      marginTop: 4,
    },
    clearFilterText: {
      fontSize: 13,
      fontWeight: '700',
    },
    infoModalBackdrop: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
      backgroundColor: 'rgba(0,0,0,0.48)',
    },
    infoModalCard: {
      width: '100%',
      maxWidth: 340,
      borderRadius: 18,
      borderWidth: 1,
      padding: 18,
      gap: 10,
    },
    infoModalHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    infoModalIconOrb: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    infoModalTitle: { fontSize: 17, fontWeight: '800' },
    infoModalTagline: { fontSize: 12.5, marginTop: 2 },
    infoModalDivider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
    infoModalMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    infoModalKey: { fontSize: 12.5 },
    infoModalVal: { fontSize: 12.5, fontWeight: '600' },
    infoModalLink: { fontSize: 12.5, fontWeight: '700' },
    infoModalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
    infoModalBtn: {
      flex: 1,
      minHeight: 40,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    archiveSection: {
      gap: 8,
      marginBottom: 12,
    },
    archiveFolderCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      gap: 12,
      minHeight: 68,
    },
    archiveFolderIconWrap: {
      width: 48,
      height: 48,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    archiveFolderInfo: {
      flex: 1,
      minWidth: 0,
    },
    archiveFolderName: {
      fontSize: 15,
      fontWeight: '700',
    },
    archiveFolderMeta: {
      fontSize: 12,
      marginTop: 2,
    },
    archiveFolderDeleteBtn: {
      minWidth: 48,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    seriesGroupContainer: {
      marginBottom: 14,
    },
    seriesGroupHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      paddingBottom: 6,
      marginBottom: 10,
      borderBottomWidth: 1,
    },
    seriesGroupTitle: {
      fontSize: 15,
      fontWeight: '700',
    },
    seriesGroupCount: {
      fontSize: 12,
      fontWeight: '500',
    },
    seriesGridRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
  });
