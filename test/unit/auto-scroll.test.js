'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..');
const AutoScroll = require(path.join(root, 'js', 'autoScroll.js'));

function loadSettingsInSandbox() {
  const code = fs.readFileSync(path.join(root, 'js', 'settings.js'), 'utf8');
  const ctx = {
    window: {},
    document: { querySelectorAll: () => [], getElementById: () => null, addEventListener: () => {} },
    NoveraDB: { getPref: async () => null, setPref: async () => {} },
    module: { exports: {} },
    console
  };
  vm.runInNewContext(code, ctx);
  return ctx.module.exports;
}

test('AutoScroll constants, clamping, and speed step helpers', () => {
  assert.equal(AutoScroll.MIN_SPEED, 10);
  assert.equal(AutoScroll.MAX_SPEED, 300);
  assert.equal(AutoScroll.DEFAULT_SPEED, 55);
  assert.equal(AutoScroll.clampSpeed(Number.NaN), 55);
  assert.equal(AutoScroll.clampSpeed(2), 10);
  assert.equal(AutoScroll.clampSpeed(999), 300);
  assert.equal(AutoScroll.clampSpeed(84.6), 85);
  assert.equal(AutoScroll.stepSpeed(55, 10), 65);
  assert.equal(AutoScroll.stepSpeed(10, -25), 10);
  assert.equal(AutoScroll.stepSpeed(295, 20), 300);
});

test('AutoScroll elapsed-time stepping produces identical distance across 60Hz and 120Hz', () => {
  const runAtHz = (hz, speedPxPerSec, durationMs) => {
    const dt = 1000 / hz;
    const frames = Math.round(durationMs / dt);
    let carry = 0;
    let totalMoved = 0;
    for (let i = 0; i < frames; i++) {
      const step = AutoScroll.computeElapsedScrollStep(carry, speedPxPerSec, dt);
      carry = step.carryPx;
      totalMoved += step.deltaPx;
    }
    return totalMoved + carry;
  };

  // Slow speed (10 px/s) would completely stall under integer truncation at 120Hz without carry.
  const d60Slow = runAtHz(60, 10, 2000);
  const d120Slow = runAtHz(120, 10, 2000);
  assert.ok(Math.abs(d60Slow - 20) < 0.25, `expected ~20px at 60Hz, got ${d60Slow}`);
  assert.ok(Math.abs(d120Slow - 20) < 0.25, `expected ~20px at 120Hz, got ${d120Slow}`);

  // Fast speed (140 px/s) across 60Hz vs 120Hz.
  const d60Fast = runAtHz(60, 140, 1000);
  const d120Fast = runAtHz(120, 140, 1000);
  assert.ok(Math.abs(d60Fast - d120Fast) < 1.5);

  // Huge frame gap (>100ms) is clamped so background wakeups never jump suddenly.
  const spiked = AutoScroll.computeElapsedScrollStep(0, 100, 2500);
  assert.equal(spiked.dtMs, 100);
  assert.equal(spiked.deltaPx, 10);
});

test('AutoScroll reduced-motion step interval scales cleanly with speed', () => {
  const slowMs = AutoScroll.computeReducedMotionStepIntervalMs(30, 150);
  const fastMs = AutoScroll.computeReducedMotionStepIntervalMs(150, 150);
  assert.equal(slowMs, 5000);
  assert.equal(fastMs, 1000);
});

test('ReaderSettings initializes, normalizes, and clamps Auto-Scroll preferences', async () => {
  const ReaderSettings = loadSettingsInSandbox();
  assert.equal(ReaderSettings.defaults().autoScrollSpeed, 55);
  assert.equal(ReaderSettings.defaults().autoScrollRememberSpeed, true);

  let savedPrefs = null;
  const code = fs.readFileSync(path.join(root, 'js', 'settings.js'), 'utf8');
  const ctx = {
    window: {},
    document: { querySelectorAll: () => [], getElementById: () => null, addEventListener: () => {} },
    NoveraDB: {
      getPref: async (key) => (key === 'readerSettings' ? { autoScrollSpeed: 9999, autoScrollRememberSpeed: false } : null),
      setPref: async (_k, v) => { savedPrefs = v; }
    },
    setTimeout,
    clearTimeout,
    module: { exports: {} },
    console
  };
  vm.runInNewContext(code, ctx);
  await ctx.module.exports.init();
  const s = ctx.module.exports.getSettings();
  assert.equal(s.autoScrollSpeed, 300);
  assert.equal(s.autoScrollRememberSpeed, false);
  ctx.module.exports.setSetting('autoScrollSpeed', 2);
  assert.equal(ctx.module.exports.getSettings().autoScrollSpeed, 10);
  assert.equal(savedPrefs, null); // persisted asynchronously via setSetting timer, no crash
  await ctx.module.exports.unloadBookSettings();
  assert.equal(savedPrefs?.autoScrollSpeed, 10, 'pending Auto-Scroll speed must flush on book close/switch');
});

