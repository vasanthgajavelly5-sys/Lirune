export interface PptxSlideSize {
  cx: number;
  cy: number;
}

export type PptxThemeColors = Record<string, string>;

export function parseThemeColors(themeXml: string): PptxThemeColors;
export function parseSlideSize(presXml: string): PptxSlideSize;
export function hasPositionedLayout(slideXml: string): boolean;
export function renderSlideHtml(options: {
  slideXml: string;
  slideSize?: PptxSlideSize;
  themeColors?: PptxThemeColors;
  slideImageMap?: Record<string, string>;
  layoutXml?: string;
  masterXml?: string;
}): string | null;

declare const pptxCanvas: {
  parseThemeColors: typeof parseThemeColors;
  parseSlideSize: typeof parseSlideSize;
  hasPositionedLayout: typeof hasPositionedLayout;
  renderSlideHtml: typeof renderSlideHtml;
};

export default pptxCanvas;
