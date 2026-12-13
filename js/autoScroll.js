/**
 * Lirune Reader — Continuous Auto-Scroll Controller
 *
 * Elapsed-time-based vertical auto-scrolling across all scrollable Windows
 * reading engines (DocumentAdapter, PdfAdapter, EpubReaderAdapter, and
 * Webtoon-mode CbzAdapter/CbrAdapter). Strictly read-only and offline.
 */

const AutoScroll = (() => {
  const stateMachine = (typeof globalThis !== 'undefined' && globalThis.LiruneAutoScrollState) ||
    (typeof require === 'function' ? require('./autoScrollState.js') : null);
  if (!stateMachine) throw new Error('Auto-Scroll state machine must be loaded before its controller.');

  const MIN_SPEED = 10;
  const MAX_SPEED = 300;
  const DEFAULT_SPEED = 55;
  const SPEED_STEP = 10;
  const MAX_DT_MS = 100;
  const REDUCED_MOTION_STEP_RATIO = 0.28;

  let status = 'inactive'; // 'inactive' | 'running' | 'paused'
  let panelVisible = false;
  let speed = DEFAULT_SPEED;
  let rememberSpeed = true;
  let carryPx = 0;
  let lastTimestamp = null;
  let rafId = null;
  let stepTimerId = null;
  let pauseReason = '';
  let boundContainer = null;
  let boundDoc = null;
  let listenersAttached = false;
  let readerReadinessObserver = null;
  let containerReadinessObserver = null;
  let containerResizeObserver = null;
  let observedScrollContainer = null;
  let observedResizeTargets = new Set();

  function clampSpeed(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_SPEED;
    return Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(num)));
  }

  function stepSpeed(current, delta) {
    return clampSpeed(clampSpeed(current) + (Number(delta) || 0));
  }

  function computeElapsedScrollStep(prevCarry, speedPxPerSec, dtMs) {
    const safeSpeed = clampSpeed(speedPxPerSec);
    const clampedDt = Math.min(MAX_DT_MS, Math.max(0, Number(dtMs) || 0));
    const exact = (Number.isFinite(prevCarry) ? prevCarry : 0) + safeSpeed * (clampedDt / 1000);
    const deltaPx = Math.trunc(exact);
    return {
      deltaPx,
      carryPx: exact - deltaPx,
      dtMs: clampedDt
    };
  }

  function computeReducedMotionStepIntervalMs(speedPxPerSec, stepPx = 180) {
    const safeSpeed = clampSpeed(speedPxPerSec);
    const safeStep = Math.max(48, Number(stepPx) || 180);
    return Math.max(250, Math.min(12000, Math.round((safeStep / safeSpeed) * 1000)));
  }

  function isReducedMotionPreferred() {
    if (typeof AppPrefs !== 'undefined' && AppPrefs.getAll?.()?.reduceMotion) return true;
    return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  function loadPrefsFromSettings() {
    if (typeof ReaderSettings === 'undefined') return;
    const settings = ReaderSettings.getSettings?.() || {};
    rememberSpeed = settings.autoScrollRememberSpeed !== false;
    speed = clampSpeed(settings.autoScrollSpeed ?? DEFAULT_SPEED);
  }

  function getCapability() {
    if (typeof Reader === 'undefined') {
      return { supported: false, reason: 'Open a document to use Auto-Scroll.', container: null };
    }
    const adapter = Reader.getAdapter?.();
    if (!adapter) {
      return { supported: false, reason: 'Open a document to use Auto-Scroll.', container: null };
    }
    const check = typeof adapter.supportsAutoScroll === 'function'
      ? adapter.supportsAutoScroll()
      : { supported: false, reason: 'Auto-Scroll is not supported for this document.' };
    if (!check?.supported) {
      return {
        supported: false,
        reason: check?.reason || 'Auto-Scroll is only available in continuous scroll view.',
        container: null
      };
    }
    const container = typeof adapter.getScrollContainer === 'function' ? adapter.getScrollContainer() : null;
    if (!container) {
      return {
        supported: false,
        reason: 'Waiting for scrollable reading viewport.',
        container: null
      };
    }
    const metrics = getScrollMetrics(container);
    if (!metrics || metrics.clientHeight <= 0 || metrics.maxScroll <= 1) {
      return {
        supported: false,
        reason: 'Waiting for scrollable reading viewport.',
        container
      };
    }
    return { supported: true, reason: '', container };
  }

  function isOverlayBlocking() {
    if (typeof document === 'undefined') return false;
    return Boolean(
      document.querySelector('.panel.open') ||
      document.querySelector('.modal-backdrop:not(.hidden)') ||
      document.getElementById('search-overlay')?.classList.contains('visible')
    );
  }

  function getScrollMetrics(container) {
    if (!container) return null;
    if (container.window && typeof container.window.scrollY === 'number') {
      const docEl = container.documentElement || container.body;
      const clientHeight = container.window.innerHeight || docEl?.clientHeight || 0;
      const scrollHeight = Math.max(docEl?.scrollHeight || 0, container.body?.scrollHeight || 0);
      return {
        scrollTop: container.window.scrollY,
        maxScroll: Math.max(0, scrollHeight - clientHeight),
        clientHeight,
        advance: (dy) => {
          const before = container.window.scrollY;
          container.window.scrollBy({ left: 0, top: dy, behavior: 'instant' });
          return container.window.scrollY - before;
        }
      };
    }
    const maxScroll = Math.max(0, (container.scrollHeight || 0) - (container.clientHeight || 0));
    return {
      scrollTop: container.scrollTop || 0,
      maxScroll,
      clientHeight: container.clientHeight || 0,
      advance: (dy) => {
        const before = container.scrollTop || 0;
        const target = Math.min(maxScroll, before + dy);
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ left: container.scrollLeft || 0, top: target, behavior: 'instant' });
        } else {
          container.scrollTop = target;
        }
        return (container.scrollTop || 0) - before;
      }
    };
  }

  function observeReadiness(container) {
    if (typeof document === 'undefined') return;

    if (!readerReadinessObserver && typeof MutationObserver !== 'undefined') {
      const readerRoot = document.getElementById('reader-content-wrap') || document.body;
      if (readerRoot) {
        readerReadinessObserver = new MutationObserver(syncAvailability);
        readerReadinessObserver.observe(readerRoot, {
          childList: true,
          subtree: true,
          characterData: true
        });
      }
    }

    if (container !== observedScrollContainer) {
      containerReadinessObserver?.disconnect();
      containerResizeObserver?.disconnect();
      containerReadinessObserver = null;
      containerResizeObserver = null;
      observedResizeTargets = new Set();
      observedScrollContainer = container;
    }
    if (!container) return;

    const targets = container.window
      ? [container.document?.documentElement, container.document?.body].filter(Boolean)
      : [container, ...Array.from(container.children || [])];
    if (typeof MutationObserver !== 'undefined' && targets.length && !containerReadinessObserver) {
      containerReadinessObserver = new MutationObserver(syncAvailability);
      const mutationTargets = container.window
        ? targets
        : [container];
      mutationTargets.forEach(target => containerReadinessObserver.observe(target, {
        childList: true,
        subtree: true,
        characterData: true
      }));
    }
    if (typeof ResizeObserver !== 'undefined' && targets.length && !containerResizeObserver) {
      containerResizeObserver = new ResizeObserver(syncAvailability);
    }
    if (containerResizeObserver) {
      const nextTargets = new Set(targets);
      observedResizeTargets.forEach(target => {
        if (!nextTargets.has(target)) containerResizeObserver.unobserve(target);
      });
      nextTargets.forEach(target => {
        if (!observedResizeTargets.has(target)) containerResizeObserver.observe(target);
      });
      observedResizeTargets = nextTargets;
    }
  }

  function cancelLoop() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    if (stepTimerId !== null) {
      clearTimeout(stepTimerId);
    }
    stepTimerId = null;
    lastTimestamp = null;
  }

  function detachContainerListeners() {
    if (boundContainer) {
      boundContainer.removeEventListener?.('wheel', onManualInteraction);
      boundContainer.removeEventListener?.('touchstart', onManualInteraction);
      boundContainer.removeEventListener?.('pointerdown', onManualPointerDown);
    }
    if (boundDoc) {
      boundDoc.removeEventListener?.('selectionchange', onSelectionChange);
      boundDoc.removeEventListener?.('wheel', onManualInteraction);
      boundDoc.removeEventListener?.('touchstart', onManualInteraction);
    }
    boundContainer = null;
    boundDoc = null;
  }

  function attachContainerListeners(container) {
    if (!container) return;
    const ownerDoc = container.ownerDocument || (container.documentElement ? container : null);
    if (boundContainer === container && boundDoc === ownerDoc) return;
    detachContainerListeners();
    const target = container.window || container;
    boundContainer = target;
    boundDoc = ownerDoc && ownerDoc !== document ? ownerDoc : null;
    target.addEventListener?.('wheel', onManualInteraction, { passive: true });
    target.addEventListener?.('touchstart', onManualInteraction, { passive: true });
    target.addEventListener?.('pointerdown', onManualPointerDown, { passive: true });
    if (boundDoc) {
      boundDoc.addEventListener('selectionchange', onSelectionChange);
      boundDoc.addEventListener('wheel', onManualInteraction, { passive: true });
      boundDoc.addEventListener('touchstart', onManualInteraction, { passive: true });
    }
  }

  function onManualInteraction() {
    if (status === 'running') {
      pause('Paused on manual scroll');
    }
  }

  function onManualPointerDown(event) {
    if (status !== 'running') return;
    const target = event?.target;
    if (target instanceof Element && target.closest('a[href], button, input, select')) {
      pause('Paused for reading interaction');
    }
  }

  function onSelectionChange() {
    if (status !== 'running') return;
    try {
      const mainSel = typeof document !== 'undefined' ? document.getSelection()?.toString() : '';
      const docSel = boundDoc?.getSelection?.()?.toString() || '';
      if ((mainSel && mainSel.trim()) || (docSel && docSel.trim())) {
        pause('Paused while selecting text');
      }
    } catch {
      /* ignore cross-context selection read failures */
    }
  }

  function scheduleNextFrame() {
    cancelLoop();
    if (status !== 'running') return;

    if (isReducedMotionPreferred()) {
      const cap = getCapability();
      if (!cap.supported || !cap.container) {
        stop();
        return;
      }
      const metrics = getScrollMetrics(cap.container);
      const stepPx = Math.max(64, Math.round((metrics?.clientHeight || 500) * REDUCED_MOTION_STEP_RATIO));
      const delayMs = computeReducedMotionStepIntervalMs(speed, stepPx);
      stepTimerId = setTimeout(() => {
        stepTimerId = null;
        if (status !== 'running') return;
        if (isOverlayBlocking() || document.hidden) {
          pause();
          return;
        }
        const liveCap = getCapability();
        if (!liveCap.supported || !liveCap.container) {
          stop();
          return;
        }
        attachContainerListeners(liveCap.container);
        const liveMetrics = getScrollMetrics(liveCap.container);
        if (!liveMetrics || liveMetrics.maxScroll <= 1 || liveMetrics.scrollTop >= liveMetrics.maxScroll - 1) {
          stop({ reachedEnd: true });
          return;
        }
        const moved = liveMetrics.advance(stepPx);
        if (moved <= 0 || liveMetrics.scrollTop + moved >= liveMetrics.maxScroll - 1) {
          stop({ reachedEnd: true });
          return;
        }
        scheduleNextFrame();
      }, delayMs);
      return;
    }

    lastTimestamp = performance.now();
    const tick = (now) => {
      rafId = null;
      if (status !== 'running') return;
      if (isOverlayBlocking() || document.hidden) {
        pause();
        return;
      }
      const cap = getCapability();
      if (!cap.supported || !cap.container) {
        stop();
        return;
      }
      attachContainerListeners(cap.container);
      const metrics = getScrollMetrics(cap.container);
      if (!metrics || metrics.maxScroll <= 1 || metrics.scrollTop >= metrics.maxScroll - 1) {
        stop({ reachedEnd: true });
        return;
      }
      const prev = lastTimestamp ?? now;
      lastTimestamp = now;
      const step = computeElapsedScrollStep(carryPx, speed, now - prev);
      carryPx = step.carryPx;
      if (step.deltaPx >= 1) {
        const moved = metrics.advance(step.deltaPx);
        if (moved <= 0 && metrics.scrollTop >= metrics.maxScroll - 2) {
          stop({ reachedEnd: true });
          return;
        }
        if (metrics.scrollTop + moved >= metrics.maxScroll - 1) {
          stop({ reachedEnd: true });
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function start(options = {}) {
    if (typeof ReadAloud !== 'undefined' && ReadAloud.isSpeaking?.()) {
      ReadAloud.stop?.();
    }
    const cap = getCapability();
    if (!cap.supported) {
      status = 'inactive';
      panelVisible = false;
      updateUI();
      if (options.notify !== false && typeof Utils !== 'undefined') {
        Utils.toast?.(cap.reason || 'Auto-Scroll is unavailable for this format.', 'info');
      }
      return false;
    }
    const metrics = getScrollMetrics(cap.container);
    if (!metrics || metrics.maxScroll <= 1 || metrics.scrollTop >= metrics.maxScroll - 1) {
      status = 'inactive';
      updateUI();
      if (options.notify !== false && typeof Utils !== 'undefined') {
        Utils.toast?.('Already at the end of the document.', 'info');
      }
      return false;
    }
    if (status === 'inactive') {
      loadPrefsFromSettings();
    }
    carryPx = 0;
    pauseReason = '';
    status = 'running';
    if (options.openPanel !== false) panelVisible = true;
    attachContainerListeners(cap.container);
    scheduleNextFrame();
    updateUI();
    return true;
  }

  function pause(reason = '') {
    if (status !== 'running') return false;
    cancelLoop();
    status = 'paused';
    pauseReason = reason;
    updateUI();
    return true;
  }

  function resume() {
    if (status !== 'paused') {
      if (status === 'inactive') return start();
      return false;
    }
    const cap = getCapability();
    if (!cap.supported) {
      stop();
      if (typeof Utils !== 'undefined') Utils.toast?.(cap.reason, 'info');
      return false;
    }
    carryPx = 0;
    pauseReason = '';
    status = 'running';
    attachContainerListeners(cap.container);
    scheduleNextFrame();
    updateUI();
    return true;
  }

  function togglePlayPause() {
    const nextStatus = stateMachine.toggleAutoScrollStatus(status);
    if (nextStatus === 'paused') return pause('Paused');
    return status === 'inactive' ? start() : resume();
  }

  function stop(options = {}) {
    const wasActive = status !== 'inactive';
    cancelLoop();
    detachContainerListeners();
    carryPx = 0;
    pauseReason = '';
    status = 'inactive';
    if (!rememberSpeed) loadPrefsFromSettings();
    if (options.hidePanel !== false && options.keepPanel !== true) {
      panelVisible = false;
    }
    updateUI();
    if (options.reachedEnd && wasActive && typeof Utils !== 'undefined') {
      Utils.toast?.('Reached end of document.', 'info');
    }
    return true;
  }

  function showPanel() {
    const cap = getCapability();
    if (!cap.supported) {
      if (typeof Utils !== 'undefined') Utils.toast?.(cap.reason, 'info');
      return false;
    }
    panelVisible = true;
    updateUI();
    return true;
  }

  function hidePanel() {
    panelVisible = false;
    updateUI();
  }

  function toggleToolbarAction() {
    const cap = getCapability();
    if (!cap.supported) {
      if (typeof Utils !== 'undefined') Utils.toast?.(cap.reason, 'info');
      return false;
    }
    if (status === 'inactive') {
      return start({ openPanel: true });
    }
    panelVisible = true;
    return stateMachine.toggleAutoScrollStatus(status) === 'paused'
      ? pause('Paused')
      : resume();
  }

  function setSpeed(nextSpeed, options = {}) {
    speed = clampSpeed(nextSpeed);
    const shouldPersist = options.persist !== undefined ? options.persist : rememberSpeed;
    if (shouldPersist && typeof ReaderSettings !== 'undefined' && ReaderSettings.setSetting) {
      ReaderSettings.setSetting('autoScrollSpeed', speed, false);
    }
    if (status === 'running' && isReducedMotionPreferred()) {
      scheduleNextFrame();
    }
    updateUI();
    return speed;
  }

  function adjustSpeed(delta) {
    return setSpeed(stepSpeed(speed, delta));
  }

  function onBookOpened() {
    cancelLoop();
    detachContainerListeners();
    carryPx = 0;
    pauseReason = '';
    status = 'inactive';
    panelVisible = false;
    loadPrefsFromSettings();
    observeReadiness(getCapability().container);
    updateUI();
  }

  function syncAvailability() {
    if (status === 'inactive') {
      loadPrefsFromSettings();
    } else if (typeof ReaderSettings !== 'undefined') {
      const settings = ReaderSettings.getSettings?.() || {};
      rememberSpeed = settings.autoScrollRememberSpeed !== false;
    }
    const cap = getCapability();
    observeReadiness(cap.container);
    if (!cap.supported && status !== 'inactive') {
      stop({ notify: false });
      return;
    }
    if (status === 'running' && cap.container) {
      attachContainerListeners(cap.container);
    }
    updateUI();
  }

  function updateUI() {
    if (typeof document === 'undefined') return;
    const cap = getCapability();
    const toolbarBtn = document.getElementById('auto-scroll-btn');
    const bar = document.getElementById('auto-scroll-bar');
    const playBtn = document.getElementById('autoscroll-play-btn');
    const playIcon = document.getElementById('autoscroll-play-icon');
    const pauseIcon = document.getElementById('autoscroll-pause-icon');
    const statusLabel = document.getElementById('autoscroll-status-label');
    const speedSlider = document.getElementById('autoscroll-speed-slider');
    const speedValue = document.getElementById('autoscroll-speed-value');
    const slowerBtn = document.getElementById('autoscroll-slower-btn');
    const fasterBtn = document.getElementById('autoscroll-faster-btn');

    const visualState = !cap.supported ? 'disabled' : status;
    if (toolbarBtn) {
      toolbarBtn.disabled = !cap.supported;
      toolbarBtn.dataset.autoscrollState = visualState;
      toolbarBtn.classList.toggle('active', status === 'running');
      toolbarBtn.setAttribute('aria-pressed', status === 'running' ? 'true' : 'false');
      if (!cap.supported) {
        toolbarBtn.title = cap.reason || 'Auto-Scroll unavailable for this view';
        toolbarBtn.setAttribute('aria-label', toolbarBtn.title);
      } else if (status === 'running') {
        toolbarBtn.title = `Auto-Scroll — Running (${speed} px/s) (G)`;
        toolbarBtn.setAttribute('aria-label', `Auto-Scroll running at ${speed} pixels per second`);
      } else if (status === 'paused') {
        toolbarBtn.title = `Auto-Scroll — Paused (${speed} px/s) (G)`;
        toolbarBtn.setAttribute('aria-label', 'Auto-Scroll paused');
      } else {
        toolbarBtn.title = 'Auto-Scroll';
        toolbarBtn.setAttribute('aria-label', 'Auto-Scroll');
      }
    }

    if (bar) {
      const show = panelVisible && cap.supported && !document.getElementById('reader-view')?.classList.contains('hidden');
      bar.classList.toggle('hidden', !show);
      bar.dataset.autoscrollState = status;
    }

    if (playBtn && playIcon && pauseIcon) {
      const running = status === 'running';
      playIcon.classList.toggle('hidden', running);
      pauseIcon.classList.toggle('hidden', !running);
      playBtn.title = running ? 'Pause Auto-Scroll' : 'Start / Resume Auto-Scroll';
      playBtn.setAttribute('aria-label', playBtn.title);
      playBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
    }

    if (statusLabel) {
      if (status === 'running') {
        statusLabel.textContent = isReducedMotionPreferred() ? 'Step mode' : 'Scrolling';
      } else if (status === 'paused') {
        statusLabel.textContent = pauseReason || 'Paused';
      } else {
        statusLabel.textContent = 'Ready';
      }
    }

    if (speedSlider && String(speedSlider.value) !== String(speed)) {
      speedSlider.value = String(speed);
    }
    if (speedSlider && typeof Utils !== 'undefined') {
      Utils.syncRangeProgress?.(speedSlider);
    }
    if (speedValue) {
      speedValue.textContent = `${speed} px/s`;
    }
    if (slowerBtn) slowerBtn.disabled = speed <= MIN_SPEED;
    if (fasterBtn) fasterBtn.disabled = speed >= MAX_SPEED;
  }

  function bindUI() {
    if (typeof document === 'undefined' || listenersAttached) return;
    listenersAttached = true;

    document.getElementById('auto-scroll-btn')?.addEventListener('click', toggleToolbarAction);
    document.getElementById('autoscroll-play-btn')?.addEventListener('click', togglePlayPause);
    document.getElementById('autoscroll-stop-btn')?.addEventListener('click', () => stop());
    document.getElementById('autoscroll-slower-btn')?.addEventListener('click', () => adjustSpeed(-SPEED_STEP));
    document.getElementById('autoscroll-faster-btn')?.addEventListener('click', () => adjustSpeed(SPEED_STEP));
    document.getElementById('autoscroll-close-btn')?.addEventListener('click', hidePanel);
    document.getElementById('reader-content-wrap')?.addEventListener('load', syncAvailability, true);

    document.getElementById('autoscroll-speed-slider')?.addEventListener('input', (event) => {
      setSpeed(event.target.value);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && status === 'running') pause('Paused while window hidden');
    });

    document.addEventListener('selectionchange', onSelectionChange);

    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (document.getElementById('reader-view')?.classList.contains('hidden')) return;

      if (status === 'running' && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End', 'j', 'J', 'k', 'K'].includes(event.key)) {
        pause('Paused on keyboard scroll');
      }

      if (inInput || event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === 'g' || event.key === 'G') {
        event.preventDefault();
        toggleToolbarAction();
      } else if ((panelVisible || status !== 'inactive') && event.key === '[') {
        event.preventDefault();
        adjustSpeed(-SPEED_STEP);
      } else if ((panelVisible || status !== 'inactive') && event.key === ']') {
        event.preventDefault();
        adjustSpeed(SPEED_STEP);
      }
    });
  }

  function init() {
    loadPrefsFromSettings();
    bindUI();
    observeReadiness(null);
    updateUI();
  }

  return {
    MIN_SPEED,
    MAX_SPEED,
    DEFAULT_SPEED,
    SPEED_STEP,
    clampSpeed,
    stepSpeed,
    computeElapsedScrollStep,
    computeReducedMotionStepIntervalMs,
    isReducedMotionPreferred,
    getCapability,
    init,
    start,
    pause,
    resume,
    togglePlayPause,
    stop,
    showPanel,
    hidePanel,
    toggleToolbarAction,
    setSpeed,
    adjustSpeed,
    onBookOpened,
    syncAvailability,
    updateUI,
    getState: () => ({ status, panelVisible, speed, rememberSpeed, pauseReason })
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AutoScroll;
}