test('Desktop AutoScroll lifecycle: single RAF loop, pause/resume position preservation, end stop, and cleanup', () => {
  const code = fs.readFileSync(path.join(root, 'js', 'autoScroll.js'), 'utf8');
  let nextRafId = 1;
  const rafQueue = new Map();
  let nowMs = 1000;
  let toastMsg = '';
  let hiddenOverlay = false;

  const containerListeners = new Map();
  const viewport = {
    scrollTop: 0,
    scrollHeight: 1000,
    clientHeight: 500,
    addEventListener(type, fn) { containerListeners.set(type, fn); },
    removeEventListener(type) { containerListeners.delete(type); }
  };

  let supported = true;
  const ctx = {
    window: {
      addEventListener: () => {},
      matchMedia: () => ({ matches: false })
    },
    document: {
      hidden: false,
      addEventListener: () => {},
      getElementById: () => null,
      querySelector: () => (hiddenOverlay ? {} : null),
      getSelection: () => null
    },
    performance: { now: () => nowMs },
    requestAnimationFrame: (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id) => { rafQueue.delete(id); },
    setTimeout,
    clearTimeout,
    AppPrefs: { getAll: () => ({ reduceMotion: false }) },
    ReaderSettings: {
      getSettings: () => ({ autoScrollSpeed: 100, autoScrollRememberSpeed: true, flow: 'scrolled' }),
      setSetting: () => {}
    },
    Reader: {
      getAdapter: () => ({
        supportsAutoScroll: () => (supported ? { supported: true } : { supported: false, reason: 'Fixed view' }),
        getScrollContainer: () => (supported ? viewport : null)
      })
    },
    Utils: { toast: (msg) => { toastMsg = msg; } },
    LiruneAutoScrollState: require(path.join(root, 'js', 'autoScrollState.js')),
    module: { exports: {} },
    console
  };

  vm.runInNewContext(code, ctx);
  const controller = ctx.module.exports;

  viewport.scrollHeight = viewport.clientHeight;
  assert.equal(controller.getCapability().supported, false, 'Auto-Scroll must wait until the viewport can scroll');
  assert.equal(controller.start({ notify: false }), false, 'Auto-Scroll must not start before content is scrollable');
  viewport.scrollHeight = 1000;
  controller.syncAvailability();

  // Start and verify no duplicate RAF loop
  assert.equal(controller.start(), true);
  assert.equal(controller.getState().status, 'running');
  assert.equal(rafQueue.size, 1);

  // The toolbar action pauses and resumes instead of hiding the controls.
  assert.equal(controller.toggleToolbarAction(), true);
  assert.equal(controller.getState().status, 'paused');
  assert.equal(controller.getState().panelVisible, true);
  assert.equal(rafQueue.size, 0);
  assert.equal(controller.toggleToolbarAction(), true);
  assert.equal(controller.getState().status, 'running');
  assert.equal(controller.getState().panelVisible, true);
  assert.equal(rafQueue.size, 1);

  // Trying to resume while already running must not enqueue a second RAF
  assert.equal(controller.resume(), false);
  assert.equal(rafQueue.size, 1);

  // Step 50ms at 100 px/s -> +5px
  const firstCb = [...rafQueue.values()][0];
  rafQueue.clear();
  nowMs += 50;
  firstCb(nowMs);
  assert.equal(viewport.scrollTop, 5);
  assert.equal(rafQueue.size, 1);

  // Immediate speed update without restarting loop (200 px/s * 50ms -> +10px)
  controller.setSpeed(200);
  const secondCb = [...rafQueue.values()][0];
  rafQueue.clear();
  nowMs += 50;
  secondCb(nowMs);
  assert.equal(viewport.scrollTop, 15);

  // Manual wheel pauses and cancels RAF cleanly while keeping scrollTop
  containerListeners.get('wheel')();
  assert.equal(controller.getState().status, 'paused');
  assert.equal(rafQueue.size, 0);
  assert.equal(viewport.scrollTop, 15);

  // Resume continues from exact position (15px)
  assert.equal(controller.resume(), true);
  assert.equal(rafQueue.size, 1);

  // Opening overlay pauses cleanly
  hiddenOverlay = true;
  const thirdCb = [...rafQueue.values()][0];
  rafQueue.clear();
  nowMs += 50;
  thirdCb(nowMs);
  assert.equal(controller.getState().status, 'paused');
  assert.equal(rafQueue.size, 0);
  hiddenOverlay = false;

  // Dismissing panel keeps session active/paused
  controller.showPanel();
  assert.equal(controller.getState().panelVisible, true);
  controller.hidePanel();
  assert.equal(controller.getState().panelVisible, false);
  assert.equal(controller.getState().status, 'paused');

  // Reach end of document: stops cleanly without wrapping to 0
  viewport.scrollTop = 496; // maxScroll = 500
  assert.equal(controller.resume(), true);
  const endCb = [...rafQueue.values()][0];
  rafQueue.clear();
  nowMs += 50; // +10px hits 500
  endCb(nowMs);
  assert.equal(viewport.scrollTop, 500);
  assert.equal(controller.getState().status, 'inactive');
  assert.equal(rafQueue.size, 0);
  assert.match(toastMsg, /end of document/i);

  // Unsupported format stays inactive
  supported = false;
  assert.equal(controller.start(), false);
  assert.equal(controller.getState().status, 'inactive');
});

