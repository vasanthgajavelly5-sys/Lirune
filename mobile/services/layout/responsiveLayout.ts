export type LayoutClass = 'compact' | 'medium' | 'expanded' | 'large';

export interface WindowLayout {
  width: number;
  height: number;
}

export function classifyLayout({ width, height }: WindowLayout): LayoutClass {
  const availableWidth = Math.max(0, width);
  if (availableWidth < 600) return 'compact';
  if (availableWidth < 840) return 'medium';
  if (availableWidth < 1200) return 'expanded';
  return 'large';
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

export function getReaderControlsWidth(width: number): number {
  return Math.min(Math.max(width - 24, 320), 720);
}
