/**
 * Lirune Reader Mobile — Reader Navigation Bars & Controls
 * Minimal, quiet, touch-first mobile controls.
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import { Book } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { useThemeContext } from '@/theme/ThemeContext';

interface ReaderControlsProps {
  book: Book;
  themeName: string;
  progressPercent: number;
  currentChapter: string;
  /**
   * 1-based chapter number taken from the same CFI the reader footer counts
   * from. 0 when the active engine does not address chapters by spine index
   * (an image-only PDF, for instance), in which case no number is shown rather
   * than a fabricated one.
   */
  chapterNumber: number;
  chapterCount: number;
  isBookmarked: boolean;
  onBack: () => void;
  onToggleBookmark: () => void;
  onOpenTOC: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onOpenAnnotations: () => void;
  onOpenTabs?: () => void;
  onOpenTTS?: () => void;
  onOpenThumbnails?: () => void;
  onToggleAutoScroll?: () => void;
  autoScrollStatus?: 'inactive' | 'running' | 'paused' | 'disabled';
  autoScrollReason?: string;
}

export function ReaderControls({
  book,
  themeName,
  progressPercent,
  currentChapter,
  chapterNumber,
  chapterCount,
  isBookmarked,
  onBack,
  onToggleBookmark,
  onOpenTOC,
  onOpenSearch,
  onOpenSettings,
  onOpenAnnotations,
  onOpenTabs,
  onOpenTTS,
  onOpenThumbnails,
  onToggleAutoScroll,
  autoScrollStatus = 'inactive',
  autoScrollReason,
}: ReaderControlsProps) {
  const activeTheme = READER_THEMES[themeName] || READER_THEMES.neutral;
  const { colors } = useThemeContext();

  const insets = useSafeAreaInsets();
  const barBg = activeTheme.surface;
  const textColor = activeTheme.text;
  const mutedColor = activeTheme.muted;
  const iconColor = activeTheme.text;
  const accentColor = activeTheme.link || colors.accent;

  // One label, one source: the header respects honest chapter numbering and section titles.
  // When currentChapter already contains "Chapter X" or is front matter (e.g. "Synopsis", "Cover", "Introduction"),
  // we do not prepend a redundant or fabricated "Chapter N of M".
  const isCurrentChapterExplicit = /^(?:chapter|ch\.|synopsis|cover|title|introduction|preface|foreword|contents|toc|copyright|dedication|acknowledg)/i.test(
    (currentChapter || '').trim()
  );

  let chapterSubtitle = '';
  if (chapterNumber > 0 && chapterCount > 0) {
    if (isCurrentChapterExplicit) {
      chapterSubtitle = currentChapter;
    } else {
      const label = `Chapter ${chapterNumber} of ${chapterCount}`;
      chapterSubtitle = currentChapter ? `${label} · ${currentChapter}` : label;
    }
  } else {
    chapterSubtitle = currentChapter || (chapterNumber > 0 ? `Chapter ${chapterNumber}` : '');
  }

  return (
    <>
      {/* Top Navigation Bar */}
      <View style={[styles.topBarWrapper, { backgroundColor: barBg, paddingTop: insets.top }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={onBack}
            style={styles.iconButton}
            accessibilityLabel="Back to library"
          >
            <Ionicons name="arrow-back" size={24} color={iconColor} />
          </TouchableOpacity>

          <View style={styles.titleContainer}>
            <Text style={[styles.bookTitle, { color: textColor }]} numberOfLines={1}>
              {book.title}
            </Text>
            <Text style={[styles.chapterSubtitle, { color: mutedColor }]} numberOfLines={1}>
              {chapterSubtitle || book.author}
            </Text>
          </View>

          <View style={styles.rightActions}>
            {onOpenTTS && (
              <TouchableOpacity
                onPress={onOpenTTS}
                style={styles.iconButton}
                accessibilityLabel="Read aloud (TTS)"
              >
                <Ionicons name="volume-high-outline" size={22} color={iconColor} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={onToggleBookmark}
              style={styles.iconButton}
              accessibilityLabel="Bookmark this page"
            >
              <Ionicons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={22}
                color={isBookmarked ? accentColor : iconColor}
              />
            </TouchableOpacity>

            {onOpenTabs && (
              <TouchableOpacity
                onPress={onOpenTabs}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Reading tabs and open books"
              >
                <Ionicons name="albums-outline" size={21} color={iconColor} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={onOpenSearch}
              style={styles.iconButton}
              accessibilityLabel="Search in book"
            >
              <Ionicons name="search-outline" size={22} color={iconColor} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onOpenSettings}
              style={styles.iconButton}
              accessibilityLabel="Reader settings"
            >
              <Ionicons name="text-outline" size={22} color={iconColor} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Bottom Bar */}
      <View style={[styles.bottomBarWrapper, { backgroundColor: barBg, paddingBottom: insets.bottom }]}>
        <View style={styles.bottomBar}>
          <TouchableOpacity
            onPress={onOpenTOC}
            style={styles.iconButton}
            accessibilityLabel="Table of contents"
          >
            <Ionicons name="list-outline" size={24} color={iconColor} />
          </TouchableOpacity>

          {onOpenThumbnails && (
            <TouchableOpacity
              onPress={onOpenThumbnails}
              style={styles.iconButton}
              accessibilityLabel="Page thumbnails"
            >
              <Ionicons name="grid-outline" size={20} color={iconColor} />
            </TouchableOpacity>
          )}

          <View style={styles.progressContainer}>
            {/* Progress Track */}
            <View style={styles.progressBarBackground}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${progressPercent}%`,
                    backgroundColor: accentColor,
                  },
                ]}
              />
            </View>
            <Text style={[styles.progressText, { color: mutedColor }]}>
              {progressPercent}%
            </Text>
          </View>

          <TouchableOpacity
            onPress={onOpenAnnotations}
            style={styles.iconButton}
            accessibilityLabel="Annotations and notes"
          >
            <Ionicons name="create-outline" size={22} color={iconColor} />
          </TouchableOpacity>

          {onToggleAutoScroll && (
            <TouchableOpacity
              onPress={onToggleAutoScroll}
              style={[
                styles.iconButton,
                autoScrollStatus === 'disabled' && { opacity: 0.38 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                autoScrollStatus === 'disabled'
                  ? 'Auto-Scroll unavailable'
                  : autoScrollStatus === 'running'
                    ? 'Auto-Scroll running'
                    : autoScrollStatus === 'paused'
                      ? 'Auto-Scroll paused'
                      : 'Auto-Scroll'
              }
              accessibilityHint={autoScrollReason}
              accessibilityState={{
                disabled: autoScrollStatus === 'disabled',
                selected: autoScrollStatus === 'running',
              }}
            >
              <View
                style={[
                  styles.autoScrollBadge,
                  autoScrollStatus === 'running' && {
                    backgroundColor: `${accentColor}29`,
                    borderRadius: 18,
                  },
                  autoScrollStatus === 'paused' && {
                    borderWidth: 1.5,
                    borderColor: accentColor,
                    borderRadius: 18,
                    opacity: 0.85,
                  },
                ]}
              >
                <Feather
                  name="chevrons-down"
                  size={21}
                  color={autoScrollStatus === 'running' || autoScrollStatus === 'paused' ? accentColor : iconColor}
                />
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBarWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  bottomBarWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.2)',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  topBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  bottomBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  iconButton: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  autoScrollBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
  },
  bookTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  chapterSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  progressBarBackground: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(128, 128, 128, 0.3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 12,
    minWidth: 36,
    textAlign: 'right',
  },
});
