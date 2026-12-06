import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import {
  MIN_AUTO_SCROLL_SPEED,
  MAX_AUTO_SCROLL_SPEED,
  DEFAULT_AUTO_SCROLL_SPEED,
  clampAutoScrollSpeed,
  stepAutoScrollSpeed,
  computeElapsedScrollStep,
  computeReducedMotionStepIntervalMs,
  getMobileAutoScrollCapability,
  buildWebViewAutoScrollScript,
  toggleAutoScrollStatus,
} from '../services/reader/autoScroll.ts';
import { DEFAULT_READER_SETTINGS, validateReaderSettings } from '../models/Book.ts';

test('Mobile Auto-Scroll speed clamping, stepping, and defaults', () => {
  assert.equal(MIN_AUTO_SCROLL_SPEED, 10);
  assert.equal(MAX_AUTO_SCROLL_SPEED, 300);
  assert.equal(DEFAULT_AUTO_SCROLL_SPEED, 55);
  assert.equal(DEFAULT_READER_SETTINGS.autoScrollSpeed, 55);
  assert.equal(DEFAULT_READER_SETTINGS.autoScrollRememberSpeed, true);

  assert.equal(clampAutoScrollSpeed(undefined), 55);
  assert.equal(clampAutoScrollSpeed(-20), 10);
  assert.equal(clampAutoScrollSpeed(5000), 300);
  assert.equal(stepAutoScrollSpeed(55, -10), 45);
  assert.equal(stepAutoScrollSpeed(295, 20), 300);
});

test('Mobile Auto-Scroll elapsed-time stepping preserves subpixel speed across refresh rates', () => {
  const simulate = (dtMs: number, count: number, speed: number) => {
    let carry = 0;
    let moved = 0;
    for (let i = 0; i < count; i++) {
      const step = computeElapsedScrollStep(carry, speed, dtMs);
      carry = step.carryPx;
      moved += step.deltaPx;
    }
    return moved + carry;
  };

  assert.ok(Math.abs(simulate(16.6667, 60, 12) - 12) < 0.25);
  assert.ok(Math.abs(simulate(8.3333, 120, 12) - 12) < 0.25);
  assert.equal(computeReducedMotionStepIntervalMs(50, 100), 2000);
});

test('Auto-Scroll toolbar state toggles running and paused without changing the active session', () => {
  const transitions = [
    toggleAutoScrollStatus('inactive'),
    toggleAutoScrollStatus('running'),
    toggleAutoScrollStatus('paused'),
    toggleAutoScrollStatus('running'),
  ];
  assert.deepEqual(transitions, ['running', 'paused', 'running', 'paused']);
});

test('validateReaderSettings handles invalid and persisted Auto-Scroll settings safely', () => {
  const invalid = validateReaderSettings({ autoScrollSpeed: 'bad', autoScrollRememberSpeed: 'nope' });
  assert.equal(invalid.autoScrollSpeed, 55);
  assert.equal(invalid.autoScrollRememberSpeed, true);

  const clamped = validateReaderSettings({ autoScrollSpeed: 999, autoScrollRememberSpeed: false });
  assert.equal(clamped.autoScrollSpeed, 300);
  assert.equal(clamped.autoScrollRememberSpeed, false);
});

test('getMobileAutoScrollCapability accurately classifies paginated, image, and continuous engines', () => {
  assert.equal(getMobileAutoScrollCapability('epub', 'paginated').supported, false);
  assert.equal(getMobileAutoScrollCapability('epub', 'scrolled').supported, true);
  assert.equal(getMobileAutoScrollCapability('kepub', 'scrolled').supported, true);

  for (const disabledFormat of ['pdf', 'djvu', 'cbz', 'cbr', 'cbt', 'cb7', 'jpg', 'png', 'svg', 'heic']) {
    const cap = getMobileAutoScrollCapability(disabledFormat, 'scrolled');
    assert.equal(cap.supported, false, `${disabledFormat} must be disabled on Android`);
    assert.ok(cap.reason && cap.reason.length > 0);
  }

  for (const scrollableFormat of [
    'txt', 'md', 'html', 'fb2', 'fbz', 'mobi', 'azw3', 'docx', 'doc', 'odt', 'rtf',
    'chm', 'xlsx', 'xls', 'csv', 'pptx', 'odp', 'eml', 'msg', 'mbox', 'pst', 'json',
    'xml', 'yaml', 'pages', 'numbers', 'key', 'xps', 'vcf', 'ics',
  ]) {
    assert.equal(getMobileAutoScrollCapability(scrollableFormat, 'paginated').supported, true);
  }
});

