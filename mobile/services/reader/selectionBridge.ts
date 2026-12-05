/**
 * Lirune Reader Mobile — text selection bridge
 *
 * The WebView-based readers (EPUB, HTML, FB2) need to report the reader's
 * current text selection back to React Native so a highlight can be created.
 * Injected into the reader's generated document.
 */

export interface SelectionPayload {
  text: string;
  /** Document-relative position of the selection, 0..1. */
  top: number;
  /** Stable text offsets within the closest chapter section, when available. */
  locator?: string;
}

/**
 * JS injected into reader documents to watch for text selection.
 *
 * Uses `selectionchange` plus a deferred `touchend`, because Android's WebView
 * does not always settle the selection by the time touchend fires.
 */
export const SELECTION_WATCHER_JS = `
(function () {
  if (window.__liruneSelectionWatcher) return;
  window.__liruneSelectionWatcher = true;

  function post(payload) {
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    } catch (e) {}
  }

  var lastText = '';

  function report() {
    var sel = window.getSelection ? window.getSelection() : null;
    var text = sel ? String(sel).trim() : '';

    if (!text) {
      if (lastText) {
        lastText = '';
        post({ type: 'selection', text: '', top: 0 });
      }
      return;
    }
    if (text === lastText) return;
    lastText = text;

    var top = 0;
    var locator;
    try {
      var range = sel.getRangeAt(0);
      var rect = range.getBoundingClientRect();
      var docHeight = Math.max(1, document.documentElement.scrollHeight);
      top = (rect.top + window.scrollY) / docHeight;

      var startParent = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      var endParent = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
      var startRoot = startParent && startParent.closest ? startParent.closest('[data-chapter-index]') : null;
      var endRoot = endParent && endParent.closest ? endParent.closest('[data-chapter-index]') : null;
      var root = startRoot || document.body;
      if ((!startRoot && !endRoot) || (startRoot && startRoot === endRoot)) {
        function offsetOf(rootNode, targetNode, targetOffset) {
          var walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
          var total = 0;
          var node;
          while ((node = walker.nextNode())) {
            if (node === targetNode) return total + targetOffset;
            total += node.nodeValue ? node.nodeValue.length : 0;
          }
          return null;
        }
        var start = offsetOf(root, range.startContainer, range.startOffset);
        var end = offsetOf(root, range.endContainer, range.endOffset);
        if (start !== null && end !== null && end > start) {
          var sectionIndex = startRoot ? startRoot.getAttribute('data-chapter-index') : 'body';
          locator = 'text:v1:' + sectionIndex + ':' + start + ':' + end;
        }
      }
    } catch (e) {}

    post({ type: 'selection', text: text.slice(0, 2000), top: top, locator: locator });
  }

  document.addEventListener('selectionchange', report);
  document.addEventListener('mouseup', report);
  document.addEventListener('touchend', function () { setTimeout(report, 150); });
})();
`;

/** Parses a WebView message into a selection payload, or null. */
export function parseSelectionMessage(
  raw: unknown
): SelectionPayload | null {
  if (typeof raw !== 'string') return null;
  let data: { type?: string; text?: string; top?: number; locator?: string };
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (data?.type !== 'selection') return null;
  return {
    text: typeof data.text === 'string' ? data.text : '',
    top: typeof data.top === 'number' ? data.top : 0,
    locator: typeof data.locator === 'string' ? data.locator : undefined,
  };
}
