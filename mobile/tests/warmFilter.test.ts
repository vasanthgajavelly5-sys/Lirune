import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeWarmOverlayAlpha,
  formatClockMinutes,
  isWithinWarmSchedule,
  shiftClockMinutes,
} from '../services/reader/warmFilter.ts';
import { validateReaderSettings } from '../models/Book.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('3.5 warm filter schedule handles daytime windows and midnight wrap correctly', () => {
  // Overnight 21:00 (1260) -> 06:00 (360)
  assert.equal(isWithinWarmSchedule(20 * 60 + 59, 21 * 60, 6 * 60), false);
  assert.equal(isWithinWarmSchedule(21 * 60, 21 * 60, 6 * 60), true);
  assert.equal(isWithinWarmSchedule(23 * 60 + 45, 21 * 60, 6 * 60), true);
  assert.equal(isWithinWarmSchedule(0, 21 * 60, 6 * 60), true);
  assert.equal(isWithinWarmSchedule(5 * 60 + 59, 21 * 60, 6 * 60), true);
  assert.equal(isWithinWarmSchedule(6 * 60, 21 * 60, 6 * 60), false);
  assert.equal(isWithinWarmSchedule(13 * 60, 21 * 60, 6 * 60), false);

  // Daytime 08:00 (480) -> 17:00 (1020)
  assert.equal(isWithinWarmSchedule(7 * 60, 8 * 60, 17 * 60), false);
  assert.equal(isWithinWarmSchedule(10 * 60, 8 * 60, 17 * 60), true);
  assert.equal(isWithinWarmSchedule(17 * 60, 8 * 60, 17 * 60), false);

  assert.equal(shiftClockMinutes(23 * 60 + 45, 30), 15);
  assert.equal(shiftClockMinutes(15, -30), 23 * 60 + 45);
  assert.equal(formatClockMinutes(21 * 60 + 5), '21:05');
});

test('3.5 computeWarmOverlayAlpha respects manual toggle, intensity, schedule, and validateReaderSettings', () => {
  const manualOn = validateReaderSettings({ warmFilterEnabled: true, warmFilterIntensity: 50 });
  assert.equal(manualOn.warmFilterEnabled, true);
  assert.equal(manualOn.warmFilterIntensity, 50);
  assert.ok(computeWarmOverlayAlpha(manualOn) > 0.2 && computeWarmOverlayAlpha(manualOn) < 0.22);

  const manualOff = validateReaderSettings({ warmFilterEnabled: false, warmFilterIntensity: 80 });
  assert.equal(computeWarmOverlayAlpha(manualOff), 0);

  const scheduled = validateReaderSettings({
    warmFilterEnabled: false,
    warmFilterIntensity: 100,
    warmFilterScheduleEnabled: true,
    warmFilterStartMinutes: 22 * 60,
    warmFilterEndMinutes: 5 * 60,
  });
  const at23 = new Date(2026, 0, 1, 23, 0, 0);
  const at04 = new Date(2026, 0, 1, 4, 0, 0);
  const at12 = new Date(2026, 0, 1, 12, 0, 0);
  assert.equal(computeWarmOverlayAlpha(scheduled, at23), 0.42);
  assert.equal(computeWarmOverlayAlpha(scheduled, at04), 0.42);
  assert.equal(computeWarmOverlayAlpha(scheduled, at12), 0);
});

test('3.5 WarmFilterOverlay is non-interactive beside BrightnessEdgeOverlay and previewed live in SettingsSheet', () => {
  const overlaySrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/WarmFilterOverlay.tsx'), 'utf8');
  const readerSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/reader.tsx'), 'utf8');
  const settingsSheetSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/SettingsSheet.tsx'), 'utf8');

  assert.match(overlaySrc, /pointerEvents="none"/);
  assert.match(readerSrc, /<BrightnessEdgeOverlay[\s\S]*?<WarmFilterOverlay settings=\{effectiveSettings\}/);
  assert.match(settingsSheetSrc, /<WarmFilterOverlay settings=\{settings\}/);
  assert.match(settingsSheetSrc, /Warm Light Filter/);
  assert.match(settingsSheetSrc, /Night Schedule/);
});
