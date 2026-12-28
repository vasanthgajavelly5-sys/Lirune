/**
 * Lirune Reader — EPUB Engine (epub.js wrapper)
 * Renders EPUB books, manages TOC, navigation, annotations, and in-book search.
 */

const EpubLoader = (() => {
  let currentBook = null;
  let rendition = null;
  let currentBookData = null;
  let tocItems = [];
  let isBookLoaded = false;
  let searchResults = [];
  let currentSearchIdx = -1;
  let searchGeneration = 0;
  let containerResizeObserver = null;
  let activeSelection = null; // { cfiRange, text, chapter }
  let annotationCache = [];
  let lastNavigationAt = 0;
  let currentProgress = { percent: 0, chapter: 'Reading', page: null, pageCount: null, locationLabel: '' };
  let currentLocationLabel = '';
  let currentNavigation = [];
  let lastRenderedSections = [];
  let currentZoom = 100;
  let currentActiveHref = '';
  let locationsPromise = null;
  let currentSessionToken = 0;
  let userInteracted = false;
  let initialCfi = null;
  let isNavigating = false;
  let pendingNavigation = null;
  let styleRefreshRaf = null;
  let lastAppliedThemeFontSize = null;
  let lastAppliedThemeFontFamily = null;

  // Prevent epub.js dangling promises on destroyed books from leaking unhandled rejections
  window.addEventListener('unhandledrejection', (event) => {
    const msg = event.reason?.message || String(event.reason || '');
    if (/replaceCss|reading '0'|reading 'replaceCss'/i.test(msg)) {
      event.preventDefault();
    }
  });

  const HIGHLIGHT_COLORS = {
    yellow: '#FBBF24',
    blue: '#60A5FA',
    green: '#34D399',
    pink: '#F472B6',
    purple: '#A78BFA',
    orange: '#FB923C'
  };

  function getCapabilities() {
    return {
      typography: true,
      search: true,
      toc: true,
      annotations: true,
      zoom: true,
      paginate: true
    };
  }

  function getFormat() {
    return 'epub';
  }

  function getProgress() {
    return { ...currentProgress };
  }

  function getLocation() {
    if (!rendition) return currentBookData?.currentCfi || '';
    try {
      if (rendition.location?.start?.cfi) {
        return rendition.location.start.cfi;
      }
      const location = rendition.currentLocation?.();
      if (location && !(location instanceof Promise) && location.start?.cfi) {
        return location.start.cfi;
      }
    } catch {
      // Ignore transient errors during layout transitions
    }
    return currentBookData?.currentCfi || '';
  }

  function getNavigation() {
    return currentNavigation.map(item => ({ ...item }));
  }

  /**
   * The navigation entry that owns the reader's current location.
   *
   * Matching on spine index alone is enough when every chapter is its own
   * file, but plenty of books pack several chapters into one document. In
   * that case the entries are ordered by their position in the rendered
   * document and the active one is the last entry at or before the visible
   * area, which works in both paginated and scrolled mode.
   */
  function findActiveEntry() {
    if (!currentNavigation.length) return null;
    const index = getCurrentSpineIndex();
    if (index === null) {
      return currentActiveHref ? resolveChapter(currentActiveHref) : null;
    }

    const candidates = currentNavigation.filter(item => item.spineIndex === index);
    if (candidates.length <= 1) {
      return candidates[0] || (currentActiveHref ? resolveChapter(currentActiveHref) : null);
    }

    const doc = getCurrentDocument();
    const axis = readingAxis(doc);
    const limit = readingLimit(doc, axis);
    if (axis === null || limit === null) return candidates[0];

    let active = candidates[0];
    for (const item of candidates) {
      const start = elementStart(item.href, doc, axis);
      if (start !== null && start >= limit) break;
      active = item;
    }
    return active;
  }

  /**
   * Which way the document advances. epub.js paginates by laying content out
   * in columns, in which case a later entry starts further to the right;
   * reflowed documents simply get taller.
   */
  function readingAxis(doc) {
    const settings = (typeof ReaderSettings !== 'undefined') ? ReaderSettings.getSettings?.() : null;
    if (settings?.flow === 'scrolled') return 'y';
    if (!doc) return 'x';
    const de = doc.documentElement;
    const body = doc.body;
    const colDe = de ? getComputedStyle(de).columnWidth : null;
    const colBody = body ? getComputedStyle(body).columnWidth : null;
    if ((colDe && colDe !== 'auto') || (colBody && colBody !== 'auto')) return 'x';
    return 'x';
  }

  /**
   * The element epub.js paginates by scrolling. It lives in the reader shell,
   * not in the ebook document, because epub.js renders the whole spine as one
   * very wide view and slides that view horizontally.
   */
  function getViewContainer() {
    const frame = getCurrentDocument()?.defaultView?.frameElement;
    return frame?.closest?.('.epub-container') || null;
  }

  /**
   * The edge of the rendered viewport along the reading axis.
   *
   * A paginated document is one wide view scrolled by its view container, so
   * an element's own offset is already an absolute document position and the
   * visible page is the container's scroll position plus its width. A
   * reflowed document scrolls itself, so its viewport is its own scroll
   * position plus the window height.
   */
  function readingLimit(doc, axis) {
    if (!doc || !axis) return null;
    if (axis === 'x') {
      const view = getViewContainer();
      if (!view) return null;
      const value = view.scrollLeft + view.clientWidth;
      return Number.isFinite(value) && value > 0 ? value : null;
    }
    const scroller = doc.scrollingElement || doc.documentElement;
    const value = (scroller?.scrollTop || 0) + (doc.defaultView?.innerHeight || 0);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function elementStart(href, doc, axis) {
    const fragment = fragmentOf(href);
    if (!fragment || !doc) return null;
    const element = doc.getElementById(fragment)
      || doc.querySelector(`[name="${CSS.escape(fragment)}"]`);
    if (!element || typeof element.getBoundingClientRect !== 'function') return null;
    const rect = element.getBoundingClientRect();
    return axis === 'x' ? rect.left : rect.top;
  }

  function fragmentOf(href) {
    const text = String(href || '');
    const at = text.indexOf('#');
    return at < 0 ? '' : text.slice(at + 1);
  }

  /** The navigation entry that owns the reader's current location. */
  function getActiveNavId() {
    const match = findActiveEntry();
    return match ? match.id : null;
  }

  function setZoom(zoom) {
    const next = Math.min(200, Math.max(50, Number(zoom) || 100));
    if (next === currentZoom) return false;
    currentZoom = next;
    applyStylesToAllContents();
    return true;
  }

  function getZoom() {
    return currentZoom;
  }

  /** Resolves once epub.js has produced its real location list. */
  function waitForLocations(timeout = 20000) {
    if (!currentBook) return Promise.reject(new Error('No book is open'));
    if (currentBook.locations && currentBook.locations.total > 0) return Promise.resolve(currentBook.locations);
    if (!locationsPromise) return Promise.reject(new Error('Location generation was not started'));
    return Promise.race([
      locationsPromise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Location generation timed out')), timeout))
    ]);
  }

  /** The real EPUB CFI for a percentage of the way through the book. */
  function cfiFromPercentage(percent) {
    if (!currentBook?.locations || !currentBook.locations.total) return null;
    const value = Math.min(0.999, Math.max(0, Number(percent) / 100));
    try {
      return currentBook.locations.cfiFromPercentage(value);
    } catch (error) {
      console.warn('Could not build a CFI from a percentage:', error);
      return null;
    }
  }

  async function destroy() {
    currentSessionToken++;
    try { rendition?.destroy(); } catch { /* already gone */ }
    try {
      if (currentBook) {
        const dummyResources = { replaceCss: () => Promise.resolve([]), replacements: () => Promise.resolve([]), substitute: () => '', replacementUrls: [] };
        const bookToDestroy = currentBook;
        bookToDestroy.resources = dummyResources;
        try { bookToDestroy.destroy(); } catch { /* already gone */ }
        bookToDestroy.resources = dummyResources;
      }
    } catch { /* already gone */ }
    if (containerResizeObserver) {
      containerResizeObserver.disconnect();
      containerResizeObserver = null;
    }
    rendition = null;
    currentBook = null;
    currentBookData = null;
    tocItems = [];
    currentNavigation = [];
    lastRenderedSections = [];
    currentProgress = { percent: 0, chapter: 'Reading', page: null, pageCount: null, locationLabel: '' };
    currentLocationLabel = '';
    currentActiveHref = '';
    isBookLoaded = false;
    userInteracted = false;
    initialCfi = null;
    const container = document.getElementById('epub-container');
    if (container) {
      container.innerHTML = '';
      container.classList.remove('flow-scrolled');
    }
    document.getElementById('reader-view')?.classList.remove('flow-scrolled');
    document.getElementById('reader-main')?.classList.remove('flow-scrolled');
  }

  function getLastLocation() {
    return currentProgress;
  }

  async function openBook(bookRecord, targetCfi = null) {
    if (!bookRecord) {
      Utils.toast('Book record is missing or corrupted', 'error');
      return false;
    }

    const sessionToken = ++currentSessionToken;
    currentBookData = bookRecord;
    annotationCache = [];
    searchGeneration++;
    searchResults = [];
    currentSearchIdx = -1;
    showLoading(true, 'Opening book...');

    // Clean up previous book & rendition to prevent memory leaks
    try {
      if (rendition) {
        rendition.destroy();
        if (containerResizeObserver) {
      containerResizeObserver.disconnect();
      containerResizeObserver = null;
    }
    rendition = null;
      }
      if (currentBook) {
        const dummyResources = { replaceCss: () => Promise.resolve([]), replacements: () => Promise.resolve([]), substitute: () => '', replacementUrls: [] };
        const bookToDestroy = currentBook;
        bookToDestroy.resources = dummyResources;
        try { bookToDestroy.destroy(); } catch { /* ignore */ }
        bookToDestroy.resources = dummyResources;
        currentBook = null;
      }
    } catch (cleanErr) {
      console.warn('Previous book cleanup warning:', cleanErr);
    }

    // Clear previous rendition DOM container
    lastAppliedThemeFontSize = null;
    lastAppliedThemeFontFamily = null;
    lastDefaultThemeKey = null;
    const container = document.getElementById('epub-container');
    // Paint the container with the current reader theme background BEFORE clearing
    // its contents so there is no white flash between the old rendition being
    // removed and the new one loading (visible during flow/column reRender).
    const themeColorForLoad = (() => {
      try {
        const tn = ThemeManager.getReaderTheme();
        return ThemeManager.getThemeColors(tn)?.bg || '';
      } catch { return ''; }
    })();
    if (container) {
      if (themeColorForLoad) container.style.backgroundColor = themeColorForLoad;
      container.innerHTML = '';
    }

    try {
      let epubData = bookRecord.fileData;
      if (!epubData && bookRecord.storageId && window.noveraDesktop?.readManagedBook) {
        epubData = await window.noveraDesktop.readManagedBook(bookRecord.storageId, bookRecord.fingerprint, bookRecord.fileSize);
      }
      if (sessionToken !== currentSessionToken) return false;
      if (!epubData) throw new Error('Book file is unavailable');

      // Initialize ePub instance from the selected book only.
      currentBook = ePub(epubData);
      if (currentBook && typeof currentBook.replacements === 'function') {
        const origReplacements = currentBook.replacements.bind(currentBook);
        currentBook.replacements = function() {
          return origReplacements().catch((err) => {
            console.warn('Epub replacements warning:', err);
            return [];
          });
        };
      }

      const settings = ReaderSettings.getSettings();
      const isScrolled = settings.flow === 'scrolled';

      // Keep the reader viewport aware of the active epub.js flow. This lets
      // keyboard scrolling target the EPUB document rather than the outer app.
      if (container) {
        container.classList.toggle('flow-scrolled', isScrolled);
      }
      document.getElementById('reader-view')?.classList.toggle('flow-scrolled', isScrolled);
      document.getElementById('reader-main')?.classList.toggle('flow-scrolled', isScrolled);

      // Render book into container using continuous manager when scrolled
      const gapVal = isScrolled ? 0 : Math.max(20, Math.round((settings.margin || 10) * 3));
      rendition = currentBook.renderTo('epub-container', {
        width: '100%',
        height: '100%',
        flow: isScrolled ? 'scrolled' : (settings.flow || 'paginated'),
        manager: isScrolled ? 'continuous' : 'default',
        spread: isScrolled ? 'none' : (settings.spread || 'auto'),
        gap: gapVal,
        allowScriptedContent: false
      });

      // Register a default theme with body colors BEFORE display() so the
      // iframe is painted with Lirune's theme immediately instead of flashing
      // epub.js's default white background / black text.
      registerDefaultTheme();

      // Bind rendition lifecycle events
      bindRenditionEvents();

      // Recalculate layout dynamically when reader container resizes (window resize, settings panel toggle)
      if (typeof ResizeObserver !== 'undefined' && container) {
        if (containerResizeObserver) containerResizeObserver.disconnect();
        let lastW = container.clientWidth;
        let lastH = container.clientHeight;
        containerResizeObserver = new ResizeObserver(entries => {
          if (!rendition || !isBookLoaded) return;
          const entry = entries[0];
          const w = Math.round(entry.contentRect.width);
          const h = Math.round(entry.contentRect.height);
          if (w > 0 && h > 0 && (Math.abs(w - lastW) > 3 || Math.abs(h - lastH) > 3)) {
            lastW = w;
            lastH = h;
            try {
              rendition.resize(w, h);
            } catch (err) {
              console.warn('Rendition resize warning:', err);
            }
          }
        });
        containerResizeObserver.observe(container);
      }

      // Update toolbar metadata
      document.getElementById('reader-title').textContent = bookRecord.title || 'Untitled';
      document.getElementById('reader-author').textContent = bookRecord.author ? `by ${bookRecord.author}` : '';

      // Display initial location (saved CFI or target or beginning)
      userInteracted = false;
      const startCfi = targetCfi || bookRecord.currentCfi || undefined;
      initialCfi = startCfi || null;
      await rendition.display(startCfi);
      if (sessionToken !== currentSessionToken) return false;

      // Extract TOC navigation
      loadTableOfContents();

      // Apply active theme/settings in one pass after the first rendition
      // has been displayed.
      applySettings(settings);

      // Load and render existing annotations
      loadAnnotations(bookRecord.id);

      // Generate locations in background for accurate page & progress calculation
      locationsPromise = currentBook.ready
        .then(() => currentBook.locations.generate(1000))
        .then(() => {
          if (sessionToken !== currentSessionToken) return null;
          updateProgress();
          return currentBook.locations;
        })
        .catch(err => {
          if (sessionToken !== currentSessionToken) return null;
          console.warn('Location generation warning:', err);
          return null;
        });

      isBookLoaded = true;
      showLoading(false);
      return true;

    } catch (err) {
      console.error('Error rendering book:', err);
      if (bookRecord.storageId && /unavailable|corrupt/i.test(err.message || '')) {
        await NoveraDB.updateAvailability?.(bookRecord.id, 'unavailable');
      }
      showLoading(false);
      const reason = typeof Utils.friendlyError === 'function'
        ? Utils.friendlyError(err, 'Invalid or damaged EPUB file.')
        : (err.message || 'Invalid format');
      Utils.toast(`Could not open EPUB: ${reason}`, 'error');
      return false;
    }
  }

  function bindRenditionEvents() {
    if (!rendition) return;

    // Relocated event: triggers on page turns
    rendition.on('relocated', (location) => {
      const curCfi = location?.start?.cfi;
      if (initialCfi && curCfi && curCfi !== initialCfi) {
        userInteracted = true;
      }
      updateProgress(location);

      // Hide selection toolbar on page turn
      hideSelectionToolbar();

      // Re-apply live padding/typography after epub.js completes paginated layout/relocation
      scheduleLiveStyleRefresh();
    });

    rendition.on('resized', () => {
      scheduleLiveStyleRefresh();
    });

    rendition.on('layout', () => {
      scheduleLiveStyleRefresh();
    });

    // Content rendered in iframe: hook fonts, styles & keyboard events
    rendition.on('rendered', (section, view) => {
      injectIframeStyles(view.document);
      bindIframeKeyboard(view.document);
      bindIframeWheel(view.document);
      bindIframeNavigation(view.document);
      // epub.js layout.format() applies inline paginated column padding right after rendered;
      // schedule an rAF refresh so our body margin overrides stick after initial load and reRender().
      scheduleLiveStyleRefresh();
    });

    // Text selection inside the EPUB iframe
    rendition.on('selected', (cfiRange, contents) => {
      const selection = contents.window.getSelection();
      const text = selection ? selection.toString().trim() : '';

      if (!text || text.length === 0) {
        hideSelectionToolbar();
        return;
      }

      // Determine current chapter title
      const chapter = document.getElementById('progress-chapter').textContent || '';
      activeSelection = { cfiRange, text, chapter };

      // Position selection toolbar near mouse / range
      positionSelectionToolbar(contents.window, selection);
    });

    // Tap or click outside selection
    rendition.on('click', () => {
      hideSelectionToolbar();
    });
  }

  function injectIframeStyles(doc) {
    if (!doc || !doc.head) return;

    // Add base reset and smoothing inside iframe
    if (!doc.getElementById('novera-iframe-base')) {
      const style = doc.createElement('style');
      style.id = 'novera-iframe-base';
      style.textContent = `
        * { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
        body { margin: 0 !important; }
        img, svg, video { max-width: 100% !important; height: auto !important; }
      `;
      doc.head.appendChild(style);
    }

    // Inject live custom typography & theme overrides
    injectPageStyles(doc);
  }

  function injectPageStyles(doc) {
    if (!doc || !doc.head) return;

    const themeName = ThemeManager.getReaderTheme();
    const colors = ThemeManager.getThemeColors(themeName);
    const settings = ReaderSettings.getSettings();
    const isScrolled = settings.flow === 'scrolled';
    const appPrefs = (typeof AppPrefs !== 'undefined' && typeof AppPrefs.getAll === 'function')
      ? AppPrefs.getAll()
      : {};

    let fontFam = (typeof ReaderSettings !== 'undefined' && ReaderSettings.getFontCssStack)
      ? ReaderSettings.getFontCssStack(settings.fontFamily)
      : (settings.fontFamily === 'Original' ? 'inherit' : `'${settings.fontFamily}', Georgia, serif`);
    let headingFam = settings.fontFamily === 'Playfair Display' ? "\"Playfair Display\", Georgia, serif" : fontFam;
    if (appPrefs.dyslexicFont) {
      fontFam = "'OpenDyslexic', 'Comic Sans MS', sans-serif";
      headingFam = fontFam;
    }
    const fontSize = Math.round((settings.fontSize || 18) * currentZoom / 100);
    const alignment = settings.alignment || 'left';
    const lineHeight = settings.lineHeight || 1.6;
    const paraSpacing = Number(settings.paragraphSpacing ?? 1.0);
    const wordSpacing = Number(settings.wordSpacing ?? 0.0);
    const letterSpacing = Number(settings.letterSpacing ?? 0.0);
    const margin = settings.margin ? `${settings.margin * 3}px` : '30px';
    const hyphensVal = appPrefs.autoHyphenation === false ? 'none' : 'auto';
    const underlineCss = appPrefs.underlineLinks === true ? 'text-decoration: underline !important;' : '';
    const alignCss = alignment === 'auto'
      ? '/* natural publisher alignment */'
      : `text-align: ${alignment} !important;`;

    // In scrolled mode, apply left and right body padding for reader margins.
    // In paginated mode, epub.js manages body padding (gap / 2) and column width
    // geometrically; overriding padding-left/right in paginated mode desynchronizes
    // column phase-lock with horizontal scroll delta, causing multi-column drift.
    if (isScrolled && doc.body && doc.body.style) {
      doc._noveraTargetMargin = margin;
      if (doc.body.style.getPropertyValue('padding-left') !== margin ||
          doc.body.style.getPropertyPriority('padding-left') !== 'important') {
        doc.body.style.setProperty('padding-left', margin, 'important');
      }
      if (doc.body.style.getPropertyValue('padding-right') !== margin ||
          doc.body.style.getPropertyPriority('padding-right') !== 'important') {
        doc.body.style.setProperty('padding-right', margin, 'important');
      }
    } else if (doc.body && doc.body.style) {
      doc._noveraTargetMargin = null;
      if (doc._noveraBodyStyleObserver) {
        doc._noveraBodyStyleObserver.disconnect();
        doc._noveraBodyStyleObserver = null;
      }
    }

    // Ensure #novera-page-custom-style is always the very last element in head
    // so its !important rules cascade over every author stylesheet in the EPUB.
    let styleEl = doc.getElementById('novera-page-custom-style');
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = 'novera-page-custom-style';
      doc.head.appendChild(styleEl);
    } else if (styleEl.nextElementSibling) {
      doc.head.appendChild(styleEl);
    }

    const customFontFaceCss = (typeof ReaderSettings !== 'undefined' && typeof ReaderSettings.getCustomFontFaceCss === 'function')
      ? ReaderSettings.getCustomFontFaceCss()
      : '';
    styleEl.textContent = `
      ${customFontFaceCss}
      html, body {
        background-color: ${colors.bg} !important;
        color: ${colors.text} !important;
      }
      body {
        font-family: ${fontFam} !important;
        font-size: ${fontSize}px !important;
        line-height: ${lineHeight} !important;
        word-spacing: ${wordSpacing}em !important;
        letter-spacing: ${letterSpacing}em !important;
        ${isScrolled ? `padding-left: ${margin} !important;\n        padding-right: ${margin} !important;` : ''}
        ${alignCss}
      }
      p, div, li, blockquote, dd, dt, span, article, section, main {
        font-family: ${fontFam} !important;
        color: ${colors.text} !important;
        line-height: ${lineHeight} !important;
        word-spacing: ${wordSpacing}em !important;
        letter-spacing: ${letterSpacing}em !important;
        ${alignCss}
      }
      ${alignment !== 'auto' ? `/* Maximize specificity against stubborn EPUB stylesheets (.calibre, #id, etc.) */
      body *[class], body *[id], body p, body div, body span {
        text-align: ${alignment} !important;
      }` : ''}
      p, div, li, blockquote {
        hyphens: ${hyphensVal} !important;
        -webkit-hyphens: ${hyphensVal} !important;
      }
      small, figcaption, cite, .muted, .secondary, [class*="muted"], [class*="secondary"] {
        color: ${colors.muted} !important;
      }
      p, li, blockquote {
        font-size: ${fontSize}px !important;
      }
      p {
        margin-bottom: ${paraSpacing}em !important;
      }
      h1, h2, h3, h4, h5, h6 {
        color: ${colors.text} !important;
        font-family: ${headingFam} !important;
      }
      a, a:link, a:visited {
        color: ${colors.link} !important;
        ${underlineCss}
      }
      ::selection {
        background: ${colors.selection} !important;
        color: ${colors.selectionText} !important;
      }
    `;

    // Strip inline text-align only if non-empty, and do it on body + block elements
    if (doc.body) {
      if (doc.body.style?.textAlign) doc.body.style.removeProperty('text-align');
      const styledElements = doc.body.querySelectorAll('[style*="text-align"], [style*="text-align"]');
      styledElements.forEach(el => {
        el.style.removeProperty('text-align');
      });
    }
  }

  function bindIframeKeyboard(doc) {
    if (!doc) return;
    doc.addEventListener('keydown', (e) => {
      // Dispatch to the outer window so the main app keyboard handler fires.
      // Some Electron/Chromium builds swallow synthetic events whose target is
      // the Window object, so we also call the global handler directly as a
      // guaranteed fallback — this is what makes arrow-key navigation reliable.
      const synthetic = new KeyboardEvent('keydown', {
        key: e.key,
        code: e.code,
        keyCode: e.keyCode,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        bubbles: true,
        cancelable: true
      });
      // Attempt via standard event dispatch first.
      const handled = !window.dispatchEvent(synthetic);
      if (!handled) {
        // Direct fallback: replicate only the reader navigation actions that
        // arrow keys perform, scoped so we never double-fire other shortcuts.
        const navKeys = new Set(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','PageDown','PageUp',' ']);
        if (navKeys.has(e.key) && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          const flow = (typeof ReaderSettings !== 'undefined')
            ? ReaderSettings.getSettings().flow : 'paginated';
          const inScrollMode = flow === 'scrolled';
          const pageDelta = Math.max(200, Math.round(window.innerHeight * 0.75));
          if (e.key === 'ArrowRight') {
            inScrollMode ? scrollBy(0, 150) : next();
          } else if (e.key === 'ArrowLeft') {
            inScrollMode ? scrollBy(0, -150) : prev();
          } else if (e.key === 'PageDown') {
            inScrollMode ? scrollBy(0, pageDelta) : next();
          } else if (e.key === 'PageUp') {
            inScrollMode ? scrollBy(0, -pageDelta) : prev();
          } else if (e.key === 'ArrowDown') {
            inScrollMode ? scrollBy(0, 100) : next();
          } else if (e.key === 'ArrowUp') {
            inScrollMode ? scrollBy(0, -100) : prev();
          } else if (e.key === ' ') {
            if (inScrollMode) {
              scrollBy(0, e.shiftKey ? -pageDelta : pageDelta);
            } else {
              e.shiftKey ? prev() : next();
            }
          }
        }
      }
    });
  }

  function bindIframeWheel(doc) {
    if (!doc || doc.documentElement.dataset.noveraWheelBound === 'true') return;
    doc.documentElement.dataset.noveraWheelBound = 'true';

    let gestureLocked = false;
    doc.addEventListener('wheel', (event) => {
      const settings = ReaderSettings.getSettings();
      if (settings.flow === 'scrolled') {
        const scroller = rendition?.manager?.container || document.querySelector('#epub-container .epub-container');
        if (scroller) {
          scroller.scrollTop += event.deltaY;
          event.preventDefault();
        }
        return;
      }

      if (Math.abs(event.deltaY) < 8 || gestureLocked) return;

      event.preventDefault();
      gestureLocked = true;
      if (event.deltaY > 0) {
        next();
      } else {
        prev();
      }
      setTimeout(() => { gestureLocked = false; }, 280);
    }, { passive: false });
  }

  function bindIframeNavigation(doc) {
    if (!doc || doc.documentElement.dataset.noveraNavigationBound === 'true') return;
    doc.documentElement.dataset.noveraNavigationBound = 'true';
    let pointerStart = null;
    const interactive = 'a, button, input, select, textarea, [contenteditable], audio, video, iframe';

    doc.addEventListener('pointerdown', (event) => {
      pointerStart = { x: event.clientX, y: event.clientY, target: event.target };
    });
    doc.addEventListener('pointermove', () => { pointerStart = null; });
    doc.addEventListener('pointerup', (event) => {
      const settings = ReaderSettings.getSettings();
      const start = pointerStart;
      pointerStart = null;
      const appPrefs = (typeof AppPrefs !== 'undefined' && typeof AppPrefs.getAll === 'function')
        ? AppPrefs.getAll()
        : {};
      if (settings.mouseNavigation === false || appPrefs.tapToTurn === false || !start || event.button !== 0 ||
          event.target.closest(interactive) || start.target.closest(interactive) ||
          doc.defaultView.getSelection()?.toString().trim()) return;
      if (Math.abs(event.clientX - start.x) > 8 || Math.abs(event.clientY - start.y) > 8) return;
      const zone = Number(settings.navigationZone || 25) / 100;
      const width = doc.documentElement.clientWidth || doc.defaultView.innerWidth;
      if (event.clientX <= width * zone) navigate('previous');
      else if (event.clientX >= width * (1 - zone)) navigate('next');
    });
    doc.addEventListener('pointermove', (event) => {
      const settings = ReaderSettings.getSettings();
      if (settings.mouseNavigation === false || settings.navigationHints === false || event.target.closest(interactive)) return;
      const zone = Number(settings.navigationZone || 25) / 100;
      const width = doc.documentElement.clientWidth || doc.defaultView.innerWidth;
      doc.body.style.cursor = event.clientX <= width * zone ? 'w-resize' : event.clientX >= width * (1 - zone) ? 'e-resize' : '';
    });
  }

  function positionSelectionToolbar(iframeWindow, selection) {
    const toolbar = document.getElementById('selection-toolbar');
    if (!toolbar) return;

    try {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const iframeRect = document.querySelector('#epub-container iframe')?.getBoundingClientRect() || { top: 0, left: 0 };

      const top = iframeRect.top + rect.top - 48;
      const left = iframeRect.left + rect.left + (rect.width / 2);

      toolbar.style.top = `${Math.max(60, top)}px`;
      toolbar.style.left = `${Math.min(window.innerWidth - 180, Math.max(160, left))}px`;
      toolbar.style.transform = 'translateX(-50%)';
      toolbar.classList.add('visible');
    } catch (e) {
      console.warn('Could not position selection toolbar:', e);
    }
  }

  function hideSelectionToolbar() {
    const toolbar = document.getElementById('selection-toolbar');
    if (toolbar) toolbar.classList.remove('visible');
    activeSelection = null;
  }

  function normalizeHref(href) {
    if (!href) return '';
    return String(href).split('#')[0].replace(/^\.\//, '');
  }

  /** Resolve the TOC entry that owns the current spine location. */
  function resolveChapter(href) {
    if (!href || tocItems.length === 0) return null;
    const current = normalizeHref(href);
    if (!current) return null;
    let match = null;
    let bestLength = -1;
    for (const item of tocItems) {
      const itemHref = normalizeHref(item.href);
      if (!itemHref) continue;
      const match2 = current === itemHref || current.endsWith(itemHref) || itemHref.endsWith(current);
      if (match2 && itemHref.length > bestLength) {
        match = item;
        bestLength = itemHref.length;
      }
    }
    return match;
  }

  function updateProgress(location) {
    if (!location && rendition) {
      try {
        if (rendition.location?.start) {
          location = rendition.location;
        } else {
          const loc = rendition.currentLocation?.();
          if (loc && !(loc instanceof Promise) && loc.start) {
            location = loc;
          }
        }
      } catch {
        // Ignore during transitions
      }
    }
    if (!location || !location.start) return;

    const currentCfi = location.start.cfi;
    const href = location.start.href || '';
    let percent = 0;

    if (currentBook && currentBook.locations && currentBook.locations.total > 0) {
      percent = Math.round(currentBook.locations.percentageFromCfi(currentCfi) * 100);
      if (isNaN(percent)) percent = 0;
    }

    // epub.js reports a page index inside the current spine item; combine it
    // with the real generated locations for an honest "page n of m" reading.
    const pageInSection = location.start.displayed?.page;
    const totalPages = location.start.displayed?.total;

    // Spine-based fallback when locations are generating or percentageFromCfi yields 0
    if (percent === 0 && currentBook?.spine?.length) {
      const totalSpine = currentBook.spine.length;
      let spineIdx = location.start.index;
      if (typeof spineIdx !== 'number' || spineIdx < 0) {
        const spineItem = currentBook.spine.get(currentCfi) || currentBook.spine.get(href);
        spineIdx = spineItem ? spineItem.index : 0;
      }
      if (totalSpine > 0 && typeof spineIdx === 'number' && spineIdx >= 0) {
        const intraChapterFraction = (totalPages && totalPages > 1 && pageInSection)
          ? ((pageInSection - 1) / totalPages)
          : 0;
        percent = Math.min(100, Math.max(0, Math.round(((spineIdx + intraChapterFraction) / totalSpine) * 100)));
      }
    }

    const match = findActiveEntry();
    const currentChapter = match ? match.label : (currentBookData?.currentChapter || 'Reading');
    currentActiveHref = href;
    Reader?.refreshNavigationPanel?.();

    const pageLabel = totalPages ? `Page ${pageInSection} of ${totalPages}` : (pageInSection ? `Page ${pageInSection}` : '');

    currentProgress = {
      percent,
      chapter: currentChapter,
      page: Number.isFinite(Number(pageInSection)) ? Number(pageInSection) : null,
      pageCount: Number.isFinite(Number(totalPages)) ? Number(totalPages) : null,
      locationLabel: pageLabel
    };
    currentLocationLabel = pageLabel;

    // Update UI elements
    const chapterEl = document.getElementById('progress-chapter');
    const pageInfoEl = document.getElementById('page-info');
    const fillEl = document.getElementById('reading-stripe-fill');
    const statusChapter = document.getElementById('status-chapter-name');
    const statusPct = document.getElementById('status-progress-pct');
    const statusPage = document.getElementById('status-page');

    if (chapterEl) chapterEl.textContent = currentChapter;
    if (pageInfoEl) pageInfoEl.textContent = pageLabel || '';
    if (fillEl) fillEl.style.width = `${percent}%`;
    document.getElementById('reading-stripe')?.setAttribute('aria-valuenow', String(percent));
    if (statusChapter) statusChapter.textContent = currentChapter;
    if (statusPct) statusPct.textContent = `${percent}% read`;
    if (statusPage) statusPage.textContent = pageLabel;

    // Check if current location is bookmarked
    checkBookmarkStatus(currentCfi);

    // Persist reading progress to NoveraDB
    if (currentBookData && currentBookData.id && AppPrefs.getAll().saveProgress !== false) {
      NoveraDB.updateProgress(currentBookData.id, {
        currentCfi,
        progressPercent: percent,
        currentChapter,
        updateLastRead: Boolean(userInteracted)
      });
    }
  }

  async function checkBookmarkStatus(cfi) {
    if (!currentBookData) return;
    const annotations = await NoveraDB.getAnnotations(currentBookData.id);
    const isBookmarked = annotations.some(a => a.type === 'bookmark' && a.cfiRange === cfi);
    const bmBtn = document.getElementById('bookmark-btn');
    if (bmBtn) {
      bmBtn.classList.toggle('active', isBookmarked);
      bmBtn.style.color = isBookmarked ? 'var(--accent-text)' : '';
    }
  }

  async function loadTableOfContents() {
    if (!currentBook) return;
    const token = currentSessionToken;

    currentNavigation = [];
    lastRenderedSections = [];
    tocItems = [];

    try {
      const navigation = await currentBook.loaded.navigation;
      if (token !== currentSessionToken) return;
      const entries = [];

      function flattenToc(items, depth = 0) {
        (items || []).forEach(item => {
          const label = (item.label || '').trim() || 'Untitled';
          entries.push({
            id: `toc-${entries.length + 1}`,
            label,
            href: item.href,
            target: item.href,
            depth,
            spineIndex: spineIndexFor(item.href)
          });
          if (item.subitems && item.subitems.length > 0) {
            flattenToc(item.subitems, depth + 1);
          }
        });
      }

      flattenToc(navigation.toc);

      if (entries.length === 0) {
        // A book without an NCX/nav document still has a real spine; expose it
        // rather than showing an empty panel.
        const spine = currentBook.spine?.spineItems || [];
        spine.forEach((item, index) => {
          const href = item.href || '';
          if (!href) return;
          entries.push({
            id: `toc-${entries.length + 1}`,
            label: `Section ${index + 1}`,
            href,
            target: href,
            depth: 0,
            spineIndex: index
          });
        });
      }

      tocItems = entries;
      currentNavigation = entries;
      Reader.renderNavigation();
    } catch (err) {
      console.warn('Could not load TOC:', err);
      Reader.renderNavigation();
    }
  }

  /**
   * epub.js reports the reader's position as a spine index, while navigation
   * documents reference documents by href. Resolving each navigation href to
   * its real spine index is what lets "current chapter" be answered for every
   * book, including ones whose chapter files share a single document.
   */
  function spineIndexFor(href) {
    if (!href || !currentBook?.spine) return null;
    try {
      const item = currentBook.spine.get(href);
      return Number.isFinite(item?.index) ? item.index : null;
    } catch (error) {
      return null;
    }
  }

  /** The index of that document in the spine. */
  function getCurrentSpineIndex() {
    if (!rendition) return null;
    try {
      if (Number.isFinite(rendition.location?.start?.index)) {
        return rendition.location.start.index;
      }
      const location = rendition.currentLocation?.();
      const index = (location && !(location instanceof Promise)) ? location.start?.index : null;
      return Number.isFinite(index) ? index : null;
    } catch {
      return null;
    }
  }

  function applyStylesToAllContents() {
    if (!rendition) return;

    try {
      // 1. Update all contents tracked by epub.js
      const contents = rendition.getContents();
      if (contents && contents.length) {
        contents.forEach(content => {
          if (content && content.document) {
            injectPageStyles(content.document);
          }
        });
      }

      // 2. Also check any visible iframe elements in epub-container
      const iframes = document.querySelectorAll('#epub-container iframe');
      iframes.forEach(iframe => {
        try {
          if (iframe.contentDocument) {
            injectPageStyles(iframe.contentDocument);
          }
        } catch (e) {}
      });
    } catch (e) {
      console.warn('Could not inject styles to all contents:', e);
    }
  }

  function scheduleLiveStyleRefresh(immediate = false) {
    if (immediate) {
      if (styleRefreshRaf !== null) {
        cancelAnimationFrame(styleRefreshRaf);
        styleRefreshRaf = null;
      }
      applyStylesToAllContents();
      return;
    }
    // Cancel any pending rAF and queue a new one so rapid successive calls
    // (e.g. slider drag) always fire after the last value is committed.
    if (styleRefreshRaf !== null) {
      cancelAnimationFrame(styleRefreshRaf);
    }
    styleRefreshRaf = requestAnimationFrame(() => {
      styleRefreshRaf = null;
      applyStylesToAllContents();
    });
  }

  let lastDefaultThemeKey = null;

  function registerDefaultTheme() {
    if (!rendition) return;

    const themeName = ThemeManager.getReaderTheme();
    const colors = ThemeManager.getThemeColors(themeName);
    const settings = ReaderSettings.getSettings();

    const fontFam = (typeof ReaderSettings !== 'undefined' && ReaderSettings.getFontCssStack)
      ? ReaderSettings.getFontCssStack(settings.fontFamily)
      : (settings.fontFamily === 'Original' ? 'inherit' : `'${settings.fontFamily}', "Georgia", serif`);

    const key = `${themeName}:${colors.bg}:${colors.text}:${fontFam}:${settings.fontSize}:${settings.lineHeight}`;
    if (key === lastDefaultThemeKey) return;
    lastDefaultThemeKey = key;

    rendition.themes.default({
      body: {
        backgroundColor: colors.bg,
        color: colors.text,
        fontFamily: fontFam,
        fontSize: `${settings.fontSize || 18}px`,
        lineHeight: settings.lineHeight || 1.6
      }
    });
  }

  function applyTheme(themeName) {
    if (!rendition) return;

    // 1. Update epub.js's own injected default theme so it always matches the
    //    current reader theme. Without this, epub.js re-applies the stale initial
    //    colors on every page turn / layout event, causing a visible background
    //    color flash (e.g. white flash when in Sepia / Night themes).
    registerDefaultTheme();

    // 2. Apply theme colors directly to the live iframe DOM immediately so there
    //    is no visible flash between the old and new background colors.
    scheduleLiveStyleRefresh(true);
  }

  function applySettings(settings) {
    if (!settings) {
      settings = (typeof ReaderSettings !== 'undefined') ? ReaderSettings.getSettings?.() : {};
    }
    if (!settings || !rendition) return;

    // Dynamically update column spread (auto vs single) on the live rendition
    if (typeof rendition.spread === 'function' && settings.spread) {
      try {
        rendition.spread(settings.spread);
      } catch (err) {
        console.warn('Rendition spread update warning:', err);
      }
    }

    // Keep epub.js's own injected default theme rule in sync with the current
    // reader theme + settings so that any epub.js-internal re-paint (page turn,
    // layout, resize) uses the correct background/text colors and never flickers
    // back to the stale initial values.
    registerDefaultTheme();

    // Apply typography directly to the iframe DOM via injectPageStyles instead of
    // going through rendition.themes.fontSize / rendition.themes.font, which
    // cause epub.js to rewrite body.style with its default theme colors (white bg,
    // black text) before our custom styles can override them — producing visible
    // theme flicker on sepia / dark themes and triggering redundant layout reflows.
    // All values (font-family, font-size, line-height, colors, margin) are already
    // applied with !important in injectPageStyles, so the theme calls are redundant.
    scheduleLiveStyleRefresh(true);
  }

  function reRender() {
    if (!currentBookData) return;
    let cfi = currentBookData.currentCfi;
    try {
      if (rendition?.location?.start?.cfi) {
        cfi = rendition.location.start.cfi;
      } else {
        const currentLocation = rendition?.currentLocation?.();
        if (currentLocation && !(currentLocation instanceof Promise) && currentLocation.start?.cfi) {
          cfi = currentLocation.start.cfi;
        }
      }
    } catch {
      // Use currentBookData.currentCfi fallback
    }
    openBook(currentBookData, cfi);
  }

  // Navigation
  function navigate(direction) {
    if (!rendition || Date.now() - lastNavigationAt < 120) return;
    lastNavigationAt = Date.now();
    userInteracted = true;
    rendition[direction === 'next' ? 'next' : 'prev']();
  }

  function next() {
    navigate('next');
  }

  function prev() {
    navigate('previous');
  }

  /**
   * Navigation documents point at a document plus a fragment
   * ("chapter3.xhtml#section-4"). epub.js only honours the document part, so
   * displaying the raw string lands on the top of the file. The fragment is
   * therefore scrolled to directly, on the axis epub.js paginates on, which
   * is what makes a table of contents land on the exact chapter rather than
   * the one that happens to share its file.
   */
  function resetToChapterStart(targetFile) {
    const settings = (typeof ReaderSettings !== 'undefined') ? ReaderSettings.getSettings?.() : null;
    const isScrolled = settings?.flow === 'scrolled';
    const scroller = rendition?.manager?.container || document.querySelector('#epub-container .epub-container') || document.getElementById('epub-container');

    if (isScrolled) {
      if (!targetFile) {
        if (scroller) scroller.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        return;
      }
      const normTarget = normalizeHref(targetFile).split('#')[0].replace(/^.*[\\/]/, '');
      const views = rendition?.manager?.views?.all?.() || [];
      const targetView = views.find(v => {
        const h = normalizeHref(v.section?.href || '').split('#')[0].replace(/^.*[\\/]/, '');
        return h === normTarget;
      });

      if (targetView?.element && scroller) {
        scroller.scrollTo({ top: Math.max(0, targetView.element.offsetTop), left: 0, behavior: 'auto' });
        return;
      }

      const doc = getCurrentDocument(targetFile);
      const frame = doc?.defaultView?.frameElement;
      if (frame && scroller) {
        scroller.scrollTo({ top: Math.max(0, frame.offsetTop), left: 0, behavior: 'auto' });
        return;
      }
      if (scroller) scroller.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    } else {
      if (rendition?.manager?.scrollTo) {
        rendition.manager.scrollTo(0, 0, true);
      }
      if (scroller) scroller.scrollLeft = 0;
      const view = getViewContainer();
      if (view) view.scrollLeft = 0;
    }
  }

  async function goTo(target, isProgrammatic = false) {
    if (!rendition || !target) return;
    if (!isProgrammatic) userInteracted = true;

    if (isNavigating) {
      pendingNavigation = { target, isProgrammatic };
      return;
    }

    isNavigating = true;
    try {
      await performGoTo(target, isProgrammatic);
    } catch (err) {
      console.warn('Navigation error in goTo:', err);
    } finally {
      isNavigating = false;
      if (pendingNavigation) {
        const nextNav = pendingNavigation;
        pendingNavigation = null;
        goTo(nextNav.target, nextNav.isProgrammatic);
      }
    }
  }

  async function performGoTo(target, isProgrammatic = false) {
    const text = String(target);
    const at = text.indexOf('#');
    if (at < 0) {
      await rendition.display(text);
      resetToChapterStart(text);
      requestAnimationFrame(() => resetToChapterStart(text));
      setTimeout(() => resetToChapterStart(text), 150);
      return;
    }

    const file = text.slice(0, at);
    const fragment = text.slice(at + 1);
    if (!fragment) {
      await rendition.display(file);
      resetToChapterStart(file);
      requestAnimationFrame(() => resetToChapterStart(file));
      setTimeout(() => resetToChapterStart(file), 150);
      return;
    }

    if (scrollToFragment(fragment, file)) return;

    // epub.js finishes positioning a freshly displayed document after it
    // announces the render, so the scroll is applied again once the engine
    // has settled on the new section.
    const onRendered = () => {
      rendition.off('rendered', onRendered);
      if (!scrollToFragment(fragment, file)) {
        resetToChapterStart(file);
        return;
      }
      requestAnimationFrame(() => scrollToFragment(fragment, file));
      setTimeout(() => scrollToFragment(fragment, file), 150);
    };
    rendition.on('rendered', onRendered);
    await rendition.display(file);
  }

  function getCurrentDocument(targetHref) {
    if (!rendition) return null;
    const contents = rendition.getContents?.() || [];
    if (contents.length === 0) return null;
    if (contents.length === 1 && !targetHref) return contents[0]?.document || null;

    if (targetHref) {
      const normTarget = normalizeHref(targetHref);
      const match = contents.find(c => {
        const h = normalizeHref(c.section?.href || c.cfiBase);
        return h && (h === normTarget || normTarget.endsWith(h) || h.endsWith(normTarget));
      });
      if (match?.document) return match.document;
    }

    try {
      const loc = rendition.location?.start ? rendition.location : null;
      const safeLoc = loc || (rendition.currentLocation && !(rendition.currentLocation() instanceof Promise) ? rendition.currentLocation() : null);
      if (safeLoc?.start?.href) {
        const locHref = normalizeHref(safeLoc.start.href);
        const match = contents.find(c => {
          const h = normalizeHref(c.section?.href);
          return h && (h === locHref || locHref.endsWith(h) || h.endsWith(locHref));
        });
        if (match?.document) return match.document;
      }
    } catch {
      // Ignore during transitions
    }

    const container = document.getElementById('epub-container');
    const containerRect = container?.getBoundingClientRect() || { top: 0, bottom: window.innerHeight };
    for (const c of contents) {
      const frame = c.document?.defaultView?.frameElement;
      if (frame) {
        const rect = frame.getBoundingClientRect();
        if (rect.bottom > containerRect.top + 20 && rect.top < containerRect.bottom - 20) {
          return c.document;
        }
      }
    }

    return contents[0]?.document || null;
  }

  function findFragmentElement(doc, fragment) {
    if (doc && fragment) {
      const el = doc.getElementById(fragment)
        || doc.querySelector(`[name="${CSS.escape(fragment)}"]`);
      if (el) return el;
    }
    if (fragment && rendition?.getContents) {
      const contents = rendition.getContents() || [];
      for (const c of contents) {
        const d = c.document;
        if (d && d !== doc) {
          const el = d.getElementById(fragment)
            || d.querySelector(`[name="${CSS.escape(fragment)}"]`);
          if (el) return el;
        }
      }
    }
    return null;
  }

  function scrollToFragment(fragment, targetFile) {
    const doc = getCurrentDocument(targetFile);
    const element = findFragmentElement(doc, fragment);
    if (!element) return false;

    const axis = readingAxis(doc);
    if (axis === 'x') {
      const view = rendition?.manager?.container || getViewContainer();
      if (!view) return false;
      const pageWidth = view.clientWidth || window.innerWidth || 800;
      const containerRect = view.getBoundingClientRect();
      const currentScroll = view.scrollLeft || 0;
      const elementRect = element.getBoundingClientRect();
      const absoluteLeft = currentScroll + (elementRect.left - containerRect.left);
      const targetPage = Math.max(0, Math.floor(absoluteLeft / pageWidth) * pageWidth);
      if (rendition?.manager?.scrollTo) {
        rendition.manager.scrollTo(targetPage, 0, true);
      }
      view.scrollLeft = targetPage;
    } else {
      const scroller = rendition?.manager?.container || document.querySelector('#epub-container .epub-container') || document.getElementById('epub-container');
      const frame = element.ownerDocument?.defaultView?.frameElement || doc?.defaultView?.frameElement;
      const frameTop = frame ? frame.offsetTop : 0;
      const win = element.ownerDocument?.defaultView || doc?.defaultView;
      const pageY = win?.pageYOffset || 0;
      const clientTop = element.ownerDocument?.documentElement?.clientTop || 0;
      const elementTop = element.getBoundingClientRect().top + pageY - clientTop;
      const targetTop = Math.max(0, frameTop + elementTop - 20);
      if (scroller) {
        scroller.scrollTo({ top: targetTop, left: 0, behavior: 'auto' });
      } else if (win) {
        win.scrollTo({ top: targetTop, left: 0, behavior: 'auto' });
      }
    }
    return true;
  }

  function scrollBy(dx, dy) {
    if (!rendition) return;
    userInteracted = true;

    const settings = ReaderSettings.getSettings();
    if (settings.flow !== 'scrolled') {
      // Paginated mode has no vertical document scroll position; use the
      // existing page navigation semantics.
      if (dy < 0) prev();
      else if (dy > 0) next();
      return;
    }

    const scroller = rendition?.manager?.container || document.querySelector('#epub-container .epub-container') || document.getElementById('epub-container');
    if (scroller) {
      scroller.scrollBy({ left: dx, top: dy, behavior: 'auto' });
      return;
    }

    const iframe = document.querySelector('#epub-container iframe');
    const doc = iframe?.contentDocument;
    const win = iframe?.contentWindow;
    if (!iframe || !doc || !win) return;

    // epub.js owns the EPUB document inside the iframe. Scroll that document
    // directly instead of scrolling the Electron reader shell.
    const scrollingElement = doc.scrollingElement || doc.documentElement || doc.body;
    if (scrollingElement) {
      const before = scrollingElement.scrollTop;
      scrollingElement.scrollTop = before + dy;
      if (scrollingElement.scrollTop !== before) return;
    }

    // Some EPUBs expose the scroll position through the iframe window.
    const beforeY = win.scrollY;
    win.scrollBy({ left: dx, top: dy, behavior: 'auto' });
    if (win.scrollY !== beforeY) return;

    // Final fallback for EPUB documents whose body owns the scroll box.
    if (doc.body) {
      doc.body.scrollTop = Math.max(0, doc.body.scrollTop + dy);
    }
  }

  // Annotations & Highlights
  async function addHighlight(color = 'yellow', note = '') {
    if (!activeSelection || !currentBookData) return;

    const { cfiRange, text, chapter } = activeSelection;
    const annotation = {
      id: Utils.generateId(),
      bookId: currentBookData.id,
      type: note ? 'note' : 'highlight',
      cfiRange,
      text,
      note,
      color,
      chapter,
      dateAdded: Date.now()
    };

    await NoveraDB.saveAnnotation(annotation);
    annotationCache.push(annotation);
    renderHighlightOnPage(annotation);
    hideSelectionToolbar();
    refreshAnnotationsPanel();
    Utils.toast('Highlight saved', 'success');
  }

  function renderHighlightOnPage(ann) {
    if (!rendition || !ann.cfiRange) return;
    const hex = HIGHLIGHT_COLORS[ann.color] || HIGHLIGHT_COLORS.yellow;

    try {
      rendition.annotations.highlight(
        ann.cfiRange,
        {},
        () => {
          // Click highlight opens annotations drawer
          document.getElementById('annotations-toggle-btn')?.click();
        },
        'hl-' + ann.id,
        {
          fill: hex,
          'fill-opacity': '0.38'
        }
      );
    } catch (e) {
      console.warn('Highlight render exception:', e);
    }
  }

  async function loadAnnotations(bookId) {
    const token = currentSessionToken;
    const annotations = await NoveraDB.getAnnotations(bookId);
    if (token !== currentSessionToken || !currentBookData || currentBookData.id !== bookId) return;
    annotationCache = annotations;
    annotationCache.forEach(ann => {
      if (ann.type === 'highlight' || ann.type === 'note') {
        renderHighlightOnPage(ann);
      }
    });
  }

  async function toggleBookmark() {
    if (!rendition || !currentBookData) return;
    let loc = null;
    try {
      loc = rendition.location?.start ? rendition.location : null;
      if (!loc) {
        const cl = rendition.currentLocation?.();
        if (cl && !(cl instanceof Promise)) loc = cl;
      }
    } catch {
      // Ignore during transitions
    }
    if (!loc || !loc.start) return;

    const cfi = loc.start.cfi;
    const existing = annotationCache.find(a => a.type === 'bookmark' && a.cfiRange === cfi);

    if (existing) {
      await NoveraDB.deleteAnnotation(existing.id);
      annotationCache = annotationCache.filter(annotation => annotation.id !== existing.id);
      Utils.toast('Bookmark removed');
    } else {
      const chapter = document.getElementById('progress-chapter').textContent || 'Bookmark';
      const bm = {
        id: Utils.generateId(),
        bookId: currentBookData.id,
        type: 'bookmark',
        cfiRange: cfi,
        text: `Page bookmark at ${loc.start.displayed?.page || ''}`,
        note: '',
        color: 'purple',
        chapter,
        dateAdded: Date.now()
      };
      await NoveraDB.saveAnnotation(bm);
      annotationCache.push(bm);
      Utils.toast('Page bookmarked', 'success');
    }

    checkBookmarkStatus(cfi);
    refreshAnnotationsPanel();
  }

  async function refreshAnnotationsPanel() {
    if (!currentBookData) return;
    const listEl = document.getElementById('ann-list-content');
    if (!listEl) return;

    const activeTab = document.querySelector('.ann-tab.active')?.dataset.tab || 'highlights';

    let filtered = [];
    if (activeTab === 'highlights') {
      filtered = annotationCache.filter(a => a.type === 'highlight');
    } else if (activeTab === 'notes') {
      filtered = annotationCache.filter(a => a.type === 'note');
    } else if (activeTab === 'bookmarks') {
      filtered = annotationCache.filter(a => a.type === 'bookmark');
    }

    listEl.innerHTML = '';
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state" style="padding:var(--sp-8);">
        <p>No ${activeTab} yet.</p>
      </div>`;
      return;
    }

    filtered.forEach(item => {
      const card = document.createElement('div');
      card.className = item.type === 'bookmark' ? 'bookmark-item' : 'ann-item';

      if (item.type === 'bookmark') {
        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div>
              <div class="bookmark-label"><svg class="bookmark-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.8L6 21V4.75Z"/></svg>${Utils.escapeHTML(item.chapter)}</div>
              <div class="bookmark-date">${Utils.formatDate(item.dateAdded)}</div>
            </div>
            <button class="btn btn-ghost icon-btn btn-sm delete-ann-btn" title="Delete bookmark">✕</button>
          </div>
        `;
      } else {
        const hex = HIGHLIGHT_COLORS[item.color] || HIGHLIGHT_COLORS.yellow;
        card.innerHTML = `
          <div class="ann-highlight-bar" style="background:${hex};"></div>
          <p class="ann-text">"${Utils.escapeHTML(item.text)}"</p>
          ${item.note ? `<div class="ann-note-text">Note: ${Utils.escapeHTML(item.note)}</div>` : ''}
          <div class="ann-meta">
            <span class="ann-chapter">${Utils.escapeHTML(item.chapter)} · ${Utils.formatDate(item.dateAdded)}</span>
            <div class="ann-actions">
              <button class="btn btn-ghost icon-btn btn-sm delete-ann-btn" title="Delete">✕</button>
            </div>
          </div>
        `;
      }

      // Jump to annotation on click
      card.addEventListener('click', (e) => {
        if (e.target.closest('.delete-ann-btn')) return;
        goTo(item.cfiRange);
        document.getElementById('annotations-panel')?.classList.remove('open');
        document.getElementById('panel-overlay')?.classList.remove('visible');
      });

      // Delete annotation handler
      const delBtn = card.querySelector('.delete-ann-btn');
      if (delBtn) {
        delBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await NoveraDB.deleteAnnotation(item.id);
          annotationCache = annotationCache.filter(annotation => annotation.id !== item.id);
          refreshAnnotationsPanel();
          if (currentBookData) {
            let bookmarkCfi = null;
            try {
              bookmarkCfi = rendition?.location?.start?.cfi;
              if (!bookmarkCfi) {
                const cl = rendition?.currentLocation?.();
                if (cl && !(cl instanceof Promise)) bookmarkCfi = cl?.start?.cfi;
              }
            } catch {
              // Ignore
            }
            checkBookmarkStatus(bookmarkCfi);
          }
        });
      }

      listEl.appendChild(card);
    });
  }

  // In-book Search
  async function searchBook(query) {
    const generation = ++searchGeneration;
    if (!currentBook || !query || query.trim().length < 2) {
      searchResults = [];
      currentSearchIdx = -1;
      return;
    }

    const countEl = document.getElementById('search-count');
    const resultsEl = document.getElementById('search-results');
    if (countEl) countEl.textContent = 'Searching...';
    if (resultsEl) resultsEl.innerHTML = '<div class="search-empty">Searching book chapters...</div>';

    searchResults = [];
    currentSearchIdx = -1;

    try {
      // Search through each spine section
      const spine = currentBook.spine?.spineItems || [];
      const concurrency = 3;
      let nextIndex = 0;
      const worker = async () => {
        while (nextIndex < spine.length && generation === searchGeneration) {
          const item = spine[nextIndex++];
          try {
            await item.load(currentBook.load.bind(currentBook));
            const results = item.find(query.trim());
            if (results?.length) searchResults.push(...results);
          } catch (err) {
            console.warn('Spine item search skipped:', err.message || err);
          } finally {
            try { item.unload(); } catch (_) {}
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, spine.length) }, worker));
      if (generation !== searchGeneration) return;

      if (countEl) countEl.textContent = `${searchResults.length} results`;
      if (resultsEl) resultsEl.innerHTML = '';
      return searchResults;
    } catch (e) {
      console.error('In-book search error:', e);
      if (countEl) countEl.textContent = 'Search failed';
      return [];
    }
  }

  function getSearchResults() {
    return searchResults;
  }

  function goToSearchResult(index) {
    if (searchResults.length === 0) return null;
    const total = searchResults.length;
    currentSearchIdx = ((index % total) + total) % total;
    const hit = searchResults[currentSearchIdx];
    goTo(hit.cfi);
    if (hit.excerpt) {
      // Reveal the match inside the rendered page when the range resolves.
      try {
        const range = rendition.range(hit.cfi);
        if (range) range.start.contents.addClass('search-hit-active');
      } catch { /* off-page ranges are simply skipped */ }
    }
    return { index: currentSearchIdx, total };
  }

  function nextSearchResult() {
    return goToSearchResult(currentSearchIdx + 1);
  }

  function prevSearchResult() {
    return goToSearchResult(currentSearchIdx - 1);
  }

  function showLoading(show, text = 'Loading...') {
    const loader = document.getElementById('reader-loading');
    const label = document.getElementById('reader-loading-text');
    if (loader) {
      loader.classList.toggle('hidden', !show);
      if (show) {
        // Paint the overlay with the current reader theme background so the
        // loading screen never shows white during a flow / column re-render.
        try {
          const tn = ThemeManager.getReaderTheme();
          const bg = ThemeManager.getThemeColors(tn)?.bg;
          if (bg) loader.style.backgroundColor = bg;
        } catch { /* ThemeManager may not be ready on first load */ }
      }
    }
    if (label && text) label.textContent = text;
  }

  function isLoaded() {
    return isBookLoaded;
  }

  function getActiveSelection() {
    return activeSelection;
  }

  function getScrollContainer() {
    if (!isBookLoaded) return null;
    const settings = typeof ReaderSettings !== 'undefined' ? ReaderSettings.getSettings() : {};
    if (settings.flow !== 'scrolled') return null;
    const scroller = rendition?.manager?.container || document.querySelector('#epub-container .epub-container');
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) return scroller;
    const iframe = document.querySelector('#epub-container iframe');
    const doc = iframe?.contentDocument;
    const win = iframe?.contentWindow;
    if (doc && win) {
      const el = doc.scrollingElement || doc.documentElement || doc.body;
      if (el && el.scrollHeight > (win.innerHeight || el.clientHeight || 0) + 1) {
        return { window: win, documentElement: doc.documentElement, body: doc.body, ownerDocument: doc };
      }
    }
    return scroller || null;
  }

  return {
    openBook,
    applyTheme,
    applySettings,
    reRender,
    navigate,
    next,
    prev,
    goTo,
    scrollBy,
    getScrollContainer,
    addHighlight,
    toggleBookmark,
    refreshAnnotationsPanel,
    searchBook,
    nextSearchResult,
    prevSearchResult,
    getSearchResults,
    goToSearchResult,
    isLoaded,
    getActiveSelection,
    getCapabilities,
    getFormat,
    getProgress,
    getLocation,
    getNavigation,
    getActiveNavId,
    getZoom,
    setZoom,
    waitForLocations,
    cfiFromPercentage,
    destroy,
    setInitialCfi: (cfi) => { initialCfi = cfi; },
    hasUserInteracted: () => userInteracted,
    getSearchResultCount: () => searchResults.length
  };
})();
