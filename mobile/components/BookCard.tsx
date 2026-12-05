/**
 * Lirune Reader Mobile — Book Card Component
 * Supports both Grid and List presentation modes with covers, progress,
 * Lirune heart favorites, and unified long-press context interactions.
 */

import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Book, ViewMode } from '@/models/Book';
import { BorderRadius, Spacing, Typography } from '@/theme';
import { useThemeContext } from '@/theme/ThemeContext';
import { getListCoverUri } from '@/services/storage/ThumbnailService';

export interface BookCardProps {
  book: Book;
  viewMode: ViewMode;
  columnsCount?: number;
  availableWidth?: number;
  onPress: () => void;
  onLongPress?: () => void;
  onToggleFavorite: () => void;
  onDelete?: () => void;
  isSelected?: boolean;
}

function BookCardComponent({
  book,
  viewMode,
  columnsCount = 2,
  availableWidth,
  onPress,
  onLongPress,
  onToggleFavorite,
  isSelected = false,
}: BookCardProps) {
  const { colors, scheme } = useThemeContext();
  const isDark = scheme === 'dark';
  // Measured responsive width: adapts to tablet side rail and dynamic column counts.
  const { width: windowWidth } = useWindowDimensions();
  const isTablet = windowWidth >= 680;
  const contentWidth = availableWidth ?? (isTablet ? windowWidth - 84 : windowWidth);
  const cols = Math.max(1, columnsCount);
  const totalHorizontalGaps = 32 + (cols - 1) * 12;
  const gridCardWidth = Math.max(120, Math.floor((contentWidth - totalHorizontalGaps) / cols));

  const formatLabels: Record<string, string> = {
    epub: 'EPUB',
    pdf: 'PDF',
    txt: 'TXT',
    html: 'HTML',
    fb2: 'FB2',
    cbz: 'CBZ',
  };

  const badgeText = formatLabels[book.format] || book.format.toUpperCase();

  const [triedFallback, setTriedFallback] = React.useState(false);
  const [imageError, setImageError] = React.useState(false);

  React.useEffect(() => {
    setImageError(false);
    setTriedFallback(false);
  }, [book.coverUrl, book.thumbnailUrl, book.id]);

  const primaryUri = getListCoverUri(book);
  const fallbackUri = book.coverUrl
    ? (book.coverUrl.startsWith('file://') || book.coverUrl.startsWith('http') || book.coverUrl.startsWith('data:')
        ? book.coverUrl
        : `file://${book.coverUrl}`)
    : undefined;

  const activeCoverUri = triedFallback ? fallbackUri : (primaryUri || fallbackUri);

  const handleImageError = React.useCallback(() => {
    if (!triedFallback && fallbackUri && primaryUri !== fallbackUri) {
      setTriedFallback(true);
    } else {
      setImageError(true);
    }
  }, [triedFallback, fallbackUri, primaryUri]);

  // ================= GRID MODE =================
  if (viewMode === 'grid') {
    return (
      <TouchableOpacity
        style={[
          styles.gridCard,
          {
            width: gridCardWidth,
            backgroundColor: colors.card,
            borderColor: isSelected ? colors.accent : colors.borderSubtle,
            borderWidth: isSelected ? 2 : 1,
          },
        ]}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={280}
        activeOpacity={0.82}
      >
        {/* Cover Container */}
        <View
          style={[
            styles.gridCoverWrapper,
            { backgroundColor: book.coverColor || colors.surfaceElevated },
          ]}
        >
          {activeCoverUri && !imageError ? (
            <Image
              source={{ uri: activeCoverUri }}
              style={styles.gridCoverImage}
              resizeMode="cover"
              onError={handleImageError}
            />
          ) : (
            <View style={styles.fallbackCoverContent}>
              <Ionicons name="book" size={28} color="rgba(255,255,255,0.7)" style={{ marginBottom: 8 }} />
              <Text style={styles.fallbackTitle} numberOfLines={2}>
                {book.title}
              </Text>
              <Text style={styles.fallbackAuthor} numberOfLines={1}>
                {book.author}
              </Text>
            </View>
          )}

          {/* Format Badge */}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badgeText}</Text>
          </View>

          {/* Favorite Heart Button */}
          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            accessibilityLabel={book.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.favoriteIconBg}>
              <Ionicons
                name={book.isFavorite ? 'heart' : 'heart-outline'}
                size={16}
                color={book.isFavorite ? colors.favorite : '#FFFFFF'}
              />
            </View>
          </TouchableOpacity>
        </View>

        {/* Info & Progress */}
        <View style={styles.gridInfoContainer}>
          <Text
            style={[styles.gridTitle, { color: colors.text }]}
            numberOfLines={2}
          >
            {book.title}
          </Text>
          <Text
            style={[styles.gridAuthor, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {book.author}
          </Text>

          {book.progress > 0 && (
            <View style={styles.progressRow}>
              <View
                style={[
                  styles.progressBarBg,
                  { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)' },
                ]}
              >
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${Math.min(100, Math.max(0, book.progress))}%`,
                      backgroundColor: colors.accent,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.progressLabel, { color: colors.textMuted }]}>
                {book.progress}%
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  }

  // ================= COMPACT MODE =================
  if (viewMode === 'compact') {
    return (
      <TouchableOpacity
        style={[
          styles.compactCard,
          {
            backgroundColor: colors.card,
            borderColor: isSelected ? colors.accent : colors.borderSubtle,
            borderWidth: isSelected ? 2 : 1,
          },
        ]}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={280}
        activeOpacity={0.82}
      >
        <View
          style={[
            styles.compactCoverMini,
            { backgroundColor: book.coverColor || colors.surfaceElevated },
          ]}
        >
          {activeCoverUri && !imageError ? (
            <Image
              source={{ uri: activeCoverUri }}
              style={styles.compactCoverImage}
              resizeMode="cover"
              onError={handleImageError}
            />
          ) : (
            <Ionicons name="book" size={13} color="rgba(255,255,255,0.7)" />
          )}
        </View>

        <View style={styles.compactInfo}>
          <Text style={[styles.compactTitle, { color: colors.text }]} numberOfLines={1}>
            {book.title}
          </Text>
          <Text style={[styles.compactAuthor, { color: colors.textSecondary }]} numberOfLines={1}>
            {book.author}
          </Text>
        </View>

        <View style={styles.compactRight}>
          <View style={[styles.compactBadge, { backgroundColor: colors.accentSoft }]}>
            <Text style={[styles.compactBadgeText, { color: colors.accent }]}>{badgeText}</Text>
          </View>
          {book.progress > 0 && (
            <Text style={[styles.compactProgress, { color: colors.accent }]}>
              {book.progress}%
            </Text>
          )}
          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            style={styles.compactActionBtn}
            accessibilityLabel={book.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={book.isFavorite ? 'heart' : 'heart-outline'}
              size={17}
              color={book.isFavorite ? colors.favorite : colors.textMuted}
            />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  }

  // ================= LIST MODE =================
  return (
    <TouchableOpacity
      style={[
        styles.listCard,
        {
          backgroundColor: colors.card,
            borderColor: isSelected ? colors.accent : colors.borderSubtle,
            borderWidth: isSelected ? 2 : 1,
        },
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={280}
      activeOpacity={0.82}
    >
      {/* Small Cover Thumbnail */}
      <View
        style={[
          styles.listCoverWrapper,
          { backgroundColor: book.coverColor || colors.surfaceElevated },
        ]}
      >
        {activeCoverUri && !imageError ? (
          <Image
            source={{ uri: activeCoverUri }}
            style={styles.listCoverImage}
            resizeMode="cover"
            onError={handleImageError}
          />
        ) : (
          <Ionicons name="book" size={20} color="rgba(255,255,255,0.7)" />
        )}
      </View>

      {/* Details */}
      <View style={styles.listInfoContainer}>
        <View style={styles.listTitleRow}>
          <Text
            style={[styles.listTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {book.title}
          </Text>
          <View style={[styles.listBadge, { backgroundColor: colors.accentSoft }]}>
            <Text style={[styles.listBadgeText, { color: colors.accent }]}>{badgeText}</Text>
          </View>
        </View>

        <Text
          style={[styles.listAuthor, { color: colors.textSecondary }]}
          numberOfLines={1}
        >
          {book.author}
        </Text>

        <View style={styles.listMetaRow}>
          {book.progress > 0 ? (
            <Text style={[styles.listProgressText, { color: colors.accent }]}>
              {book.progress}% completed
            </Text>
          ) : (
            <Text style={[styles.listProgressText, { color: colors.textMuted }]}>
              Unread
            </Text>
          )}

          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            style={styles.listActionBtn}
            accessibilityLabel={book.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={book.isFavorite ? 'heart' : 'heart-outline'}
              size={18}
              color={book.isFavorite ? colors.favorite : colors.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // Grid
  gridCard: {
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  gridCoverWrapper: {
    width: '100%',
    // Was `gridCardWidth * 1.38`, which baked the launch-time screen width into
    // the stylesheet. The ratio is what actually matters.
    aspectRatio: 1 / 1.38,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridCoverImage: {
    width: '100%',
    height: '100%',
  },
  fallbackCoverContent: {
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  fallbackTitle: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  fallbackAuthor: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 11,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(26, 26, 29, 0.85)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  badgeText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  favoriteButton: {
    position: 'absolute',
    top: 10,
    right: 10,
  },
  favoriteIconBg: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(26, 26, 29, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  gridInfoContainer: {
    padding: Spacing.sm,
  },
  gridTitle: {
    ...Typography.titleSmall,
    fontWeight: '700',
    marginBottom: Spacing.xs,
  },
  gridAuthor: {
    ...Typography.bodySmall,
    marginBottom: Spacing.sm,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressBarBg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '600',
  },

  // List
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.sm,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  listCoverWrapper: {
    width: 52,
    height: 72,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCoverImage: {
    width: '100%',
    height: '100%',
  },
  listInfoContainer: {
    flex: 1,
    marginLeft: 14,
  },
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  listTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  listBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  listBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  listAuthor: {
    fontSize: 13,
    marginBottom: 8,
  },
  listMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listProgressText: {
    fontSize: 12,
    fontWeight: '500',
  },
  listActionBtn: {
    padding: 4,
  },
  // Compact
  compactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
    borderWidth: 1,
    minHeight: 48,
  },
  compactCoverMini: {
    width: 28,
    height: 38,
    borderRadius: 4,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  compactCoverImage: {
    width: '100%',
    height: '100%',
  },
  compactInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  compactTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  compactAuthor: {
    fontSize: 11,
    marginTop: 1,
  },
  compactRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  compactBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  compactBadgeText: {
    fontSize: 9,
    fontWeight: '700',
  },
  compactProgress: {
    fontSize: 11,
    fontWeight: '600',
  },
  compactActionBtn: {
    padding: 4,
  },
});

function areBookCardPropsEqual(prev: BookCardProps, next: BookCardProps): boolean {
  if (prev.viewMode !== next.viewMode) return false;
  if (prev.columnsCount !== next.columnsCount) return false;
  if (prev.availableWidth !== next.availableWidth) return false;

  const pb = prev.book;
  const nb = next.book;
  if (pb.id !== nb.id) return false;
  if (pb.title !== nb.title) return false;
  if (pb.author !== nb.author) return false;
  if (pb.coverUrl !== nb.coverUrl) return false;
  if (pb.thumbnailUrl !== nb.thumbnailUrl) return false;
  if (pb.coverColor !== nb.coverColor) return false;
  if (pb.progress !== nb.progress) return false;
  if (pb.isFavorite !== nb.isFavorite) return false;
  if (pb.format !== nb.format) return false;
  if (pb.currentChapter !== nb.currentChapter) return false;

  return true;
}

export const BookCard = React.memo(BookCardComponent, areBookCardPropsEqual);
