/**
 * Lirune Reader Mobile — Collections Screen
 * Manage, create, rename, and open custom reading collections in their dedicated view.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLibraryStore } from '@/state/libraryStore';
import { useThemeContext } from '@/theme/ThemeContext';
import { Collection } from '@/models/Book';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import { LiruneDialog } from '@/components/LiruneDialog';
import { EmptyCollectionsState } from '@/components/EmptyState';
import { CollectionFormModal } from '@/components/collections/CollectionFormModal';
import { CollectionBooksModal } from '@/components/collections/CollectionBooksModal';
import { ScrollEdgeFade } from '@/components/ScrollEdgeFade';
import { useTranslation } from '@/i18n/useTranslation';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useScrollShadow } from '@/hooks/useScrollShadow';

export default function CollectionsScreen() {
  const router = useRouter();
  const { colors } = useThemeContext();
  const { t, tPlural } = useTranslation();
  const layout = useResponsiveLayout();
  const { isScrolling, scrollProps } = useScrollShadow();
  const collectionColumns = layout.collectionColumns;
  const {
    collections,
    books,
    createCollection,
    renameCollection,
    deleteCollection,
    addBookToCollection,
    removeBookFromCollection,
  } = useLibraryStore();

  const [formState, setFormState] = useState<{ mode: 'create' | 'rename'; target?: Collection } | null>(null);
  const [assignTargetId, setAssignTargetId] = useState<string | null>(null);
  const [collToDelete, setCollToDelete] = useState<Collection | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const assignTarget = assignTargetId
    ? collections.find((c) => c.id === assignTargetId) ?? null
    : null;

  const handleOpenCollection = (coll: Collection) => {
    router.push({ pathname: '/collection/[id]', params: { id: coll.id } });
  };

  const handleSubmitForm = async (name: string, color: string) => {
    if (!formState) return;
    if (formState.mode === 'rename' && formState.target) {
      await renameCollection(formState.target.id, name, color);
      return;
    }
    const created = await createCollection(name, color);
    router.push({ pathname: '/collection/[id]', params: { id: created.id } });
  };

  const handleConfirmDelete = async () => {
    if (collToDelete) {
      await deleteCollection(collToDelete.id);
      setCollToDelete(null);
    }
  };

  const handleToggleMembership = async (bookId: string, coll: Collection) => {
    try {
      const isMember = books
        .find((b) => b.id === bookId)
        ?.collectionIds.includes(coll.id);
      if (isMember) {
        await removeBookFromCollection(bookId, coll.id);
      } else {
        await addBookToCollection(bookId, coll.id);
      }
    } catch {
      setErrorMessage('Could not update collection membership.');
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.headerLeft}>
          <LiruneNavButton />
          <View>
            <Text style={[styles.title, { color: colors.text }]}>{t('nav.collections')}</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {collections.length} custom {collections.length === 1 ? 'shelf' : 'shelves'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.createBtn, { backgroundColor: colors.accent }]}
          onPress={() => setFormState({ mode: 'create' })}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={18} color={colors.accentForeground} />
          <Text style={[styles.createBtnText, { color: colors.accentForeground }]}>
            New Shelf
          </Text>
        </TouchableOpacity>
      </View>

      {collections.length === 0 ? (
        <EmptyCollectionsState onCreate={() => setFormState({ mode: 'create' })} />
      ) : (
        <View style={{ flex: 1 }}>
          <FlatList
            data={collections}
            keyExtractor={(item) => item.id}
            key={`collections-${collectionColumns}`}
            numColumns={collectionColumns}
            columnWrapperStyle={collectionColumns > 1 ? styles.columnRow : undefined}
            contentContainerStyle={[styles.listContent, layout.pageContainerStyle]}
            fadingEdgeLength={isScrolling ? { start: 16, end: 20 } : 0}
            {...scrollProps}
          renderItem={({ item }) => {
            const count = books.filter((b) => b.collectionIds.includes(item.id)).length;
            return (
              <TouchableOpacity
                style={[
                  styles.collectionCard,
                  collectionColumns > 1 && styles.collectionCardGrid,
                  { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
                ]}
                onPress={() => handleOpenCollection(item)}
                accessibilityRole="button"
                accessibilityLabel={`Open collection ${item.name}`}
              >
                <View style={[styles.colorBar, { backgroundColor: item.color || colors.accentAlternative }]} />
                <View style={styles.cardInfo}>
                  <Text style={[styles.collectionName, { color: colors.text }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.bookCount, { color: colors.textSecondary }]}>
                    {tPlural('library.bookCount', count)}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setFormState({ mode: 'rename', target: item })}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Rename collection ${item.name}`}
                >
                  <Ionicons name="pencil-outline" size={18} color={colors.textSecondary} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setAssignTargetId(item.id)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Manage books in ${item.name}`}
                >
                  <Ionicons name="library-outline" size={18} color={colors.accent} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setCollToDelete(item)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete collection ${item.name}`}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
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
        visible={formState !== null}
        mode={formState?.mode ?? 'create'}
        initialName={formState?.target?.name ?? ''}
        initialColor={formState?.target?.color}
        onClose={() => setFormState(null)}
        onSubmit={handleSubmitForm}
      />

      <CollectionBooksModal
        collection={assignTarget}
        books={books}
        onClose={() => setAssignTargetId(null)}
        onToggleBook={handleToggleMembership}
      />

      <LiruneDialog
        visible={!!collToDelete}
        title="Delete Collection"
        message={`Delete "${collToDelete?.name}"? Books in this collection will not be deleted from your library.`}
        icon="trash-outline"
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={handleConfirmDelete}
        onCancel={() => setCollToDelete(null)}
      />

      <LiruneDialog
        visible={!!errorMessage}
        title="Notice"
        message={errorMessage || ''}
        icon="alert-circle-outline"
        confirmText="OK"
        onConfirm={() => setErrorMessage(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  columnRow: {
    gap: 12,
  },
  collectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    overflow: 'hidden',
  },
  collectionCardGrid: {
    flex: 1,
  },
  colorBar: {
    width: 6,
    height: 36,
    borderRadius: 3,
    marginRight: 14,
  },
  cardInfo: {
    flex: 1,
    minWidth: 0,
  },
  collectionName: {
    fontSize: 16,
    fontWeight: '600',
  },
  bookCount: {
    fontSize: 12,
    marginTop: 2,
  },
  actionBtn: {
    padding: 8,
  },
});
