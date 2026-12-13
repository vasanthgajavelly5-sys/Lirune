/**
 * Lirune Reader Mobile — Pure Auto-Scroll Engine, Capability Rules & WebView Script
 *
 * Shared elapsed-time scrolling math, speed clamping/stepping, format-level
 * compatibility rules, and single-loop WebView animation script generator.
 */

import AutoScrollState from '../../../shared/autoScrollState.js';

export const toggleAutoScrollStatus = AutoScrollState.toggleAutoScrollStatus;

export const MIN_AUTO_SCROLL_SPEED = 10;
export const MAX_AUTO_SCROLL_SPEED = 300;
export const DEFAULT_AUTO_SCROLL_SPEED = 55;
export const AUTO_SCROLL_SPEED_STEP = 10;
export const MAX_AUTO_SCROLL_DT_MS = 100;

export type AutoScrollStatus = 'inactive' | 'running' | 'paused';

export interface AutoScrollCommand {
  status: AutoScrollStatus;
  speed: number;
  reducedMotion: boolean;
  revision: number;
}

export type AutoScrollWebViewEvent =
  | { type: 'autoScrollState'; status: 'paused' | 'ended'; reason?: string }
  | { type: 'autoScrollReady'; ready: boolean };

export interface AutoScrollCapability {
  supported: boolean;
  reason?: string;
}

const NON_SCROLLABLE_FORMATS: Record<string, string> = {
  pdf: 'PDF uses page-by-page viewing.',
  djvu: 'DjVu uses page-by-page viewing.',
  cbz: 'Comic reader uses page-by-page viewing.',
  cbt: 'Comic reader uses page-by-page viewing.',
  cbr: 'Comic reader uses page-by-page viewing.',
  cb7: 'Comic reader uses page-by-page viewing.',
  zip: 'Comic archive uses page-by-page viewing.',
  rar: 'Comic archive uses page-by-page viewing.',
  jpg: 'Single-image view does not scroll vertically.',
  png: 'Single-image view does not scroll vertically.',
  webp: 'Single-image view does not scroll vertically.',
  tiff: 'Single-image view does not scroll vertically.',
  bmp: 'Single-image view does not scroll vertically.',
  gif: 'Single-image view does not scroll vertically.',
  avif: 'Single-image view does not scroll vertically.',
  svg: 'Single-image view does not scroll vertically.',
  heic: 'Single-image view does not scroll vertically.',
  heif: 'Single-image view does not scroll vertically.',
};

export function clampAutoScrollSpeed(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_AUTO_SCROLL_SPEED;
  return Math.min(MAX_AUTO_SCROLL_SPEED, Math.max(MIN_AUTO_SCROLL_SPEED, Math.round(num)));
}

export function stepAutoScrollSpeed(current: number, delta: number): number {
  return clampAutoScrollSpeed(clampAutoScrollSpeed(current) + (Number(delta) || 0));
}

export function computeElapsedScrollStep(
  prevCarryPx: number,
  speedPxPerSec: number,
  dtMs: number
): { deltaPx: number; carryPx: number; dtMs: number } {
  const safeSpeed = clampAutoScrollSpeed(speedPxPerSec);
  const clampedDt = Math.min(MAX_AUTO_SCROLL_DT_MS, Math.max(0, Number(dtMs) || 0));
  const exact = (Number.isFinite(prevCarryPx) ? prevCarryPx : 0) + safeSpeed * (clampedDt / 1000);
  const deltaPx = Math.trunc(exact);
  return {
    deltaPx,
    carryPx: exact - deltaPx,
    dtMs: clampedDt,
  };
}

export function computeReducedMotionStepIntervalMs(speedPxPerSec: number, stepPx = 180): number {
  const safeSpeed = clampAutoScrollSpeed(speedPxPerSec);
  const safeStep = Math.max(48, Number(stepPx) || 180);
  return Math.max(250, Math.min(12000, Math.round((safeStep / safeSpeed) * 1000)));
}

export function getMobileAutoScrollCapability(
  format: string | undefined,
  flow: 'paginated' | 'scrolled'
): AutoScrollCapability {
  const normalized = String(format || '').toLowerCase();
  if (!normalized) {
    return { supported: false, reason: 'Open a supported document to use Auto-Scroll.' };
  }
  if (normalized === 'epub' || normalized === 'kepub') {
    return flow === 'scrolled'
      ? { supported: true }
      : { supported: false, reason: 'Switch Layout to Scrolled in Reader Settings for EPUB Auto-Scroll.' };
  }
  if (NON_SCROLLABLE_FORMATS[normalized]) {
    return { supported: false, reason: NON_SCROLLABLE_FORMATS[normalized] };
  }
  return { supported: true };
}