test('WebView Auto-Scroll script prevents duplicate loops, preserves speed, pauses on swipe/selection, and stops at end', () => {
  let rafSeq = 1;
  const rafs = new Map<number, (now: number) => void>();
  let now = 1000;
  const posted: any[] = [];
  const docListeners = new Map<string, ((e: any) => void)[]>();
  let selectedText = '';

  const win: any = {
    innerHeight: 500,
    scrollY: 0,
    addEventListener: () => {},
    scrollBy: (xOrOpts: number | { top?: number }, y?: number) => {
      const dy = typeof xOrOpts === 'object' ? (xOrOpts.top || 0) : (y || 0);
      win.scrollY = Math.min(400, Math.max(0, win.scrollY + dy));
    },
    getSelection: () => selectedText,
    ReactNativeWebView: {
      postMessage: (raw: string) => posted.push(JSON.parse(raw)),
    },
  };
  const ctx: any = {
    window: win,
    document: {
      documentElement: { scrollHeight: 900 },
      body: { scrollHeight: 900 },
      addEventListener: (name: string, fn: (e: any) => void) => {
        const list = docListeners.get(name) || [];
        list.push(fn);
        docListeners.set(name, list);
      },
    },
    performance: { now: () => now },
    requestAnimationFrame: (cb: (ts: number) => void) => {
      const id = rafSeq++;
      rafs.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id: number) => { rafs.delete(id); },
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(
    buildWebViewAutoScrollScript({ status: 'running', speed: 100, reducedMotion: false, revision: 1 }),
    ctx
  );
  assert.equal(rafs.size, 1);
  assert.ok(posted.some((event) => event.type === 'autoScrollReady' && event.ready));

  // Speed change updates rate without creating a second RAF loop.
  vm.runInNewContext(
    buildWebViewAutoScrollScript({ status: 'running', speed: 200, reducedMotion: false, revision: 2 }),
    ctx
  );
  assert.equal(rafs.size, 1);

  const tick1 = [...rafs.values()][0];
  rafs.clear();
  now += 50;
  tick1(now);
  assert.equal(win.scrollY, 10);

  // Selecting text pauses immediately without fighting the user.
  selectedText = 'hello world';
  docListeners.get('selectionchange')?.forEach((fn) => fn({}));
  assert.equal(rafs.size, 0);
  assert.equal(posted[posted.length - 1]?.status, 'paused');

  // Swipe scroll (>8px) pauses immediately; stationary tap (<=8px) does not pause.
  selectedText = '';
  vm.runInNewContext(
    buildWebViewAutoScrollScript({ status: 'running', speed: 100, reducedMotion: false, revision: 3 }),
    ctx
  );
  docListeners.get('touchstart')?.forEach((fn) => fn({ touches: [{ clientY: 200 }] }));
  docListeners.get('touchmove')?.forEach((fn) => fn({ touches: [{ clientY: 196 }] }));
  assert.equal(rafs.size, 1);
  docListeners.get('touchmove')?.forEach((fn) => fn({ touches: [{ clientY: 160 }] }));
  assert.equal(rafs.size, 0);

  // Reach document bottom: stops cleanly without wrapping back to 0.
  win.scrollY = 395;
  vm.runInNewContext(
    buildWebViewAutoScrollScript({ status: 'running', speed: 200, reducedMotion: false, revision: 4 }),
    ctx
  );
  const endTick = [...rafs.values()][0];
  rafs.clear();
  now += 50;
  endTick(now);
  assert.equal(win.scrollY, 400);
  assert.equal(rafs.size, 0);
  assert.equal(posted[posted.length - 1]?.status, 'ended');
});

test('WebView Auto-Scroll readiness changes with document layout without polling', () => {
  const posted: any[] = [];
  const observers: { callback: () => void }[] = [];
  const win: any = {
    innerHeight: 500,
    scrollY: 0,
    addEventListener: () => {},
    scrollBy: () => {},
    ReactNativeWebView: {
      postMessage: (raw: string) => posted.push(JSON.parse(raw)),
    },
  };
  const body = { scrollHeight: 500 };
  class TestResizeObserver {
    callback: () => void;
    constructor(callback: () => void) {
      this.callback = callback;
      observers.push(this);
    }
    observe() {}
  }
  const ctx: any = {
    window: win,
    document: {
      documentElement: { scrollHeight: 500 },
      body,
      addEventListener: () => {},
    },
    ResizeObserver: TestResizeObserver,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    performance: { now: () => 1000 },
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(
    buildWebViewAutoScrollScript({ status: 'inactive', speed: 55, reducedMotion: false, revision: 1 }),
    ctx
  );
  assert.equal(posted[posted.length - 1]?.ready, false);

  body.scrollHeight = 900;
  observers.forEach((observer) => observer.callback());
  assert.equal(posted[posted.length - 1]?.ready, true);
  assert.equal(posted.filter((event) => event.type === 'autoScrollReady' && event.ready).length, 1);
});

test('Android UI components wire AutoScrollBar, ReaderControls, SettingsSheet, and all WebView readers cleanly', () => {
  const mobileRoot = path.resolve(import.meta.dirname, '..');
  const readerScreen = fs.readFileSync(path.join(mobileRoot, 'app', 'reader.tsx'), 'utf8');
  const controls = fs.readFileSync(path.join(mobileRoot, 'components', 'reader', 'ReaderControls.tsx'), 'utf8');
  const bar = fs.readFileSync(path.join(mobileRoot, 'components', 'reader', 'AutoScrollBar.tsx'), 'utf8');

  assert.ok(readerScreen.includes('<AutoScrollBar'));
  assert.ok(readerScreen.includes('onToggleAutoScroll={handleToggleAutoScrollToolbar}'));
  assert.ok(readerScreen.includes('toggleAutoScrollStatus(autoScrollStatusRef.current)'));
  assert.ok(readerScreen.includes('autoScrollCapability.supported && autoScrollReady'));
  assert.ok(!readerScreen.includes('setIsAutoScrollBarVisible((visible) => !visible)'));
  assert.ok(controls.includes('accessibilityHint={autoScrollReason}'));
  assert.ok(controls.includes('<Feather') && controls.includes('name="chevrons-down"'), 'Android toolbar must render Feather chevrons-down icon');
  assert.ok(!controls.includes('swap-vertical-outline'), 'Old swap-vertical-outline icon must be replaced');
  assert.ok(!controls.includes('pause-circle-outline'), 'Running state must retain chevrons-down icon');
  assert.ok(bar.includes('accessibilityRole="adjustable"'));

  // Regression guard: saving remembered speed updates baseReaderSettings.autoScrollSpeed;
  // the book-switch reset effect must depend only on [currentBook?.id], not speed.
  assert.match(
    readerScreen,
    /setAutoScrollStatusSynced\('inactive'\);\s*setIsAutoScrollBarVisible\(false\);\s*setAutoScrollPauseReason\(''\);\s*setAutoScrollSpeed\(defaultAutoScrollSpeedRef\.current\);\s*\}, \[currentBook\?\.id, setAutoScrollStatusSynced\]\);/
  );
});
