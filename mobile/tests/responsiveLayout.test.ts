import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyLayout,
  getLibraryGridColumns,
  getReaderControlsWidth,
} from '../services/layout/responsiveLayout.ts';

test('responsive layout uses available window width classes', () => {
  assert.equal(classifyLayout({ width: 390, height: 844 }), 'compact');
  assert.equal(classifyLayout({ width: 768, height: 1024 }), 'medium');
  assert.equal(classifyLayout({ width: 1024, height: 768 }), 'expanded');
  assert.equal(classifyLayout({ width: 1440, height: 900 }), 'large');
});

test('library grid columns increase for wider split-screen and tablet windows', () => {
  assert.equal(getLibraryGridColumns('compact', 'grid'), 2);
  assert.equal(getLibraryGridColumns('medium', 'grid'), 3);
  assert.equal(getLibraryGridColumns('expanded', 'grid'), 4);
  assert.equal(getLibraryGridColumns('large', 'grid'), 5);
  assert.equal(getLibraryGridColumns('large', 'list'), 1);
});

test('auto-scroll and reader controls remain bounded on large screens', () => {
  assert.equal(getReaderControlsWidth(320), 320);
  assert.equal(getReaderControlsWidth(1024), 720);
  assert.equal(getReaderControlsWidth(1440), 720);
});
