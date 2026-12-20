/**
 * Lirune Reader Mobile — Consistent Tap Zone Model
 *
 * Shared across EPUB, PDF, CBZ, CBR, and DjVu readers:
 * - Left edge (default 25%) -> prev (unless swapped -> next)
 * - Right edge (default 25%) -> next (unless swapped -> prev)
 * - Center -> toggleControls
 * - Disabled when disabled, in scrolled continuous flow, zoomed/pinch-panning,
 *   interacting with links/buttons, or selecting text.
 */

export const DEFAULT_TAP_ZONE_WIDTH_PERCENT = 25;
export const MIN_TAP_ZONE_WIDTH_PERCENT = 15;
export const MAX_TAP_ZONE_WIDTH_PERCENT = 40;

export type TapZoneAction = 'prev' | 'next' | 'toggleControls';

export interface TapZoneOptions {
  enabled?: boolean;
  swapped?: boolean;
  widthPercent?: number;
  isScrolledFlow?: boolean;
  isZoomed?: boolean;
  hasInteractiveTarget?: boolean;
  hasSelection?: boolean;
}

export function clampTapZoneWidthPercent(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_TAP_ZONE_WIDTH_PERCENT;
  return Math.max(
    MIN_TAP_ZONE_WIDTH_PERCENT,
    Math.min(MAX_TAP_ZONE_WIDTH_PERCENT, Math.round(num))
  );
}

export function resolveTapZoneAction(
  tapX: number,
  viewportWidth: number,
  options: TapZoneOptions = {}
): TapZoneAction {
  if (
    options.hasInteractiveTarget ||
    options.hasSelection ||
    options.isZoomed ||
    options.isScrolledFlow ||
    options.enabled === false
  ) {
    return 'toggleControls';
  }
  if (!Number.isFinite(tapX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return 'toggleControls';
  }

  const ratio = Math.min(1, Math.max(0, tapX / viewportWidth));
  const fraction = clampTapZoneWidthPercent(options.widthPercent) / 100;

  if (ratio < fraction) {
    return options.swapped ? 'next' : 'prev';
  }
  if (ratio > 1 - fraction) {
    return options.swapped ? 'prev' : 'next';
  }
  return 'toggleControls';
}