export function buildWebViewAutoScrollScript(command: AutoScrollCommand): string {
  const payload = JSON.stringify({
    status: command.status,
    speed: clampAutoScrollSpeed(command.speed),
    reducedMotion: Boolean(command.reducedMotion),
  });
  return `
    (function (cmd) {
      if (!window.__liruneAutoScroll) {
        var state = {
          status: 'inactive',
          speed: ${DEFAULT_AUTO_SCROLL_SPEED},
          reducedMotion: false,
          rafId: null,
          timerId: null,
          carry: 0,
          lastTs: null,
          touchStartY: null,
          lastReady: null
        };
        function postState(status, reason) {
          try {
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'autoScrollState',
                status: status,
                reason: reason || ''
              }));
            }
          } catch (e) {}
        }
        function postReady(ready) {
          if (state.lastReady === ready) return;
          state.lastReady = ready;
          try {
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'autoScrollReady',
                ready: ready
              }));
            }
          } catch (e) {}
        }
        function cancelLoop() {
          if (state.rafId !== null) { cancelAnimationFrame(state.rafId); state.rafId = null; }
          if (state.timerId !== null) { clearTimeout(state.timerId); state.timerId = null; }
          state.lastTs = null;
        }
        function docMaxScroll() {
          var docEl = document.documentElement;
          var h = Math.max(docEl ? docEl.scrollHeight : 0, document.body ? document.body.scrollHeight : 0);
          return Math.max(0, h - (window.innerHeight || 0));
        }
        function reportReadiness() {
          postReady(docMaxScroll() > 1);
        }
        function stopAtEnd() {
          cancelLoop();
          state.status = 'inactive';
          state.carry = 0;
          postState('ended', 'Reached end of document.');
        }
        function schedule() {
          cancelLoop();
          if (state.status !== 'running') return;
          if (state.reducedMotion) {
            var stepPx = Math.max(64, Math.round((window.innerHeight || 600) * 0.28));
            var delayMs = Math.max(250, Math.min(12000, Math.round((stepPx / Math.max(10, state.speed)) * 1000)));
            state.timerId = setTimeout(function () {
              state.timerId = null;
              if (state.status !== 'running') return;
              var maxY = docMaxScroll();
              if (maxY <= 1 || window.scrollY >= maxY - 1) { stopAtEnd(); return; }
              var before = window.scrollY;
              window.scrollBy({ left: 0, top: stepPx, behavior: 'instant' });
              var after = window.scrollY;
              if (after <= before || after >= maxY - 1) { stopAtEnd(); return; }
              schedule();
            }, delayMs);
            return;
          }
          state.lastTs = performance.now();
          var tick = function (now) {
            state.rafId = null;
            if (state.status !== 'running') return;
            var maxY = docMaxScroll();
            if (maxY <= 1 || window.scrollY >= maxY - 1) { stopAtEnd(); return; }
            var dt = Math.min(100, Math.max(0, now - (state.lastTs || now)));
            state.lastTs = now;
            var exact = state.carry + state.speed * (dt / 1000);
            var delta = Math.trunc(exact);
            state.carry = exact - delta;
            if (delta >= 1) {
              var before = window.scrollY;
              window.scrollBy({ left: 0, top: delta, behavior: 'instant' });
              var after = window.scrollY;
              if (after <= before && before >= maxY - 2) { stopAtEnd(); return; }
              if (after >= maxY - 1) { stopAtEnd(); return; }
            }
            state.rafId = requestAnimationFrame(tick);
          };
          state.rafId = requestAnimationFrame(tick);
        }
        function pauseLocal(reason) {
          if (state.status !== 'running') return;
          cancelLoop();
          state.status = 'paused';
          postState('paused', reason);
        }
        document.addEventListener('touchstart', function (e) {
          state.touchStartY = e.touches && e.touches[0] ? e.touches[0].clientY : null;
        }, { passive: true });
        document.addEventListener('touchmove', function (e) {
          if (state.status !== 'running' || state.touchStartY === null) return;
          var y = e.touches && e.touches[0] ? e.touches[0].clientY : state.touchStartY;
          if (Math.abs(y - state.touchStartY) > 8) pauseLocal('Paused on manual scroll');
        }, { passive: true });
        document.addEventListener('wheel', function () {
          pauseLocal('Paused on manual scroll');
        }, { passive: true });
        document.addEventListener('click', function (e) {
          if (state.status !== 'running') return;
          var target = e.target;
          if (target && target.closest && target.closest('a[href]')) pauseLocal('Paused on link interaction');
        }, true);
        document.addEventListener('selectionchange', function () {
          if (state.status !== 'running') return;
          var sel = window.getSelection ? String(window.getSelection() || '').trim() : '';
          if (sel.length > 0) pauseLocal('Paused while selecting text');
        });
        window.addEventListener('resize', reportReadiness, { passive: true });
        document.addEventListener('load', reportReadiness, true);
        if (typeof MutationObserver !== 'undefined') {
          var mutationObserver = new MutationObserver(reportReadiness);
          if (document.documentElement) {
            mutationObserver.observe(document.documentElement, {
              childList: true,
              subtree: true,
              characterData: true
            });
          }
          state.mutationObserver = mutationObserver;
        }
        if (typeof ResizeObserver !== 'undefined') {
          var resizeObserver = new ResizeObserver(reportReadiness);
          if (document.documentElement) resizeObserver.observe(document.documentElement);
          if (document.body) resizeObserver.observe(document.body);
          state.resizeObserver = resizeObserver;
        }
        window.__liruneAutoScroll = {
          reportReadiness: reportReadiness,
          apply: function (next) {
            var prevStatus = state.status;
            var prevReduced = state.reducedMotion;
            state.speed = next.speed;
            state.reducedMotion = Boolean(next.reducedMotion);
            if (next.status !== 'running') {
              cancelLoop();
              state.status = next.status;
              if (next.status === 'inactive') state.carry = 0;
              return;
            }
            state.status = 'running';
            if (prevStatus !== 'running' || prevReduced !== state.reducedMotion) {
              if (prevStatus !== 'running') state.carry = 0;
              schedule();
            }
          }
        };
      }
      window.__liruneAutoScroll.apply(cmd);
      window.__liruneAutoScroll.reportReadiness();
    })(${payload}); true;
  `;
}
