/**
 * Lirune Reader Mobile — Book Details Modal
 * Matching the desktop Lirune Book Details experience.
 */

import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Book } from '@/models/Book';
import { useThemeContext } from '@/theme/ThemeContext';
import { getStoredCoverUri } from '@/utils/thumbnailUtils';

export interface BookDetailsModalProps {
  visible: boolean;
  book: Book | null;
  onClose: () => void;
  onRead: (book: Book) => void;
  onToggleFavorite: (book: Book) => void;
  onToggleFinished?: (book: Book) => void;
  onDelete: (book: Book) => void;
  onSaveMetadata: (book: Book) => Promise<void>;
  onChangeCover: (book: Book) => Promise<void>;
  onRemoveCover?: (book: Book) => Promise<void>;
  onUpdateTags?: (book: Book, nextTags: string[]) => Promise<void>;
}

export function BookDetailsModal({
  visible,
  book,
  onClose,
  onRead,
  onToggleFavorite,
  onToggleFinished,
  onDelete,
  onSaveMetadata,
  onChangeCover,
  onRemoveCover,
  onUpdateTags,
}: BookDetailsModalProps) {
  const { colors, scheme } = useThemeContext();
  const isDark = scheme === 'dark';
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [newTagInput, setNewTagInput] = useState('');
  const [draft, setDraft] = useState({
    title: '',
    author: '',
    description: '',
    publisher: '',
    series: '',
    seriesIndex: '',
    tags: '',
  });
  const draftBookId = book?.id;
  const draftTitle = book?.title || '';
  const draftAuthor = book?.author || '';
  const draftDescription = book?.description || '';
  const draftPublisher = String(book?.metadata?.publisher || '');
  const draftSeries = String(book?.metadata?.series || '');
  const draftSeriesIndex =
    book?.metadata?.seriesIndex !== undefined && book?.metadata?.seriesIndex !== null
      ? String(book.metadata.seriesIndex)
      : '';
  const draftTags = Array.isArray(book?.metadata?.tags) ? book.metadata.tags.map(String).join(', ') : '';

  useEffect(() => {
    if (!draftBookId) return;
    setEditing(false);
    setSaveError(null);
    setDraft({
      title: draftTitle,
      author: draftAuthor,
      description: draftDescription,
      publisher: draftPublisher,
      series: draftSeries,
      seriesIndex: draftSeriesIndex,
      tags: draftTags,
    });
  }, [draftBookId, draftTitle, draftAuthor, draftDescription, draftPublisher, draftSeries, draftSeriesIndex, draftTags, visible]);

  if (!visible || !book) return null;

  const formatFileSize = (bytes: number): string => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (ms?: number): string => {
    if (!ms) return '—';
    return new Date(ms).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.container,
            {
              backgroundColor: colors.modalBackground,
              borderColor: colors.borderSubtle,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Book Details</Text>
            <View style={styles.headerActions}>
              <TouchableOpacity onPress={() => setEditing((value) => !value)} style={styles.closeBtn} accessibilityLabel={editing ? 'Cancel metadata edit' : 'Edit book metadata'}>
                <Ionicons name={editing ? 'close-circle-outline' : 'create-outline'} size={20} color={colors.accent} />
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close details">
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Top Info */}
            <View style={styles.topInfo}>
              <View
                style={[
                  styles.coverWrapper,
                  { backgroundColor: book.coverColor || colors.accentSoft },
                ]}
              >
                {getStoredCoverUri(book) ? (
                  <Image
                    source={{ uri: getStoredCoverUri(book) }}
                    style={styles.coverImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="book" size={36} color="#FFFFFF" />
                )}
              </View>

              <View style={styles.mainInfo}>
                {editing ? (
                  <>
                    <TextInput value={draft.title} onChangeText={(title) => setDraft((value) => ({ ...value, title }))} placeholder="Title" placeholderTextColor={colors.textMuted} style={[styles.editInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Book title" />
                    <TextInput value={draft.author} onChangeText={(author) => setDraft((value) => ({ ...value, author }))} placeholder="Author" placeholderTextColor={colors.textMuted} style={[styles.editInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Book author" />
                  </>
                ) : (
                  <>
                    <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{book.title}</Text>
                    <Text style={[styles.author, { color: colors.textSecondary }]} numberOfLines={1}>{book.author}</Text>
                  </>
                )}

                <View style={styles.badgeRow}>
                  <View style={[styles.formatBadge, { backgroundColor: colors.accentSoft }]}>
                    <Text style={[styles.formatBadgeText, { color: colors.accent }]}>
                      {book.format.toUpperCase()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.favoriteBadge,
                      {
                        backgroundColor: book.isFavorite
                          ? 'rgba(255, 101, 132, 0.15)'
                          : isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.04)',
                      },
                    ]}
                    onPress={() => onToggleFavorite(book)}
                  >
                    <Ionicons
                      name={book.isFavorite ? 'heart' : 'heart-outline'}
                      size={14}
                      color={book.isFavorite ? colors.favorite : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.favoriteText,
                        { color: book.isFavorite ? colors.favorite : colors.textMuted },
                      ]}
                    >
                      {book.isFavorite ? 'Favorited' : 'Favorite'}
                    </Text>
                  </TouchableOpacity>
                  {onToggleFinished ? (
                    <TouchableOpacity
                      style={[
                        styles.favoriteBadge,
                        {
                          backgroundColor:
                            Boolean(book.finishedAt) || book.progress >= 100
                              ? colors.accentSoft
                              : isDark
                              ? 'rgba(255, 255, 255, 0.05)'
                              : 'rgba(0, 0, 0, 0.04)',
                        },
                      ]}
                      onPress={() => onToggleFinished(book)}
                      accessibilityRole="button"
                      accessibilityLabel={Boolean(book.finishedAt) || book.progress >= 100 ? 'Mark as Unread' : 'Mark as Finished'}
                    >
                      <Ionicons
                        name={Boolean(book.finishedAt) || book.progress >= 100 ? 'checkmark-done' : 'checkmark-done-outline'}
                        size={14}
                        color={Boolean(book.finishedAt) || book.progress >= 100 ? colors.accent : colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.favoriteText,
                          { color: Boolean(book.finishedAt) || book.progress >= 100 ? colors.accent : colors.textMuted },
                        ]}
                      >
                        {Boolean(book.finishedAt) || book.progress >= 100 ? 'Finished' : 'Mark read'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Description */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                Description
              </Text>
              {editing ? (
                <>
                  <TextInput value={draft.publisher} onChangeText={(publisher) => setDraft((value) => ({ ...value, publisher }))} placeholder="Publisher" placeholderTextColor={colors.textMuted} style={[styles.editInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Publisher" />
                  <TextInput value={draft.series} onChangeText={(series) => setDraft((value) => ({ ...value, series }))} placeholder="Series" placeholderTextColor={colors.textMuted} style={[styles.editInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Series" />
                  <TextInput value={draft.seriesIndex} onChangeText={(seriesIndex) => setDraft((value) => ({ ...value, seriesIndex }))} placeholder="Series number" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" style={[styles.editInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Series number" />
                  <TextInput value={draft.tags} onChangeText={(tags) => setDraft((value) => ({ ...value, tags }))} placeholder="Tags, separated by commas" placeholderTextColor={colors.textMuted} style={[styles.editInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Custom tags" />
                  <View style={styles.coverEditRow}>
                    <TouchableOpacity style={[styles.coverEditButton, { borderColor: colors.borderSubtle, flex: 1 }]} onPress={() => void onChangeCover(book)} accessibilityLabel="Choose a custom cover image">
                      <Ionicons name="image-outline" size={17} color={colors.accent} />
                      <Text style={{ color: colors.accent, fontSize: 13 }}>Choose cover image</Text>
                    </TouchableOpacity>
                    {book.coverUrl && onRemoveCover ? (
                      <TouchableOpacity style={[styles.coverEditButton, { borderColor: colors.borderSubtle }]} onPress={() => void onRemoveCover(book)} accessibilityLabel="Remove custom cover image">
                        <Ionicons name="close-circle-outline" size={17} color={colors.error} />
                        <Text style={{ color: colors.error, fontSize: 13 }}>Remove cover</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <TextInput value={draft.description} onChangeText={(description) => setDraft((value) => ({ ...value, description }))} placeholder="Description" placeholderTextColor={colors.textMuted} multiline style={[styles.editInput, styles.descriptionInput, { color: colors.text, borderColor: colors.borderSubtle }]} accessibilityLabel="Book description" />
                  {saveError ? <Text style={[styles.saveError, { color: colors.error }]}>{saveError}</Text> : null}
                </>
              ) : (
                <>
                  <Text style={[styles.description, { color: colors.text }]}>{book.description || 'No description available for this book.'}</Text>
                  {typeof book.metadata?.series === 'string' && book.metadata.series.trim() ? (
                    <Text style={[styles.seriesLine, { color: colors.textSecondary }]}>
                      Series: {book.metadata.series}
                      {book.metadata.seriesIndex !== undefined && book.metadata.seriesIndex !== null ? ` #${String(book.metadata.seriesIndex)}` : ''}
                    </Text>
                  ) : null}
                  {onUpdateTags ? (
                    <View style={styles.tagsSection}>
                      <View style={styles.tagsWrap}>
                        {(Array.isArray(book.metadata?.tags) ? book.metadata.tags.map(String) : []).map((tag) => (
                          <View key={tag} style={[styles.tagChip, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
                            <Text style={[styles.tagChipText, { color: colors.text }]}>{tag}</Text>
                            <TouchableOpacity
                              onPress={() => {
                                const currentTags = Array.isArray(book.metadata?.tags) ? book.metadata.tags.map(String) : [];
                                void onUpdateTags(book, currentTags.filter((t) => t !== tag));
                              }}
                              accessibilityLabel={`Remove tag ${tag}`}
                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            >
                              <Ionicons name="close" size={13} color={colors.textMuted} />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                      <View style={styles.quickTagRow}>
                        <TextInput
                          value={newTagInput}
                          onChangeText={setNewTagInput}
                          placeholder="Add tag…"
                          placeholderTextColor={colors.textMuted}
                          style={[styles.quickTagInput, { color: colors.text, borderColor: colors.borderSubtle }]}
                          accessibilityLabel="Add tag"
                          returnKeyType="done"
                          onSubmitEditing={() => {
                            const cleaned = newTagInput.trim();
                            if (!cleaned) return;
                            const existing = Array.isArray(book.metadata?.tags) ? book.metadata.tags.map(String) : [];
                            setNewTagInput('');
                            void onUpdateTags(book, [...new Set([...existing, cleaned])]);
                          }}
                        />
                        <TouchableOpacity
                          style={[styles.quickTagAddBtn, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}
                          onPress={() => {
                            const cleaned = newTagInput.trim();
                            if (!cleaned) return;
                            const existing = Array.isArray(book.metadata?.tags) ? book.metadata.tags.map(String) : [];
                            setNewTagInput('');
                            void onUpdateTags(book, [...new Set([...existing, cleaned])]);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Add tag button"
                        >
                          <Text style={[styles.quickTagAddText, { color: colors.accent }]}>Add</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </View>

            {/* Metadata Stats */}
            {(() => {
              const isPageBased = ['pdf', 'djvu', 'cbz', 'cbr', 'cb7', 'cbt'].includes(book.format);
              const countLabel = isPageBased ? 'Pages' : 'Chapters';
              const countValue = book.chapterCount && book.chapterCount > 0 ? String(book.chapterCount) : '—';
              return (
                <View style={[styles.metaGrid, { backgroundColor: colors.surfaceElevated }]}>
                  <View style={styles.metaItem}>
                    <Text style={[styles.metaLabel, { color: colors.textMuted }]}>Progress</Text>
                    <Text style={[styles.metaValue, { color: colors.text }]}>{book.progress}%</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={[styles.metaLabel, { color: colors.textMuted }]}>{countLabel}</Text>
                    <Text style={[styles.metaValue, { color: colors.text }]}>{countValue}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={[styles.metaLabel, { color: colors.textMuted }]}>File Size</Text>
                    <Text style={[styles.metaValue, { color: colors.text }]}>
                      {formatFileSize(book.fileSize)}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={[styles.metaLabel, { color: colors.textMuted }]}>Added</Text>
                    <Text style={[styles.metaValue, { color: colors.text }]}>
                      {formatDate(book.dateAdded)}
                    </Text>
                  </View>
                </View>
              );
            })()}
          </ScrollView>

          {/* Footer Actions */}
          <View style={[styles.footer, { borderTopColor: colors.borderSubtle }]}>
            {editing ? (
              <TouchableOpacity
                style={[styles.readButton, { backgroundColor: colors.accent }]}
                onPress={async () => {
                  const seriesIndexTrimmed = draft.seriesIndex.trim();
                  const parsedSeriesIndex = seriesIndexTrimmed ? Number(seriesIndexTrimmed) : undefined;
                  if (seriesIndexTrimmed && (!Number.isFinite(parsedSeriesIndex) || parsedSeriesIndex! < 0)) {
                    setSaveError('Enter a valid non-negative series number.');
                    return;
                  }
                  try {
                    const nextMeta: Record<string, unknown> = {
                      ...(book.metadata || {}),
                      publisher: draft.publisher.trim(),
                      series: draft.series.trim(),
                      tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
                    };
                    if (parsedSeriesIndex !== undefined) {
                      nextMeta.seriesIndex = parsedSeriesIndex;
                    } else {
                      delete nextMeta.seriesIndex;
                    }
                    await onSaveMetadata({ ...book, title: draft.title.trim() || book.title, author: draft.author.trim() || book.author, description: draft.description.trim(), metadata: nextMeta });
                    setSaveError(null);
                    setEditing(false);
                  } catch {
                    setSaveError('Could not save these details. Try again.');
                  }
                }}
              >
                <Ionicons name="save-outline" size={18} color={colors.accentForeground} />
                <Text style={[styles.readText, { color: colors.accentForeground }]}>Save details</Text>
              </TouchableOpacity>
            ) : (
              <>
            <TouchableOpacity
              style={[styles.deleteButton, { borderColor: colors.error }]}
              onPress={() => {
                onClose();
                onDelete(book);
              }}
            >
              <Ionicons name="trash-outline" size={18} color={colors.error} />
              <Text style={[styles.deleteText, { color: colors.error }]}>Remove</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.readButton, { backgroundColor: colors.accent }]}
              onPress={() => {
                onClose();
                onRead(book);
              }}
            >
              <Ionicons name="book-outline" size={18} color={colors.accentForeground} />
              <Text style={[styles.readText, { color: colors.accentForeground }]}>
                Read Now
              </Text>
            </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  closeBtn: {
    padding: 4,
  },
  content: {
    padding: 20,
  },
  topInfo: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 20,
  },
  coverWrapper: {
    width: 80,
    height: 112,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  mainInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  author: {
    fontSize: 14,
    marginBottom: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formatBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  formatBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  favoriteBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  favoriteText: {
    fontSize: 11,
    fontWeight: '600',
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  editInput: { minHeight: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 8, fontSize: 14 },
  descriptionInput: { minHeight: 84, textAlignVertical: 'top' },
  saveError: { fontSize: 12, marginBottom: 8 },
  coverEditButton: { minHeight: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  metaGrid: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 14,
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  metaItem: {
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 11,
    marginBottom: 4,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    gap: 12,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
  },
  readButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    gap: 6,
  },
  readText: {
    fontSize: 14,
    fontWeight: '700',
  },
  coverEditRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  seriesLine: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
  },
  tagsSection: {
    marginTop: 10,
    gap: 8,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  quickTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickTagInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  quickTagAddBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  quickTagAddText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
