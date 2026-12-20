import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  emitPageNavigation,
  mapVolumeKeyToDirection,
  subscribePageNavigation,
} from '../services/reader/pageNavigationBus.ts';
import { validateReaderSettings } from '../models/Book.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('3.4 volumeKeyPageTurn settings validation and direction mapping', () => {
  const defaults = validateReaderSettings({});
  assert.equal(defaults.volumeKeyPageTurn, false);
  assert.equal(defaults.volumeKeyReverse, false);

  const enabled = validateReaderSettings({ volumeKeyPageTurn: true, volumeKeyReverse: true });
  assert.equal(enabled.volumeKeyPageTurn, true);
  assert.equal(enabled.volumeKeyReverse, true);

  assert.equal(mapVolumeKeyToDirection('down', false), 'next');
  assert.equal(mapVolumeKeyToDirection('up', false), 'prev');
  assert.equal(mapVolumeKeyToDirection('down', true), 'prev');
  assert.equal(mapVolumeKeyToDirection('up', true), 'next');
});

test('3.4 pageNavigationBus dispatches directions to matching book readers and unsubscribes cleanly', () => {
  const seen: string[] = [];
  const off = subscribePageNavigation((cmd) => {
    seen.push(`${cmd.bookId}:${cmd.direction}:${cmd.source}`);
  });
  emitPageNavigation({ bookId: 'b1', direction: 'next', source: 'volume' });
  emitPageNavigation({ bookId: 'b1', direction: 'prev', source: 'volume' });
  off();
  emitPageNavigation({ bookId: 'b1', direction: 'next', source: 'volume' });

  assert.deepEqual(seen, ['b1:next:volume', 'b1:prev:volume']);
});

test('3.4 volume-key capture, settings UI, and paged/scrolled readers are wired', () => {
  const readerSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/reader.tsx'), 'utf8');
  const settingsSheetSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/SettingsSheet.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/settings.tsx'), 'utf8');
  const epubSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/EpubReaderView.tsx'), 'utf8');
  const pdfSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/PdfReaderView.tsx'), 'utf8');
  const cbzSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/CbzReaderView.tsx'), 'utf8');
  const cbrSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/CbrReaderView.tsx'), 'utf8');
  const djvuSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/DjvuReaderView.tsx'), 'utf8');
  const autoScrollSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'hooks/useAutoScroll.ts'), 'utf8');
  const docSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/epub/readerDocument.ts'), 'utf8');

  assert.match(readerSrc, /nativeVolumeKeys\.setCaptureVolumeKeys\(shouldCaptureVolumeKeys\)/);
  assert.match(readerSrc, /ev\.repeatCount > 0 && now - lastTurnAt < 200/);
  assert.match(settingsSheetSrc, /Volume Keys Turn Pages/);
  assert.match(settingsSheetSrc, /Reverse Volume Keys/);
  assert.match(settingsSrc, /Volume Keys Turn Pages/);
  assert.match(settingsSrc, /Reverse Volume Keys/);

  assert.match(docSrc, /step:\s*function\s*\(delta\)/);
  assert.match(epubSrc, /__lirunePager\.step/);
  assert.match(pdfSrc, /subscribePageNavigation/);
  assert.match(cbzSrc, /subscribePageNavigation/);
  assert.match(cbrSrc, /subscribePageNavigation/);
  assert.match(djvuSrc, /subscribePageNavigation/);
  assert.match(autoScrollSrc, /subscribePageNavigation/);
});
