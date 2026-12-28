import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SIDE_RAIL_WIDTH,
  classifyLayout,
  getCollectionGridColumns,
  getContentWidth,
  getFolderGridColumns,
  getLibraryGridColumns,
  getPageMaxWidth,
  getReaderControlsWidth,
  getSheetMaxWidth,
  getSidePanelWidth,
  getThumbnailGridColumns,
  getVisibleReaderActionCount,
  resolveTabletMetrics,
} from '../services/layout/responsiveLayout.ts';

test('responsive layout uses available window width classes', () => {
  assert.equal(classifyLayout({ width: 390, height: 844 }), 'compact');
  assert.equal(classifyLayout({ width: 768, height: 1024 }), 'medium');
  assert.equal(classifyLayout({ width: 1024, height: 768 }), 'expanded');
  assert.equal(classifyLayout({ width: 1440, height: 900 }), 'large');
});

test('library, folder, collection, and thumbnail columns scale across tablet breakpoints', () => {
  assert.equal(getLibraryGridColumns('compact', 'grid'), 2);
  assert.equal(getLibraryGridColumns('medium', 'grid'), 3);
  assert.equal(getLibraryGridColumns('expanded', 'grid'), 4);
  assert.equal(getLibraryGridColumns('large', 'grid'), 5);
  assert.equal(getLibraryGridColumns('large', 'list'), 1);

  assert.equal(getFolderGridColumns('compact', 'grid'), 3);
  assert.equal(getFolderGridColumns('medium', 'grid'), 4);
  assert.equal(getFolderGridColumns('expanded', 'grid'), 5);
  assert.equal(getFolderGridColumns('large', 'grid'), 6);
  assert.equal(getFolderGridColumns('expanded', 'list'), 1);

  assert.equal(getCollectionGridColumns('compact'), 1);
  assert.equal(getCollectionGridColumns('medium'), 2);
  assert.equal(getCollectionGridColumns('expanded'), 2);
  assert.equal(getCollectionGridColumns('large'), 3);

  assert.equal(getThumbnailGridColumns('compact'), 3);
  assert.equal(getThumbnailGridColumns('medium'), 4);
  assert.equal(getThumbnailGridColumns('expanded'), 5);
  assert.equal(getThumbnailGridColumns('large'), 6);
});

test('tablet content width, sheet bounds, page widths, and side panels resolve consistently', () => {
  assert.equal(getContentWidth(640, false), 640);
  assert.equal(getContentWidth(840, true), 840 - SIDE_RAIL_WIDTH);

  assert.equal(getSheetMaxWidth('compact'), undefined);
  assert.equal(getSheetMaxWidth('medium'), 620);
  assert.equal(getSheetMaxWidth('expanded'), 680);

  assert.equal(getPageMaxWidth('compact'), undefined);
  assert.equal(getPageMaxWidth('medium'), 760);
  assert.equal(getPageMaxWidth('expanded'), 920);
  assert.equal(getPageMaxWidth('large'), 1080);

  assert.equal(getSidePanelWidth(390, 'drawer'), 320);
  assert.equal(getSidePanelWidth(1024, 'drawer'), 340);
  assert.equal(getSidePanelWidth(390, 'settings'), 343);
  assert.equal(getSidePanelWidth(1024, 'settings'), 400);

  const splitScreenTablet = resolveTabletMetrics({ width: 640, height: 900, hasSideRail: false });
  assert.equal(splitScreenTablet.isTablet, true);
  assert.equal(splitScreenTablet.contentWidth, 640);

  const wideTablet = resolveTabletMetrics({ width: 1280, height: 800, hasSideRail: true });
  assert.equal(wideTablet.layoutClass, 'large');
  assert.equal(wideTablet.contentWidth, 1280 - SIDE_RAIL_WIDTH);
  assert.equal(wideTablet.horizontalPadding, 32);
  assert.equal(wideTablet.collectionColumns, 3);
});

test('auto-scroll and reader controls remain bounded on large screens', () => {
  assert.equal(getReaderControlsWidth(320), 320);
  assert.equal(getReaderControlsWidth(1024), 720);
  assert.equal(getReaderControlsWidth(1440), 720);
});

test('reader actions reserve an overflow target and respond to text scale', () => {
  assert.equal(getVisibleReaderActionCount(320, 1, 3), 0);
  assert.equal(getVisibleReaderActionCount(390, 1, 3), 1);
  assert.equal(getVisibleReaderActionCount(480, 1, 3), 3);
  assert.equal(getVisibleReaderActionCount(480, 2, 3), 1);
  assert.equal(getVisibleReaderActionCount(320, 1, 0), 0);
});
