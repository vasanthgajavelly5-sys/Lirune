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
} from 'react-native';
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
import { Book, FilterType } from '@/models/Book';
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
import {
  buildLibraryListItems,
  getLibraryGroupLabel,
  LIBRARY_SORT_OPTIONS,
} from '@/services/library/grouping';

export default function LibraryScreen() {
  const router = useRouter();
  const { colors, scheme } = useThemeContext();
  const isDark = scheme === 'dark';

  const {
    books,
    collections,
    isLoading,
    error,
    viewMode,
    sortCriterion,
    sortDirection,
    filter,
    selectedCollectionId,
    loadLibrary,
    importBook,
    deleteBook,
    updateBook,
    toggleFavorite,
    setViewMode,
    setFilter,
    setSortCriterion,
    setSortDirection,
    setSelectedCollectionId,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [groupMode, setGroupMode] = useState<'off' | 'format' | 'series'>('off');
  const [isSortSheetVisible, setIsSortSheetVisible] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([]);
  const [bulkTagsText, setBulkTagsText] = useState('');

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

    if (!hasCompletedWelcome && books.length === 0) {
      // Fresh install: show intro first
      setIsWelcomeGuideVisible(true);
    } else if (!hasSeenPermissionPrompt) {
      // Already has books or skipped intro, but never saw permission prompt
      setIsPermissionModalVisible(true);
    }
  }, [isSettingsLoaded, isLibraryLoaded, hasCompletedWelcome, hasSeenPermissionPrompt, books.length]);

  // Filter & Sort books (Simplified to All, Reading, Favorites)
  const filteredBooks = useMemo(() => {
    let result = [...books];

    // 1. Collection filter
    if (selectedCollectionId !== 'all') {
      result = result.filter((b) => b.collectionIds.includes(selectedCollectionId));
    }

    // 2. Status filter — ONLY All, Reading, Favorites
    switch (filter) {
      case 'favorites':
        result = result.filter((b) => b.isFavorite);
        break;
      case 'reading':
        result = result.filter((b) => b.progress > 0 && b.progress < 100);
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
          const aSeries = String(a.metadata?.series || '').toLocaleLowerCase();
          const bSeries = String(b.metadata?.series || '').toLocaleLowerCase();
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
  }, [books, selectedCollectionId, filter, sortCriterion, sortDirection, searchQuery]);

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

  // Actions
  const handleOpenBook = useCallback((book: Book) => {
    perf.mark('waterfall-tap');
    void openBook(book);
    router.push({
      pathname: '/reader',
      params: { bookId: book.id },
    });
  }, [openBook, router]);

  const handleImport = async () => {
    setIsImporting(true);
    try {
      const newBook = await importBook();
      if (newBook) {
        setToastMessage(`"${newBook.title}" added to your library`);
        handleOpenBook(newBook);
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleToggleFavorite = useCallback(async (book: Book) => {
    await toggleFavorite(book.id);
    setToastMessage(
      book.isFavorite ? 'Removed from favorites' : 'Added to favorites'
    );
  }, [toggleFavorite]);

  const handleSaveBookMetadata = useCallback(async (updatedBook: Book) => {
    try {
      await updateBook(updatedBook);
      setSelectedBook(updatedBook);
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
      const updatedBook = { ...book, coverUrl, thumbnailUrl: thumbnailUrl || coverUrl };
      await updateBook(updatedBook);
      await fileStorage.deleteCoverImage(book.coverUrl, book.thumbnailUrl);
      setSelectedBook(updatedBook);
      setToastMessage('Cover image updated');
    } catch {
      setToastMessage('Cover image could not be updated');
    }
  }, [updateBook]);

  const toggleBookSelection = useCallback((bookId: string) => {
    setSelectedBookIds((current) => current.includes(bookId)
      ? current.filter((id) => id !== bookId)
      : [...current, bookId]);
  }, []);

  const handleCardPress = useCallback((book: Book) => {
    if (selectionMode) toggleBookSelection(book.id);
    else handleOpenBook(book);
  }, [selectionMode, toggleBookSelection, handleOpenBook]);

  const handleCardLongPress = useCallback((book: Book) => {
    if (selectionMode) toggleBookSelection(book.id);
    else {
      setSelectedBook(book);
      setIsContextSheetVisible(true);
    }
  }, [selectionMode, toggleBookSelection]);

  const selectedBooks = useMemo(
    () => books.filter((book) => selectedBookIds.includes(book.id)),
    [books, selectedBookIds]
  );

  const handleMarkSelectedFinished = useCallback(async () => {
    try {
      for (const book of selectedBooks) {
        await updateBook({ ...book, progress: 100, currentChapter: 'Finished' });
      }
      setToastMessage(`${selectedBooks.length} books marked finished`);
      setSelectedBookIds([]);
      setSelectionMode(false);
    } catch {
      setToastMessage('Some book progress could not be saved');
    }
  }, [selectedBooks, updateBook]);

  const handleAddTagsToSelected = useCallback(async () => {
    const tagsToAdd = bulkTagsText.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 50);
    if (!tagsToAdd.length || !selectedBooks.length) return;
    try {
      for (const book of selectedBooks) {
        const existing = Array.isArray(book.metadata?.tags) ? book.metadata.tags.map(String) : [];
        const tags = new Map([...existing, ...tagsToAdd].map((tag) => [tag.toLocaleLowerCase(), tag.slice(0, 100)]));
        await updateBook({ ...book, metadata: { ...(book.metadata || {}), tags: [...tags.values()] } });
      }
      setBulkTagsText('');
      setToastMessage(`Tags added to ${selectedBooks.length} books`);
    } catch {
      setToastMessage('Tags could not be saved to every selected book');
    }
  }, [bulkTagsText, selectedBooks, updateBook]);

  const handleConfirmDelete = async () => {
    const ids = pendingDeleteIds.length ? pendingDeleteIds : bookToDelete ? [bookToDelete.id] : [];
    if (ids.length) {
      const title = bookToDelete?.title || 'Selected books';
      for (const id of ids) await deleteBook(id);
      setBookToDelete(null);
      setPendingDeleteIds([]);
      setSelectedBookIds([]);
      setSelectionMode(false);
      setToastMessage(ids.length === 1 ? `"${title}" removed from library` : `${ids.length} books removed from library`);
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
        onPress={() => handleCardPress(item)}
        onLongPress={() => handleCardLongPress(item)}
        onToggleFavorite={() => void handleToggleFavorite(item)}
        isSelected={selectedBookIds.includes(item.id)}
      />
    ),
    [viewMode, gridColumns, availableCardWidth, handleCardPress, handleCardLongPress, handleToggleFavorite, selectedBookIds]
  );

  const listItems = useMemo(() => {
    return buildLibraryListItems(filteredBooks, groupMode);
  }, [filteredBooks, groupMode]);
  const activeSortLabel = LIBRARY_SORT_OPTIONS.find((option) => option.id === sortCriterion)?.label || 'Recently read';

  const readingCount = useMemo(
    () => books.filter((b) => b.progress > 0 && b.progress < 100).length,
    [books]
  );
  const continueBook = useMemo(
    () => books
      .filter((book) => book.availability === 'available' && book.progress > 0 && book.progress < 100)
      .sort((a, b) => (b.lastReadDate || 0) - (a.lastReadDate || 0))[0] || null,
    [books]
  );
  const continueCoverUri = continueBook ? getStoredCoverUri(continueBook) : undefined;
  const [continueCoverFailed, setContinueCoverFailed] = useState(false);
  useEffect(() => {
    setContinueCoverFailed(false);
  }, [continueBook?.id, continueCoverUri]);
  const libraryGreeting = useLibraryGreeting({ books, enabled: isLibraryLoaded });
  const favoritesCount = useMemo(
    () => books.filter((b) => b.isFavorite).length,
    [books]
  );

  // Filter tabs with persisted status and favorite counts.
  const filterChips: { id: FilterType; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: books.length },
    { id: 'reading', label: 'Reading', count: readingCount },
    { id: 'favorites', label: 'Favorites', count: favoritesCount },
  ];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {/* Lirune Header */}
      <View style={[styles.header, isCompactLayout && styles.headerCompact, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerLeft}>
            <LiruneNavButton />
            {!isCompactLayout && (
              <View style={styles.titleBlock}>
                <LibraryGreetingHeader
                  title={libraryGreeting}
                />
              </View>
            )}
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.headerIconButton, { backgroundColor: selectionMode ? colors.accentSoft : colors.surfaceElevated }]}
              onPress={() => {
                setSelectionMode((value) => !value);
                setSelectedBookIds([]);
              }}
              accessibilityRole="button"
              accessibilityLabel={selectionMode ? 'Exit book selection' : 'Select multiple books'}
              accessibilityState={{ selected: selectionMode }}
              activeOpacity={0.7}
            >
              <Ionicons name={selectionMode ? 'checkbox-outline' : 'checkmark-circle-outline'} size={18} color={selectionMode ? colors.accent : colors.text} />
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

      <View style={[styles.searchBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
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

      {/* Status filters */}
      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {filterChips.map((chip) => {
            const isSelected = filter === chip.id;
            return (
              <TouchableOpacity
                key={chip.id}
                style={[
                  styles.filterChip,
                  isSelected
                    ? [
                        styles.filterChipActive,
                        {
                          backgroundColor: colors.accent,
                          borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)',
                          shadowColor: colors.accent,
                        },
                      ]
                    : [
                        styles.filterChipInactive,
                        {
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                          borderColor: colors.borderSubtle,
                        },
                      ],
                ]}
                onPress={() => setFilter(chip.id)}
                activeOpacity={0.75}
              >
                {chip.id === 'favorites' && (
                  <Ionicons
                    name={isSelected ? 'heart' : 'heart-outline'}
                    size={14}
                    color={isSelected ? colors.accentForeground : colors.favorite}
                    style={{ marginRight: 6 }}
                  />
                )}
                {chip.id === 'reading' && (
                  <Ionicons
                    name={isSelected ? 'book' : 'book-outline'}
                    size={13}
                    color={isSelected ? colors.accentForeground : colors.textSecondary}
                    style={{ marginRight: 6 }}
                  />
                )}
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: isSelected ? colors.accentForeground : colors.textSecondary,
                      fontWeight: isSelected ? '700' : '600',
                    },
                  ]}
                >
                  {chip.label}
                </Text>
                <View
                  style={[
                    styles.chipCountBadge,
                    {
                      backgroundColor: isSelected
                        ? isDark ? 'rgba(0, 0, 0, 0.25)' : 'rgba(255, 255, 255, 0.28)'
                        : isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipCountText,
                      {
                        color: isSelected ? colors.accentForeground : colors.textSecondary,
                        fontWeight: isSelected ? '700' : '600',
                      },
                    ]}
                  >
                    {chip.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.libraryControlsRow}>
        <TouchableOpacity
          style={[styles.sortButton, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}
          onPress={() => setIsSortSheetVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={`Sort by ${activeSortLabel}, ${sortDirection === 'asc' ? 'ascending' : 'descending'}`}
        >
          <Ionicons name="swap-vertical-outline" size={15} color={colors.textSecondary} />
          <Text numberOfLines={1} style={[styles.libraryControlText, { color: colors.text }]}>
            Sort: {activeSortLabel}
          </Text>
          <Ionicons name={sortDirection === 'asc' ? 'arrow-up' : 'arrow-down'} size={14} color={colors.textSecondary} />
          <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.groupToggle,
            {
              borderColor: groupMode !== 'off' ? colors.accent : colors.borderSubtle,
              backgroundColor: groupMode !== 'off' ? colors.accentSoft : colors.surfaceElevated,
            },
          ]}
          onPress={() => setGroupMode((value) => value === 'off' ? 'format' : value === 'format' ? 'series' : 'off')}
          accessibilityRole="button"
          accessibilityLabel={`Grouping: ${getLibraryGroupLabel(groupMode)}. Tap to change.`}
        >
          <Ionicons name="albums-outline" size={15} color={colors.textSecondary} />
          <Text numberOfLines={1} style={[styles.libraryControlText, { color: colors.text }]}>
            {getLibraryGroupLabel(groupMode)}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {selectionMode && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.batchActions}>
          <Text style={[styles.batchCount, { color: colors.textSecondary }]}>{selectedBookIds.length} selected</Text>
          <TouchableOpacity style={[styles.batchButton, { borderColor: colors.borderSubtle }]} onPress={() => setSelectedBookIds(selectedBookIds.length === filteredBooks.length ? [] : filteredBooks.map((book) => book.id))}>
            <Text style={{ color: colors.text, fontSize: 12 }}>{selectedBookIds.length === filteredBooks.length ? 'Clear' : 'Select all'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.batchButton, { borderColor: colors.borderSubtle }]} disabled={!selectedBooks.length} onPress={() => {
            setSelectedBook(selectedBooks[0] || null);
            setIsCollectionModalVisible(true);
          }}>
            <Ionicons name="albums-outline" size={15} color={colors.accent} />
            <Text style={{ color: colors.text, fontSize: 12 }}>Collection</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.batchButton, { borderColor: colors.borderSubtle }]} disabled={!selectedBooks.length} onPress={() => void handleMarkSelectedFinished()}>
            <Ionicons name="checkmark-done-outline" size={15} color={colors.accent} />
            <Text style={{ color: colors.text, fontSize: 12 }}>Mark finished</Text>
          </TouchableOpacity>
          <TextInput
            value={bulkTagsText}
            onChangeText={setBulkTagsText}
            placeholder="Add tags"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Tags to add to selected books"
            style={[styles.batchTagInput, { color: colors.text, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}
          />
          <TouchableOpacity style={[styles.batchButton, { borderColor: colors.borderSubtle }]} disabled={!selectedBooks.length || !bulkTagsText.trim()} onPress={() => void handleAddTagsToSelected()}>
            <Ionicons name="pricetag-outline" size={15} color={colors.accent} />
            <Text style={{ color: colors.text, fontSize: 12 }}>Add tags</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.batchButton, { borderColor: colors.error }]} disabled={!selectedBooks.length} onPress={() => {
            setPendingDeleteIds(selectedBooks.map((book) => book.id));
            setBookToDelete(selectedBooks[0] || null);
          }}>
            <Ionicons name="trash-outline" size={15} color={colors.error} />
            <Text style={{ color: colors.error, fontSize: 12 }}>Remove</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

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

      {continueBook && (
        <TouchableOpacity
          style={[styles.continueCard, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}
          onPress={() => void handleOpenBook(continueBook)}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel={`Continue reading ${continueBook.title}, by ${continueBook.author || 'Unknown author'}, ${Math.round(continueBook.progress)} percent complete`}
        >
          <View style={[styles.continueCover, { backgroundColor: colors.surfaceElevated }]}>
            {continueCoverUri && !continueCoverFailed ? (
              <Image
                source={{ uri: continueCoverUri }}
                style={styles.continueCoverImage}
                resizeMode="cover"
                onError={() => setContinueCoverFailed(true)}
                accessible={false}
              />
            ) : (
              <Ionicons name="book-outline" size={22} color={colors.accent} />
            )}
          </View>
          <View style={styles.continueInfo}>
            <Text style={[styles.continueKicker, { color: colors.textSecondary }]}>Continue reading</Text>
            <Text style={[styles.continueTitle, { color: colors.text }]} numberOfLines={1}>{continueBook.title}</Text>
            <Text style={[styles.continueAuthor, { color: colors.textSecondary }]} numberOfLines={1}>{continueBook.author || 'Unknown author'}</Text>
            <View style={styles.continueProgressRow}>
              <View style={[styles.continueProgressTrack, { backgroundColor: colors.borderSubtle }]}>
                <View style={[styles.continueProgressFill, { width: `${Math.max(0, Math.min(100, continueBook.progress))}%`, backgroundColor: colors.accent }]} />
              </View>
              <Text style={[styles.continueProgressText, { color: colors.textSecondary }]}>{Math.round(continueBook.progress)}%</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      )}

      {/* Book List / Grid / Empty States */}
      {(!isLibraryLoaded || isLoading) && books.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : filteredBooks.length === 0 ? (
        books.length === 0 ? (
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
        <FlatList
          data={listItems}
          key={groupMode !== 'off' ? `grouped_by_${groupMode}` : viewMode === 'grid' ? `grid_${gridColumns}_cols` : `single_col_${viewMode}`}
          numColumns={groupMode !== 'off' ? 1 : gridColumns}
          keyExtractor={(item) => item.key}
          columnWrapperStyle={groupMode === 'off' && viewMode === 'grid' ? styles.gridRow : undefined}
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
          renderItem={({ item }) => item.kind === 'header' ? (
            <View style={styles.formatGroupHeader}>
              <Text style={[styles.formatGroupTitle, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
          ) : renderBookItem({ item: item.book })}
        />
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
        onDelete={(b) => setBookToDelete(b)}
        onSaveMetadata={handleSaveBookMetadata}
        onChangeCover={handleChangeBookCover}
      />

      {/* Collection Assignment Modal */}
      <AddToCollectionModal
        visible={isCollectionModalVisible}
        book={selectionMode && selectedBooks.length ? selectedBooks[0] : selectedBook}
        selectedBooks={selectionMode ? selectedBooks : undefined}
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
        message={pendingDeleteIds.length > 1
          ? `Remove ${pendingDeleteIds.length} selected books and their files from this device?`
          : `Are you sure you want to remove "${bookToDelete?.title}" from your library? The book file will be deleted from your device.`}
        icon="trash-outline"
        confirmText="Remove"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={handleConfirmDelete}
        onCancel={() => { setBookToDelete(null); setPendingDeleteIds([]); }}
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
        onDismiss={() => setToastMessage(null)}
      />

      {/* Import Queue Floating Pill */}
      <ImportQueuePill />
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
    gap: 12,
  },
  compactGreeting: {
    paddingTop: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  titleBlock: {
    flex: 1,
  },
  continueCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    minHeight: 96,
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
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 14,
  },
  libraryControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  sortButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 10,
  },
  libraryControlText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  groupToggle: {
    flexShrink: 1,
    paddingHorizontal: 10,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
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
  batchActions: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    alignItems: 'center',
    gap: 8,
  },
  batchCount: { fontSize: 12, fontWeight: '700', marginRight: 2 },
  batchTagInput: { width: 120, minHeight: 32, paddingHorizontal: 9, borderWidth: 1, borderRadius: 10, fontSize: 12 },
  batchButton: {
    minHeight: 32,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  formatGroupHeader: {
    paddingTop: 14,
    paddingBottom: 8,
  },
  formatGroupTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  chipsContainer: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    minHeight: 44,
  },
  filterChipActive: {
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
  },
  filterChipInactive: {
    elevation: 0,
    shadowOpacity: 0,
  },
  filterChipText: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  chipCountBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 9,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCountText: {
    fontSize: 11,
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
});
