import { useMemo } from 'react';
import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useLiruneNavigation } from '@/components/navigation/NavigationContext';
import {
  getFolderGridColumns,
  getLibraryGridColumns,
  resolveTabletMetrics,
  type TabletLayoutMetrics,
} from '@/services/layout/responsiveLayout';

export interface ResponsiveLayout extends TabletLayoutMetrics {
  pageContainerStyle: ViewStyle | undefined;
  sheetContainerStyle: ViewStyle | undefined;
  libraryColumns: (viewMode: 'grid' | 'list' | 'compact') => number;
  folderColumns: (viewMode: 'grid' | 'list') => number;
}

/**
 * Unified reactive tablet/split-screen layout helper combining live window
 * dimensions with actual side-rail navigation state.
 */
export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height, fontScale } = useWindowDimensions();
  const { isWideScreen: hasSideRail } = useLiruneNavigation();

  return useMemo(() => {
    const metrics = resolveTabletMetrics({ width, height, fontScale, hasSideRail });
    const pageContainerStyle: ViewStyle | undefined = metrics.pageMaxWidth
      ? { maxWidth: metrics.pageMaxWidth, width: '100%', alignSelf: 'center' }
      : undefined;
    const sheetContainerStyle: ViewStyle | undefined = metrics.sheetMaxWidth
      ? { maxWidth: metrics.sheetMaxWidth, width: '100%', alignSelf: 'center' }
      : undefined;

    return {
      ...metrics,
      pageContainerStyle,
      sheetContainerStyle,
      libraryColumns: (viewMode) => getLibraryGridColumns(metrics.layoutClass, viewMode),
      folderColumns: (viewMode) => getFolderGridColumns(metrics.layoutClass, viewMode),
    };
  }, [width, height, fontScale, hasSideRail]);
}
