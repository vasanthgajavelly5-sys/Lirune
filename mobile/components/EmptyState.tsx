/**
 * Lirune Reader Mobile — Empty States Component
 * Authentic Lirune empty states for library, collections, search, and filters.
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Spacing, Typography } from '@/theme';
import { useThemeContext } from '@/theme/ThemeContext';
import { useTranslation } from '@/i18n/useTranslation';

export interface EmptyStateProps {
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  action?: {
    label: string;
    onPress: () => void;
  };
  secondaryAction?: {
    label: string;
    onPress: () => void;
  };
  tertiaryAction?: {
    label: string;
    onPress: () => void;
  };
  hint?: string;
  style?: ViewStyle;
}

export function EmptyState({
  title,
  message,
  icon = 'book-outline',
  iconColor,
  action,
  secondaryAction,
  tertiaryAction,
  hint,
  style,
}: EmptyStateProps) {
  const { colors } = useThemeContext();

  return (
    <View style={[styles.container, style]} accessibilityLiveRegion="polite">
      {/* Icon Orb */}
      <View
        style={[
          styles.iconOrb,
          {
            backgroundColor: colors.accentSoft,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <Ionicons name={icon} size={36} color={iconColor || colors.accent} />
      </View>

      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

      {/* Action Buttons */}
      <View style={styles.actionContainer}>
        {action && (
          <TouchableOpacity
            style={[styles.primaryAction, { backgroundColor: colors.accent }]}
            onPress={action.onPress}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={action.label}
          >
            <Text style={[styles.primaryActionText, { color: colors.accentForeground }]}>
              {action.label}
            </Text>
          </TouchableOpacity>
        )}

        {secondaryAction && (
          <TouchableOpacity
            style={[
              styles.secondaryAction,
              {
                borderColor: colors.borderSubtle,
                backgroundColor: colors.surfaceElevated,
              },
            ]}
            onPress={secondaryAction.onPress}
            activeOpacity={0.7}
            accessibilityLabel={secondaryAction.label}
          >
            <Text style={[styles.secondaryActionText, { color: colors.text }]}>
              {secondaryAction.label}
            </Text>
          </TouchableOpacity>
        )}

        {tertiaryAction && (
          <TouchableOpacity
            style={styles.tertiaryAction}
            onPress={tertiaryAction.onPress}
            activeOpacity={0.7}
            accessibilityLabel={tertiaryAction.label}
          >
            <Text style={[styles.tertiaryActionText, { color: colors.accent }]}>
              {tertiaryAction.label}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {hint && (
        <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>
      )}
    </View>
  );
}

function tr(t: (key: string) => string, key: string, fallback: string): string {
  const val = t(key);
  return val === key ? fallback : val;
}

export function EmptyLibraryState({
  onImport,
  onOpenGuide,
}: {
  onImport: () => void;
  onOpenGuide?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={tr(t, 'ui.emptyLibraryTitle', 'Your Library is Empty')}
      message={tr(t, 'ui.emptyLibraryMsg', 'A calm, private home for your books. Import EPUB, PDF, TXT, or archive folders stored locally on this device to begin reading.')}
      icon="bookmark"
      action={{ label: tr(t, 'ui.importFile', 'Import File'), onPress: onImport }}
      secondaryAction={
        onOpenGuide
          ? { label: tr(t, 'ui.howLiruneWorks', 'How Lirune Works'), onPress: onOpenGuide }
          : undefined
      }
      hint={tr(t, 'ui.emptyLibraryHint', 'Stored locally and privately on your device')}
    />
  );
}

export function EmptyCollectionsState({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={tr(t, 'ui.emptyCollectionsTitle', 'No Collections Yet')}
      message={tr(t, 'ui.emptyCollectionsMsg', 'Create collections to organize your books by genre, mood, author, or reading goal.')}
      icon="folder-open-outline"
      action={{ label: tr(t, 'ui.createCollection', 'Create Collection'), onPress: onCreate }}
    />
  );
}

export function EmptySearchState({
  query,
  onClearSearch,
}: {
  query: string;
  onClearSearch?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={tr(t, 'ui.noSearchMatches', 'No books match your search')}
      message={
        query.trim()
          ? tr(t, 'library.noBooksSearchDesc', `No books in your library match "${query}". Try searching by a different title or author.`)
          : 'Type in the search box to find books by title or author.'
      }
      icon="search-outline"
      action={onClearSearch ? { label: t('ui.clearSearch'), onPress: onClearSearch } : undefined}
    />
  );
}

export function EmptyFilterState({ onShowAll }: { onShowAll?: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('ui.noMatches')}
      message=""
      icon="filter-outline"
      action={onShowAll ? { label: t('ui.showAll'), onPress: onShowAll } : undefined}
    />
  );
}

export function EmptyFavoritesState({ onShowAll }: { onShowAll?: () => void }) {
  const { colors } = useThemeContext();
  const { t } = useTranslation();
  return (
    <EmptyState
      title={tr(t, 'ui.emptyFavoritesTitle', 'No Favorites Yet')}
      message={tr(t, 'ui.emptyFavoritesMsg', 'Tap the heart symbol on any book to add it to your favorites.')}
      icon="heart-outline"
      iconColor={colors.favorite}
      action={onShowAll ? { label: t('ui.showAll'), onPress: onShowAll } : undefined}
    />
  );
}

export function EmptyCollectionsFilterState() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={tr(t, 'ui.noBooksInCollectionTitle', 'No Books in Collection')}
      message={tr(t, 'ui.noBooksInCollectionMsg', "This collection doesn't have any books yet. Long press any book in your library to add it here.")}
      icon="folder-outline"
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    minHeight: 280,
  },
  iconOrb: {
    width: 76,
    height: 76,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.titleMedium,
    textAlign: 'center',
    marginBottom: Spacing.sm,
    letterSpacing: -0.3,
  },
  message: {
    ...Typography.bodyMedium,
    textAlign: 'center',
    marginBottom: Spacing.lg,
    maxWidth: 300,
  },
  actionContainer: {
    width: '100%',
    maxWidth: 260,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  primaryAction: {
    minHeight: 48,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  secondaryAction: {
    minHeight: 48,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tertiaryAction: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tertiaryActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
});