import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TAP_ZONE_WIDTH_PERCENT,
  MAX_TAP_ZONE_WIDTH_PERCENT,
  MIN_TAP_ZONE_WIDTH_PERCENT,
  clampTapZoneWidthPercent,
  resolveTapZoneAction,
} from '../services/reader/tapZones.ts';

test('clampTapZoneWidthPercent enforces range and default 25%', () => {
  assert.equal(clampTapZoneWidthPercent(undefined), DEFAULT_TAP_ZONE_WIDTH_PERCENT);
  assert.equal(clampTapZoneWidthPercent('bad'), DEFAULT_TAP_ZONE_WIDTH_PERCENT);
  assert.equal(clampTapZoneWidthPercent(5), MIN_TAP_ZONE_WIDTH_PERCENT);
  assert.equal(clampTapZoneWidthPercent(80), MAX_TAP_ZONE_WIDTH_PERCENT);
  assert.equal(clampTapZoneWidthPercent(30), 30);
});

test('resolveTapZoneAction maps default 25/50/25 zones consistently across portrait and rotated landscape widths', () => {
  // Portrait 400px: <100 prev, 100..300 controls, >300 next
  assert.equal(resolveTapZoneAction(50, 400), 'prev');
  assert.equal(resolveTapZoneAction(200, 400), 'toggleControls');
  assert.equal(resolveTapZoneAction(360, 400), 'next');

  // Landscape rotation 800px: <200 prev, 200..600 controls, >600 next
  assert.equal(resolveTapZoneAction(150, 800), 'prev');
  assert.equal(resolveTapZoneAction(350, 800), 'toggleControls');
  assert.equal(resolveTapZoneAction(720, 800), 'next');
});

test('resolveTapZoneAction respects swap toggle, custom zone width, and disable conditions', () => {
  assert.equal(resolveTapZoneAction(40, 400, { swapped: true }), 'next');
  assert.equal(resolveTapZoneAction(360, 400, { swapped: true }), 'prev');
  assert.equal(resolveTapZoneAction(120, 400, { widthPercent: 35 }), 'prev');

  // Disabled when disabled, scrolled flow, zoomed, interactive link, or text selection active
  assert.equal(resolveTapZoneAction(20, 400, { enabled: false }), 'toggleControls');
  assert.equal(resolveTapZoneAction(20, 400, { isScrolledFlow: true }), 'toggleControls');
  assert.equal(resolveTapZoneAction(380, 400, { isZoomed: true }), 'toggleControls');
  assert.equal(resolveTapZoneAction(20, 400, { hasInteractiveTarget: true }), 'toggleControls');
  assert.equal(resolveTapZoneAction(380, 400, { hasSelection: true }), 'toggleControls');
});
