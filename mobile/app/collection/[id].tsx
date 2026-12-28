/**
 * Lirune Reader Mobile — Dedicated Collection Detail View
 * Self-contained shelf screen with search, sort, rename, manage books, delete, and direct reading.
 */

import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLibraryStore } from '@/state/libraryStore';
import { useReaderStore } from '@/state/readerStore';
import { useThemeContext } from '@/theme/ThemeContext';
import { Book } from '@/models/Book';
import { getStoredCoverUri } from '@/utils/thumbnailUtils';
import { LiruneDialog } from '@/components/LiruneDialog';
import { CollectionFormModal } from '@/components/collections/CollectionFormModal';
import { CollectionBooksModal } from '@/components/collections/CollectionBooksModal';
import { ScrollEdgeFade } from '@/components/ScrollEdgeFade';
import { useTranslation } from '@/i18n/useTranslation';
import { useScrollShadow } from '@/hooks/useScrollShadow';

type DetailSort = 'recent' | 'title' | 'progress';

export default function CollectionDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { colors } = useThemeContext();
  const { t, tPlural } = useTranslation();
  const { isScrolling, scrollProps } = useScrollShadow();
  const {
    collections,
    books,
    renameCollection,
    deleteCollection,
    addBookToCollection,
    removeBookFromCollection,
    toggleFavorite,
  } = useLibraryStore();
  const { openBook } = useReaderStore();

  const collection = collections.find((c) => c.id === id) ?? null;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<DetailSort>('recent');
  const [isRenaming, setIsRenaming] = useState(false);
  const [isManagingBooks, setIsManagingBooks] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const memberBooks = useMemo(() => {
    if (!collection) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = books.filter(
      (b) =>
        b.collectionIds.includes(collection.id) &&
        (!q || `${b.title} ${b.author} ${b.format}`.toLowerCase().includes(q))
    );
    list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'progress') return b.progress - a.progress;
      return (b.lastReadDate || b.dateAdded) - (a.lastReadDate || a.dateAdded);
    });
    return list;
  }, [books, collection, searchQuery, sortBy]);

  const totalMembers = useMemo(
    () => (collection ? books.filter((b) => b.collectionIds.includes(collection.id)).length : 0),
    [books, collection]
  );

  const handleOpenBook = async (book: Book) => {
    await openBook(book);
    router.push({ pathname: '/reader', params: { bookId: book.id } });
  };

  const handleToggleMembership = async (bookId: string) => {
    if (!collection) return;
    const isMember = books.find((b) => b.id === bookId)?.collectionIds.includes(collection.id);
    if (isMember) await removeBookFromCollection(bookId, collection.id);
    else await addBookToCollection(bookId, collection.id);
  };

  const handleDelete = async () => {
    if (!collection) return;
    await deleteCollection(collection.id);
    setIsDeleting(false);
    router.back();
  };

  if (!collection) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityLabel="Back to collections">
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]}>{t('nav.collections')}</Text>
        </View>
        <View style={styles.emptyBox}>
          <Ionicons name="albums-outline" size={48} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Collection not found</Text>
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: colors.accent }]} onPress={() => router.back()}>
            <Text style={{ color: colors.accentForeground, fontWeight: '600' }}>Back to Collections</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityLabel="Back to collections">
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={[styles.colorDot, { backgroundColor: collection.color || colors.accent }]} />
        <View style={styles.headerMeta}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {collection.name}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {tPlural('library.bookCount', totalMembers)}
          </Text>
        </View>
        <TouchableOpacity style={styles.iconBtn} onPress={() => setIsRenaming(true)} accessibilityLabel={`Rename collection ${collection.name}`}>
          <Ionicons name="pencil-outline" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={() => setIsManagingBooks(true)} accessibilityLabel={`Manage books in ${collection.name}`}>
          <Ionicons name="library-outline" size={20} color={colors.accent} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={() => setIsDeleting(true)} accessibilityLabel={`Delete collection ${collection.name}`}>
          <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {totalMembers > 0 && (
        <View style={[styles.controlsBar, { borderBottomColor: colors.borderSubtle }]}>
          <View style={[styles.searchBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
            <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('ui.searchLibrary')}
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[styles.sortChip, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
            onPress={() => setSortBy((prev) => (prev === 'recent' ? 'title' : prev === 'title' ? 'progress' : 'recent'))}
            accessibilityLabel="Cycle collection sort order"
          >
            <Ionicons name="swap-vertical-outline" size={14} color={colors.textSecondary} />
            <Text style={[styles.sortChipText, { color: colors.text }]}>
              {sortBy === 'recent' ? 'Recent' : sortBy === 'title' ? 'Title' : 'Progress'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {totalMembers === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="albums-outline" size={50} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('ui.noBooksInShelfTitle', { name: collection.name })}</Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            {t('ui.emptyCollectionShelfMsg')}
          </Text>
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: colors.accent }]} onPress={() => setIsManagingBooks(true)}>
            <Ionicons name="add" size={18} color={colors.accentForeground} />
            <Text style={{ color: colors.accentForeground, fontWeight: '600' }}>{t('ui.addBooks')}</Text>
          </TouchableOpacity>
        </View>
      ) : memberBooks.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="filter-outline" size={44} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('ui.noMatches')}</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <FlatList
            data={memberBooks}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            fadingEdgeLength={isScrolling ? { start: 16, end: 20 } : 0}
            {...scrollProps}
          renderItem={({ item }) => {
            const coverUri = getStoredCoverUri(item);
            return (
              <TouchableOpacity
                style={[styles.bookCard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
                onPress={() => {
                  void handleOpenBook(item);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.title}`}
              >
                <View style={[styles.coverBox, { backgroundColor: colors.surfaceElevated }]}>
                  {coverUri ? (
                    <Image source={{ uri: coverUri }} style={styles.coverImg} resizeMode="cover" />
                  ) : (
                    <Ionicons name="book-outline" size={22} color={colors.accent} />
                  )}
                </View>
                <View style={styles.bookInfo}>
                  <Text style={[styles.bookTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.bookAuthor, { color: colors.textSecondary }]} numberOfLines={1}>
                    {item.author || t('ui.unknownAuthor')} · {item.format.toUpperCase()}
                  </Text>
                  <Text style={[styles.bookProgress, { color: colors.textMuted }]}>
                    {Math.round(item.progress)}%
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => {
                    void toggleFavorite(item.id);
                  }}
                  accessibilityLabel={`Toggle favorite for ${item.title}`}
                >
                  <Ionicons name={item.isFavorite ? 'heart' : 'heart-outline'} size={18} color={item.isFavorite ? colors.accent : colors.textMuted} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => {
                    void removeBookFromCollection(item.id, collection.id);
                  }}
                  accessibilityLabel={`Remove ${item.title} from ${collection.name}`}
                >
                  <Ionicons name="remove-circle-outline" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
          />
          <ScrollEdgeFade edge="top" color={colors.background} height={16} visible={isScrolling} />
          <ScrollEdgeFade edge="bottom" color={colors.background} height={20} visible={isScrolling} />
        </View>
      )}

      <CollectionFormModal
        visible={isRenaming}
        mode="rename"
        initialName={collection.name}
        initialColor={collection.color}
        onClose={() => setIsRenaming(false)}
        onSubmit={async (name, color) => {
          await renameCollection(collection.id, name, color);
        }}
      />

      <CollectionBooksModal
        collection={isManagingBooks ? collection : null}
        books={books}
        onClose={() => setIsManagingBooks(false)}
        onToggleBook={async (bookId) => {
          await handleToggleMembership(bookId);
        }}
      />

      <LiruneDialog
        visible={isDeleting}
        title="Delete Collection"
        message={`Delete "${collection.name}"? Books in this collection will not be deleted from your library.`}
        icon="trash-outline"
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={handleDelete}
        onCancel={() => setIsDeleting(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  colorDot: { width: 12, height: 12, borderRadius: 6 },
  headerMeta: { flex: 1, minWidth: 0 },
  title: { fontSize: 19, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 1 },
  iconBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  searchBox: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: { flex: 1, paddingVertical: 6, fontSize: 14 },
  sortChip: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  sortChipText: { fontSize: 12, fontWeight: '600' },
  listContent: { padding: 16, gap: 10 },
  bookCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  coverBox: {
    width: 46,
    height: 64,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverImg: { width: '100%', height: '100%' },
  bookInfo: { flex: 1, minWidth: 0 },
  bookTitle: { fontSize: 15, fontWeight: '600' },
  bookAuthor: { fontSize: 12, marginTop: 2 },
  bookProgress: { fontSize: 11, marginTop: 3 },
  emptyBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  primaryBtn: {
    marginTop: 8,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
});
