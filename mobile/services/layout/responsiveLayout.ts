export type LayoutClass = 'compact' | 'medium' | 'expanded' | 'large';

export const SIDE_RAIL_WIDTH = 84;
export const WIDE_SCREEN_OFF_DP = 640;
export const WIDE_SCREEN_ON_DP = 680;

export interface WindowLayout {
  width: number;
  height: number;
}

export interface TabletLayoutMetrics {
  width: number;
  height: number;
  fontScale: number;
  isLandscape: boolean;
  layoutClass: LayoutClass;
  isCompact: boolean;
  isTablet: boolean;
  hasSideRail: boolean;
  contentWidth: number;
  sheetMaxWidth: number | undefined;
  pageMaxWidth: number | undefined;
  horizontalPadding: number;
  thumbnailColumns: number;
  collectionColumns: number;
}

export function classifyLayout({ width }: WindowLayout): LayoutClass {
  const availableWidth = Math.max(0, width);
  if (availableWidth < 600) return 'compact';
  if (availableWidth < 840) return 'medium';
  if (availableWidth < 1200) return 'expanded';
  return 'large';
}

export function getContentWidth(windowWidth: number, hasSideRail: boolean): number {
  return Math.max(0, windowWidth - (hasSideRail ? SIDE_RAIL_WIDTH : 0));
}

export function getLibraryGridColumns(layout: LayoutClass, viewMode: 'grid' | 'list' | 'compact'): number {
  if (viewMode === 'list' || viewMode === 'compact') return 1;
  switch (layout) {
    case 'compact':
      return 2;
    case 'medium':
      return 3;
    case 'expanded':
      return 4;
    case 'large':
      return 5;
  }
}

export function getFolderGridColumns(layout: LayoutClass, viewMode: 'grid' | 'list'): number {
  if (viewMode === 'list') return 1;
  switch (layout) {
    case 'compact':
      return 3;
    case 'medium':
      return 4;
    case 'expanded':
      return 5;
    case 'large':
      return 6;
  }
}

export function getCollectionGridColumns(layout: LayoutClass): number {
  if (layout === 'compact') return 1;
  return layout === 'large' ? 3 : 2;
}

export function getThumbnailGridColumns(layout: LayoutClass): number {
  switch (layout) {
    case 'compact':
      return 3;
    case 'medium':
      return 4;
    case 'expanded':
      return 5;
    case 'large':
      return 6;
  }
}

export function getSheetMaxWidth(layout: LayoutClass): number | undefined {
  if (layout === 'compact') return undefined;
  return layout === 'medium' ? 620 : 680;
}

export function getPageMaxWidth(layout: LayoutClass): number | undefined {
  switch (layout) {
    case 'compact':
      return undefined;
    case 'medium':
      return 760;
    case 'expanded':
      return 920;
    case 'large':
      return 1080;
  }
}

export function getSidePanelWidth(windowWidth: number, kind: 'drawer' | 'settings'): number {
  if (kind === 'drawer') {
    return Math.min(340, Math.round(windowWidth * 0.82));
  }
  return windowWidth >= 840 ? 400 : Math.min(360, Math.floor(windowWidth * 0.88));
}

export function getReaderControlsWidth(width: number): number {
  return Math.min(Math.max(width - 24, 320), 720);
}

// Reserve Back, Bookmark, Settings and title space. Overflow itself needs a button.
export function getVisibleReaderActionCount(width: number, fontScale: number, actionCount: number): number {
  const capacity = Math.max(0, Math.floor((width - 16 - 112 * Math.max(1, fontScale)) / 48) - 3);
  return capacity >= actionCount ? actionCount : Math.max(0, capacity - 1);
}

export function resolveTabletMetrics({
  width,
  height,
  fontScale = 1,
  hasSideRail,
}: {
  width: number;
  height: number;
  fontScale?: number;
  hasSideRail: boolean;
}): TabletLayoutMetrics {
  const contentWidth = getContentWidth(width, hasSideRail);
  const layoutClass = classifyLayout({ width, height });
  const isCompact = layoutClass === 'compact';

  return {
    width,
    height,
    fontScale,
    isLandscape: width > height,
    layoutClass,
    isCompact,
    isTablet: !isCompact,
    hasSideRail,
    contentWidth,
    sheetMaxWidth: getSheetMaxWidth(layoutClass),
    pageMaxWidth: getPageMaxWidth(layoutClass),
    horizontalPadding: layoutClass === 'large' ? 32 : layoutClass === 'compact' ? 16 : 24,
    thumbnailColumns: getThumbnailGridColumns(layoutClass),
    collectionColumns: getCollectionGridColumns(layoutClass),
  };
}
