/**
 * Lirune Mobile - Startup Init Gating and Settings Default Tests
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canHideSplashScreen,
  beginExternalIntent,
  endExternalIntent,
  hasActiveExternalIntent,
} from '../utils/initGating.ts';
import { validateAppTheme } from '../models/Book.ts';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('canHideSplashScreen: gates hiding until both settings and library are loaded', () => {
  assert.equal(canHideSplashScreen({ settingsLoaded: false, libraryLoaded: false }), false);
  assert.equal(canHideSplashScreen({ settingsLoaded: true, libraryLoaded: false }), false);
  assert.equal(canHideSplashScreen({ settingsLoaded: false, libraryLoaded: true }), false);
  assert.equal(canHideSplashScreen({ settingsLoaded: true, libraryLoaded: true }), true);
});

test('validateAppTheme: enforces valid theme options and defaults to system', () => {
  assert.equal(validateAppTheme('dark'), 'dark');
  assert.equal(validateAppTheme('light'), 'light');
  assert.equal(validateAppTheme('system'), 'system');
  assert.equal(validateAppTheme(undefined), 'system');
  assert.equal(validateAppTheme(null), 'system');
  assert.equal(validateAppTheme('invalid_theme'), 'system');
});

test('external intent tracking prevents +not-found from clobbering direct-open reader routing', () => {
  assert.equal(hasActiveExternalIntent(), false);
  beginExternalIntent();
  assert.equal(hasActiveExternalIntent(), true);
  endExternalIntent();
  endExternalIntent();
  assert.equal(hasActiveExternalIntent(), false);

  const notFoundSrc = fs.readFileSync(path.resolve(__dirname, '../app/+not-found.tsx'), 'utf8');
  assert.match(notFoundSrc, /hasActiveExternalIntent/);
  assert.match(notFoundSrc, /useReaderStore/);
});
