/**
 * Lirune Reader Mobile — Virtual Archive Folder Browser Modal
 * Displays nested subdirectories and books inside a managed archive container
 * using paginated native random-access queries and selective temp-file opening.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useThemeContext } from '@/theme/ThemeContext';
import { ArchiveContainer, Book } from '@/models/Book';
import { ArchiveEntry } from '@/services/storage/NativeStorageBridge';
import { ArchiveLibraryService } from '@/services/archive/ArchiveLibraryService';
import { ImportService } from '@/services/import/ImportService';

interface ArchiveFolderModalProps {
  visible: boolean;
  archive: ArchiveContainer | null;
  onClose: () => void;
  onOpenEntryBook: (book: Book) => void;
  onImportedEntryToLibrary?: (book: Book) => void;
}

const PAGE_SIZE = 100;

export function ArchiveFolderModal({
  visible,
  archive,
  onClose,
  onOpenEntryBook,
  onImportedEntryToLibrary,
}: ArchiveFolderModalProps) {
  const { colors } = useThemeContext();
  const [breadcrumbs, setBreadcrumbs] = useState<{ name: string; path: string }[]>([]);
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpeningPath, setIsOpeningPath] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFolder = useCallback(
    async (folderPath: string, currentCount: number = 0, append: boolean = false) => {
      if (!archive) return;
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const offset = append ? currentCount : 0;
        const page = await ArchiveLibraryService.listDirectoryPage(
          archive,
          folderPath,
          offset,
          PAGE_SIZE
        );
        setEntries((prev) => (append ? [...prev, ...page.entries] : page.entries));
        setHasMore(page.hasMore);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Unable to read archive folder contents.');
        if (!append) setEntries([]);
      } finally {
        setIsLoading(false);
      }
    },
    [archive]
  );

  useEffect(() => {
    if (visible && archive) {
      setBreadcrumbs([{ name: archive.name, path: '' }]);
      setEntries([]);
      setHasMore(false);
      setErrorMsg(null);
      void loadFolder('', 0, false);
    }
  }, [visible, archive, loadFolder]);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1]?.path || '';

  const handleTapEntry = async (entry: ArchiveEntry) => {
    if (!archive || isOpeningPath) return;
    if (entry.isDirectory) {
      setBreadcrumbs((prev) => [...prev, { name: entry.name, path: entry.path }]);
      await loadFolder(entry.path, 0, false);
      return;
    }
    if (entry.kind === 'blocked') {
      setErrorMsg(`"${entry.name}" is not a supported book format inside this archive.`);
      return;
    }
    setIsOpeningPath(entry.path);
    setErrorMsg(null);
    try {
      const virtualBook = await ArchiveLibraryService.openEntryToTempReader(archive, entry);
      onClose();
      onOpenEntryBook(virtualBook);
    } catch (err: any) {
      setErrorMsg(err?.message || `Could not open "${entry.name}".`);
    } finally {
      setIsOpeningPath(null);
    }
  };

  const handleImportEntryPermanently = async (entry: ArchiveEntry) => {
    if (!archive || isOpeningPath) return;
    setIsOpeningPath(entry.path);
    setErrorMsg(null);
    try {
      const book = await ImportService.importArchiveEntryPermanently(archive, entry);
      onImportedEntryToLibrary?.(book);
    } catch (err: any) {
      setErrorMsg(err?.message || `Could not import "${entry.name}" to library.`);
    } finally {
      setIsOpeningPath(null);
    }
  };

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.headerTitleWrap}>
              <Ionicons name="archive-outline" size={22} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                  {archive?.name || 'Archive Folder'}
                </Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  {archive?.supportedBookCount || 0} book{(archive?.supportedBookCount || 0) === 1 ? '' : 's'} · Virtual Folder
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close archive folder"
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          {breadcrumbs.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.breadcrumbBar, { borderBottomColor: colors.borderSubtle }]}
              contentContainerStyle={styles.breadcrumbContent}
            >
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <View key={`${crumb.path}_${idx}`} style={styles.crumbItem}>
                    <TouchableOpacity
                      disabled={isLast}
                      onPress={() => {
                        setBreadcrumbs(breadcrumbs.slice(0, idx + 1));
                        void loadFolder(crumb.path, 0, false);
                      }}
                      style={styles.crumbTouch}
                    >
                      <Text
                        style={[
                          styles.crumbText,
                          { color: isLast ? colors.text : colors.accent, fontWeight: isLast ? '700' : '500' },
                        ]}
                      >
                        {crumb.name}
                      </Text>
                    </TouchableOpacity>
                    {!isLast && <Text style={{ color: colors.textMuted }}>/</Text>}
                  </View>
                );
              })}
            </ScrollView>
          )}

          {errorMsg && (
            <View style={[styles.errorBanner, { backgroundColor: colors.surfaceElevated, borderColor: colors.error }]}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
              <Text style={[styles.errorText, { color: colors.error }]}>{errorMsg}</Text>
            </View>
          )}

          {isLoading && entries.length === 0 ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={[styles.stateText, { color: colors.textSecondary }]}>Reading archive contents...</Text>
            </View>
          ) : entries.length === 0 ? (
            <View style={styles.centerState}>
              <Ionicons name="archive-outline" size={40} color={colors.textMuted} />
              <Text style={[styles.stateText, { color: colors.textSecondary }]}>
                No supported books found in this folder.
              </Text>
            </View>
          ) : (
            <FlatList
              data={entries}
              keyExtractor={(item, idx) => `${item.path}_${idx}`}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const busy = isOpeningPath === item.path;
                const disabledBook = !item.isDirectory && (item.kind !== 'book' || item.encrypted || item.isNestedArchive);
                return (
                  <TouchableOpacity
                    style={[
                      styles.row,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle },
                    ]}
                    onPress={() => void handleTapEntry(item)}
                    disabled={!!isOpeningPath}
                    accessibilityRole="button"
                    accessibilityLabel={item.isDirectory ? `Open folder ${item.name}` : `Read ${item.name}`}
                  >
                    <Ionicons
                      name={item.isDirectory ? 'folder' : item.encrypted ? 'lock-closed-outline' : 'book-outline'}
                      size={20}
                      color={item.isDirectory ? colors.accent : disabledBook ? colors.textMuted : colors.text}
                    />
                    <View style={styles.rowInfo}>
                      <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[styles.rowMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                        {item.isDirectory
                          ? 'Subfolder'
                          : `${(item.sniffFormat || item.name.split('.').pop() || 'file').toUpperCase()} · ${formatBytes(item.size)}${item.encrypted ? ' · Encrypted' : item.isNestedArchive ? ' · Nested archive' : ''}`}
                      </Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : !item.isDirectory && item.kind === 'book' && !item.encrypted && !item.isNestedArchive ? (
                      <TouchableOpacity
                        style={[styles.importBtn, { borderColor: colors.borderSubtle }]}
                        onPress={() => void handleImportEntryPermanently(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`Import ${item.name} permanently to Library`}
                      >
                        <Ionicons name="download-outline" size={16} color={colors.accent} />
                      </TouchableOpacity>
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    )}
                  </TouchableOpacity>
                );
              }}
              ListFooterComponent={
                hasMore ? (
                  <TouchableOpacity
                    style={[styles.loadMoreBtn, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}
                    onPress={() => void loadFolder(currentFolder, entries.length, true)}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <Text style={[styles.loadMoreText, { color: colors.accent }]}>Load more entries</Text>
                    )}
                  </TouchableOpacity>
                ) : undefined
              }
            />
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    height: '82%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breadcrumbBar: {
    maxHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  breadcrumbContent: {
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
  },
  crumbItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  crumbTouch: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  crumbText: {
    fontSize: 13,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  errorText: {
    fontSize: 13,
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  listContent: {
    padding: 12,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  importBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
  },
  loadMoreBtn: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
