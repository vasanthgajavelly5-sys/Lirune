import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Book, Collection } from '@/models/Book';
import { useThemeContext } from '@/theme/ThemeContext';
import { ScrollEdgeFade } from '@/components/ScrollEdgeFade';
import { useScrollShadow } from '@/hooks/useScrollShadow';

export interface CollectionBooksModalProps {
  collection: Collection | null;
  books: Book[];
  onClose: () => void;
  onToggleBook: (bookId: string, collection: Collection) => Promise<void>;
}

export function CollectionBooksModal({
  collection,
  books,
  onClose,
  onToggleBook,
}: CollectionBooksModalProps) {
  const { colors } = useThemeContext();
  const { isScrolling, scrollProps } = useScrollShadow();
  if (!collection) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.box, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            Books in &ldquo;{collection.name}&rdquo;
          </Text>

          {books.length === 0 ? (
            <Text style={{ color: colors.textSecondary, marginBottom: 16 }}>
              Import some books first.
            </Text>
          ) : (
            <View style={styles.listWrap}>
              <ScrollView
                style={styles.list}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                fadingEdgeLength={isScrolling ? { start: 16, end: 18 } : 0}
                {...scrollProps}
              >
                {books.map((book) => {
                  const isMember = book.collectionIds.includes(collection.id);
                  return (
                    <TouchableOpacity
                      key={book.id}
                      style={[styles.row, { borderColor: colors.borderSubtle }]}
                      onPress={() => {
                        void onToggleBook(book.id, collection);
                      }}
                    >
                      <View style={styles.info}>
                        <Text style={[styles.bookTitle, { color: colors.text }]} numberOfLines={1}>
                          {book.title}
                        </Text>
                        <Text style={[styles.bookAuthor, { color: colors.textSecondary }]} numberOfLines={1}>
                          {book.author}
                        </Text>
                      </View>
                      <Ionicons
                        name={isMember ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={isMember ? colors.accent : colors.textMuted}
                      />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <ScrollEdgeFade edge="top" color={colors.surfaceElevated} height={14} visible={isScrolling} />
              <ScrollEdgeFade edge="bottom" color={colors.surfaceElevated} height={16} visible={isScrolling} />
            </View>
          )}

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.doneBtn, { backgroundColor: colors.accent }]} onPress={onClose}>
              <Text style={{ color: colors.accentForeground, fontWeight: '600' }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  box: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
  },
  listWrap: {
    flexShrink: 1,
    minHeight: 0,
    marginBottom: 14,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingTop: 6,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  info: {
    flex: 1,
    marginRight: 10,
  },
  bookTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  bookAuthor: {
    fontSize: 12,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  doneBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
});