test('Desktop AutoScroll syncAvailability preserves active speed and ReaderController preserves scroll-by-default flow on typography updates', () => {
  const code = fs.readFileSync(path.join(root, 'js', 'autoScroll.js'), 'utf8');
  let configuredSpeed = 55;
  const ctx = {
    window: { addEventListener: () => {}, matchMedia: () => ({ matches: false }) },
    document: { hidden: false, addEventListener: () => {}, getElementById: () => null, querySelector: () => null, getSelection: () => null },
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setTimeout,
    clearTimeout,
    AppPrefs: { getAll: () => ({ reduceMotion: false }) },
    ReaderSettings: {
      getSettings: () => ({ autoScrollSpeed: configuredSpeed, autoScrollRememberSpeed: false, flow: 'scrolled' }),
      setSetting: () => {}
    },
    Reader: {
      getAdapter: () => ({
        supportsAutoScroll: () => ({ supported: true }),
        getScrollContainer: () => ({ scrollTop: 0, scrollHeight: 1000, clientHeight: 500, addEventListener: () => {}, removeEventListener: () => {} })
      })
    },
    Utils: { toast: () => {} },
    LiruneAutoScrollState: require(path.join(root, 'js', 'autoScrollState.js')),
    module: { exports: {} },
    console
  };
  vm.runInNewContext(code, ctx);
  const controller = ctx.module.exports;
  assert.equal(controller.start(), true);
  controller.setSpeed(145, { persist: false });
  controller.syncAvailability();
  assert.equal(controller.getState().speed, 145, 'syncAvailability must not clobber live speed while active');

  const rcSource = fs.readFileSync(path.join(root, 'js', 'reader', 'readerController.js'), 'utf8');
  assert.ok(rcSource.includes('sessionFlowDefaultActive'), 'ReaderController must guard scroll-by-default flow across typography applySettings');
  assert.ok(rcSource.includes('settings._explicitFlow'), 'ReaderController must distinguish explicit flow changes from typography updates');
  const adapterReady = rcSource.indexOf('adapter = instance;');
  const autoScrollReady = rcSource.indexOf('AutoScroll.onBookOpened?.()', adapterReady);
  const annotationsLoad = rcSource.indexOf('await NoveraDB.getAnnotations', adapterReady);
  assert.ok(autoScrollReady > adapterReady && autoScrollReady < annotationsLoad, 'Auto-Scroll readiness must not wait on annotation retrieval');
  const openStart = rcSource.indexOf('async function open(bookRecord)');
  const closeStart = rcSource.indexOf('async function close()', openStart);
  const closeEnd = rcSource.indexOf('function stopReadingStatsLoop()', closeStart);
  assert.match(rcSource.slice(openStart, closeStart), /catch \(error\) \{[\s\S]*?showLoading\(false\);/, 'reader initialization failures must clear loading state');
  assert.match(rcSource.slice(closeStart, closeEnd), /showLoading\(false\)/, 'switching or closing a reader must clear its loading state');
});

test('Desktop AutoScroll becomes available when observed reader layout becomes scrollable', () => {
  const viewport = {
    scrollTop: 0,
    scrollHeight: 500,
    clientHeight: 500,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const observers = [];
  class TestResizeObserver {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe() {}
    disconnect() {}
  }
  const ctx = {
    window: { addEventListener: () => {}, matchMedia: () => ({ matches: false }) },
    document: {
      hidden: false,
      addEventListener: () => {},
      getElementById: () => null,
      querySelector: () => null,
      getSelection: () => null
    },
    ResizeObserver: TestResizeObserver,
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setTimeout,
    clearTimeout,
    AppPrefs: { getAll: () => ({ reduceMotion: false }) },
    ReaderSettings: { getSettings: () => ({ autoScrollSpeed: 55, autoScrollRememberSpeed: true, flow: 'scrolled' }) },
    Reader: {
      getAdapter: () => ({
        supportsAutoScroll: () => ({ supported: true }),
        getScrollContainer: () => viewport
      })
    },
    LiruneAutoScrollState: require(path.join(root, 'js', 'autoScrollState.js')),
    module: { exports: {} },
    console
  };

  vm.runInNewContext(fs.readFileSync(path.join(root, 'js', 'autoScroll.js'), 'utf8'), ctx);
  const controller = ctx.module.exports;
  controller.onBookOpened();
  assert.equal(controller.getCapability().supported, false);

  viewport.scrollHeight = 900;
  observers.forEach((observer) => observer.callback());
  assert.equal(controller.getCapability().supported, true);
});

test('Desktop UI markup, CSS theme tokens, and Settings integration exist for Auto-Scroll', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'css', 'reader.css'), 'utf8');
  const baseCss = fs.readFileSync(path.join(root, 'css', 'base.css'), 'utf8');
  const settingsUi = fs.readFileSync(path.join(root, 'js', 'settingsUI.js'), 'utf8');

  for (const id of [
    'auto-scroll-btn',
    'auto-scroll-bar',
    'autoscroll-play-btn',
    'autoscroll-stop-btn',
    'autoscroll-slower-btn',
    'autoscroll-speed-slider',
    'autoscroll-speed-value',
    'autoscroll-faster-btn',
    'autoscroll-close-btn'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  assert.ok(html.includes('src="js/autoScroll.js"'));
  assert.ok(html.includes('src="js/autoScrollState.js"'));
  assert.ok(html.includes('polyline points="7 13 12 18 17 13"'), 'Auto-Scroll button must use double downward chevrons');
  assert.ok(html.includes('polyline points="7 6 12 11 17 6"'), 'Auto-Scroll button must use double downward chevrons');
  assert.ok(!html.includes('id="auto-scroll-btn" title="Auto-Scroll (G)"'), 'Auto-Scroll button must use Auto-Scroll tooltip');
  assert.ok(!html.includes('M12 4v14'), 'Download-style arrow SVG must not be used for Auto-Scroll');
  assert.ok(css.includes('#auto-scroll-bar') && css.includes('var(--reader-theme-surface'));
  assert.ok(css.includes('#auto-scroll-btn[data-autoscroll-state="paused"]'));
  assert.ok(html.includes('reader-loading-spinner'));
  assert.ok(!html.includes('loading-book'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(!baseCss.includes('.loading-book'));
  assert.ok(settingsUi.includes('fs-autoscroll-speed') && settingsUi.includes('fs-autoscroll-remember'));
});
