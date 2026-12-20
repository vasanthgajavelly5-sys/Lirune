/**
 * Lirune Reader — Main Application Coordinator
 * Boots app, manages view transitions, drawer panels, modals, and hotkeys.
 */

const App = (() => {
  let activeView = 'library'; // 'library' | 'reader'
  let currentBookId = null;
  let currentDirectBook = null;
  let focusMode = false;
  let nativeFullscreen = false;
  let homeZoom = 100;
  let homeZoomControl = null;

  async function init() {
    // Bind window controls immediately so minimize, maximize, and close always work
    bindWindowControls();

    // Initialize subsystem managers in parallel (they share a single cached DB
    // connection, so parallel init avoids sequential IndexedDB round-trips)
    showLibraryLoading(true);
    try {
      await Promise.all([
        ThemeManager.init(),
        ReaderSettings.init(),
        AppPrefs.init(),
        ReadAloud.init(),
        Library.init()
      ]);
    } catch (err) {
      console.error('Subsystem initialization error:', err);
    } finally {
      hideLibraryLoading();
    }

    SettingsUI.init();
    if (typeof Utils !== 'undefined' && typeof Utils.enhanceAllSelects === 'function') {
      Utils.enhanceAllSelects();
    }

    homeZoomControl = ZoomControl.create('home-zoom-control', {
      min: 75,
      max: 150,
      step: 10,
      label: 'Home zoom',
      onChange: value => applyHomeZoom(value)
    });
    Reader.init();
    if (typeof PdfSigning !== 'undefined') PdfSigning.init();
    if (typeof AutoScroll !== 'undefined') AutoScroll.init();

    window.noveraDesktop?.getVersion?.().then(version => {
      for (const id of ['about-version', 'info-popover-version']) {
        const versionEl = document.getElementById(id);
        if (versionEl) versionEl.textContent = version;
      }
    }).catch(() => {});

    bindNavigationEvents();
    bindDrawersAndModals();
    bindSelectionToolbar();
    bindKeyboardShortcuts();
    bindSearchOverlay();
    bindFullscreenState();
    bindViewportClamping();

    console.log('Lirune Reader successfully initialized');

    if (AppPrefs.getAll().restoreLastBook && activeView === 'library') {
      const hasPendingExternal = await window.noveraDesktop?.hasPendingOpenFile?.().catch(() => false);
      if (!hasPendingExternal && !window.__externalFileOpening && activeView === 'library') {
        const books = await NoveraDB.getAllBooks().catch(() => []);
        const recent = books
          ?.filter(b => b.lastReadDate && b.lastReadDate > 0)
          ?.sort((a, b) => (b.lastReadDate || 0) - (a.lastReadDate || 0));
        if (recent && recent.length > 0 && !window.__externalFileOpening && activeView === 'library') {
          openReader(recent[0].id);
        }
      }
    }
  }

  // View Switching
  function applyHomeZoom(value) {
    homeZoom = Number(value) || 100;
    const libView = document.getElementById('library-view');
    if (!libView) return;
    // CSS zoom on the view scales the existing DOM in place. The library is
    // never re-rendered, so filters, sorting, favourites and collections keep
    // their state and 300+ book libraries stay fast.
    libView.style.zoom = `${homeZoom}%`;
    if (libView.classList.contains('hidden')) libView.style.zoom = '';
  }

  function adjustHomeZoom(delta) {
    homeZoomControl?.adjust(delta);
  }

  function setHomeZoom(value) {
    homeZoomControl?.set(value);
  }

  function getHomeZoom() {
    return homeZoomControl?.get() ?? 100;
  }

  function bindViewportClamping() {
    const clamp = () => {
      homeZoomControl?.clampToViewport();
      Reader.clampZoomControl?.();
    };
    window.addEventListener('resize', clamp);
    window.addEventListener('scroll', clamp, true);
  }

  async function openLibrary() {
    activeView = 'library';
    currentBookId = null;
    currentDirectBook = null;
    document.title = 'Lirune Reader — A calm home for your books';
    closeAllPanels();
    if (typeof ReadAloud !== 'undefined') ReadAloud.stop();
    if (typeof ReaderSettings !== 'undefined') {
      await ReaderSettings.unloadBookSettings();
    }

    try {
      await Reader.close();
    } catch (e) {
      console.warn('Reader close warning:', e);
    }

    // Refresh library state completely BEFORE making it visible
    // so that the library renders only ONCE, preventing any visible flicker/blink
    await Library.loadAndRenderBooks();

    document.body.classList.remove('reader-open');
    if (typeof ThemeManager !== 'undefined') ThemeManager.syncReaderPanels?.(false);

    const libView = document.getElementById('library-view');
    const readerView = document.getElementById('reader-view');
    document.getElementById('sign-pdf-btn')?.classList.add('hidden');

    if (readerView) {
      readerView.classList.remove('active');
      readerView.classList.add('hidden');
    }
    if (libView) {
      libView.classList.remove('hidden');
      libView.classList.add('active');
    }
  }

  async function openDirectReader(book) {
    if (!book) return;
    currentDirectBook = book;
    currentBookId = book.id || `direct_${Date.now()}`;
    activeView = 'reader';
    closeAllPanels();
    document.body.classList.add('reader-open');
    if (typeof ThemeManager !== 'undefined') ThemeManager.syncReaderPanels?.(true);

    const libView = document.getElementById('library-view');
    const readerView = document.getElementById('reader-view');
    libView?.classList.remove('active');
    libView?.classList.add('hidden');
    readerView?.classList.remove('hidden');
    readerView?.classList.add('active');

    const success = await Reader.open(book);
    if (!success) {
      openLibrary();
      return;
    }
    if (!book.isDirectOpen && !book.isArchiveEntry && book.id) {
      await NoveraDB.updateBookMetadata(book.id, { lastReadDate: Date.now() }).catch(() => {});
    }
    document.getElementById('sign-pdf-btn')?.classList.toggle('hidden', book.format !== 'pdf');
  }

  async function openReader(bookId, overrideRecord = null) {
    currentDirectBook = null;
    const book = overrideRecord || await NoveraDB.getBook(bookId);
    if (!book) {
      Utils.toast('Could not find book in storage', 'error');
      return;
    }

    currentBookId = bookId;
    activeView = 'reader';
    closeAllPanels();
    document.body.classList.add('reader-open');
    if (typeof ReaderSettings !== 'undefined') {
      await ReaderSettings.loadBookSettings(bookId);
    }
    if (typeof ThemeManager !== 'undefined') ThemeManager.syncReaderPanels?.(true);

    const libView = document.getElementById('library-view');
    const readerView = document.getElementById('reader-view');

    if (libView) {
      libView.classList.remove('active');
      libView.classList.add('hidden');
    }
    if (readerView) {
      readerView.classList.remove('hidden');
      readerView.classList.add('active');
    }

    const success = await Reader.open(book);
    if (!success) {
      openLibrary();
      return;
    }
    if (!book.isDirectOpen && !book.isArchiveEntry && book.id) {
      await NoveraDB.updateBookMetadata(book.id, { lastReadDate: Date.now() }).catch(() => {});
    }
    document.getElementById('sign-pdf-btn')?.classList.toggle('hidden', book.format !== 'pdf');
  }

  function bindNavigationEvents() {
    // Back to library button
    const backBtn = document.getElementById('back-to-library-btn');
    if (backBtn) {
      backBtn.addEventListener('click', openLibrary);
    }

    // Prev / Next page buttons
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    if (prevBtn) prevBtn.addEventListener('click', () => Reader.prev());
    if (nextBtn) nextBtn.addEventListener('click', () => Reader.next());

    // Bookmark button
    const bmBtn = document.getElementById('bookmark-btn');
    if (bmBtn) {
      bmBtn.addEventListener('click', () => Reader.toggleBookmark());
    }

    // Fullscreen toggle button
    const fsBtn = document.getElementById('fullscreen-btn');
    if (fsBtn) {
      fsBtn.addEventListener('click', toggleFullscreen);
    }

    // Print button
    const printBtn = document.getElementById('print-reader-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        void printCurrentReader();
      });
    }

    // Page-fit controls (fixed-layout and image formats only)
    document.querySelectorAll('[data-fit]').forEach(button => {
      button.addEventListener('click', () => {
        Reader.setFit(button.dataset.fit);
        document.querySelectorAll('[data-fit]').forEach(other => {
          other.classList.toggle('active', other === button);
        });
      });
    });

    const focusFloatingControls = document.getElementById('focus-floating-controls');
    const readerView = document.getElementById('reader-view');
    if (focusFloatingControls && readerView && focusFloatingControls.parentElement !== readerView) {
      readerView.appendChild(focusFloatingControls);
    }
  }

  let printPreviewBytes = null;
  let printPreviewLandscape = false;
  let printPreviewBound = false;

  async function renderPrintPreviewPages(landscape) {
    const pagesHost = document.getElementById('print-preview-pages');
    const metaEl = document.getElementById('print-preview-meta');
    if (!pagesHost || !metaEl) return;

    printPreviewLandscape = Boolean(landscape);
    document.querySelectorAll('.print-orientation-group [data-orientation]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.orientation === (printPreviewLandscape ? 'landscape' : 'portrait'));
    });

    metaEl.textContent = 'Rendering print preview…';
    pagesHost.innerHTML = '';
    printPreviewBytes = null;

    try {
      const fmt = Reader.getFormatInfo?.()?.id;
      let rawBytes = null;
      if (fmt === 'pdf' && typeof Reader.getAdapter?.()?.loadBytes === 'function') {
        rawBytes = await Reader.getAdapter().loadBytes();
      } else if (typeof window.noveraDesktop?.renderPrintPreview === 'function') {
        const res = await window.noveraDesktop.renderPrintPreview({ landscape: printPreviewLandscape });
        if (!res?.success || !res.data) {
          throw new Error(res?.reason || 'Preview could not be generated.');
        }
        rawBytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data);
      }
      if (!rawBytes || rawBytes.length === 0) {
        throw new Error('Empty preview document.');
      }
      printPreviewBytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);

      if (!window.pdfjsLib) {
        metaEl.textContent = `Ready (${Math.round(printPreviewBytes.byteLength / 1024)} KB PDF)`;
        return;
      }

      const pdfDoc = await window.pdfjsLib.getDocument({ data: printPreviewBytes.slice() }).promise;
      metaEl.textContent = `${pdfDoc.numPages} page${pdfDoc.numPages === 1 ? '' : 's'} · ${printPreviewLandscape ? 'Landscape' : 'Portrait'}`;

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1.5, Math.max(0.65, 580 / Math.max(1, baseViewport.width)));
        const viewport = page.getViewport({ scale });
        const card = document.createElement('div');
        card.className = 'print-preview-page-card';
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;
        const caption = document.createElement('div');
        caption.className = 'print-preview-page-num';
        caption.textContent = `Page ${pageNum} of ${pdfDoc.numPages}`;
        card.appendChild(canvas);
        card.appendChild(caption);
        pagesHost.appendChild(card);
      }
    } catch (err) {
      metaEl.textContent = `Preview unavailable: ${err?.message || 'Unknown error'}`;
    }
  }

  function bindPrintPreviewModal() {
    if (printPreviewBound) return;
    printPreviewBound = true;
    const modal = document.getElementById('print-preview-modal');
    const closePreview = () => modal?.classList.add('hidden');
    document.getElementById('close-print-preview-btn')?.addEventListener('click', closePreview);
    document.getElementById('print-preview-cancel-btn')?.addEventListener('click', closePreview);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closePreview();
    });
    document.querySelectorAll('.print-orientation-group [data-orientation]').forEach((btn) => {
      btn.addEventListener('click', () => {
        void renderPrintPreviewPages(btn.dataset.orientation === 'landscape');
      });
    });
    document.getElementById('print-preview-save-btn')?.addEventListener('click', async () => {
      if (!printPreviewBytes || typeof window.noveraDesktop?.savePrintPdf !== 'function') return;
      const title = document.getElementById('reader-title')?.textContent?.trim() || 'document';
      const res = await window.noveraDesktop.savePrintPdf({
        defaultName: `${title}.pdf`,
        data: printPreviewBytes,
      });
      if (res?.success) {
        Utils?.toast?.('Saved print PDF', 'success');
      }
    });
    document.getElementById('print-preview-confirm-btn')?.addEventListener('click', async () => {
      closePreview();
      if (typeof window.noveraDesktop?.printDocument === 'function') {
        try {
          const res = await window.noveraDesktop.printDocument({ landscape: printPreviewLandscape });
          if (res && !res.success && res.reason && String(res.reason).toLowerCase() !== 'cancelled') {
            Utils?.toast?.(`Print could not complete: ${res.reason}`, 'error');
          }
        } catch (err) {
          Utils?.toast?.(`Print failed: ${err?.message || 'Unknown error'}`, 'error');
        }
      } else if (typeof window.print === 'function') {
        window.print();
      }
    });
  }

  async function printCurrentReader() {
    if (activeView !== 'reader') return;
    if (!Reader.isCurrentFormatPrintable?.()) {
      Utils?.toast?.('Printing is only available for documents, notes, PDFs, Markdown, spreadsheets, and text files.', 'info');
      return;
    }
    if (typeof AutoScroll !== 'undefined') AutoScroll.pause?.('Paused for print');

    const modal = document.getElementById('print-preview-modal');
    if (modal && (typeof window.noveraDesktop?.renderPrintPreview === 'function' || Reader.getFormatInfo?.()?.id === 'pdf')) {
      bindPrintPreviewModal();
      modal.classList.remove('hidden');
      await renderPrintPreviewPages(false);
      return;
    }
    if (typeof window.noveraDesktop?.printDocument === 'function') {
      try {
        const res = await window.noveraDesktop.printDocument();
        if (res && !res.success && res.reason && String(res.reason).toLowerCase() !== 'cancelled') {
          Utils?.toast?.(`Print could not complete: ${res.reason}`, 'error');
        }
      } catch (err) {
        Utils?.toast?.(`Print failed: ${err?.message || 'Unknown error'}`, 'error');
      }
      return;
    }
    if (typeof window.print === 'function') {
      window.print();
    }
  }

  async function toggleFullscreen() {
    const entering = !focusMode;
    setFocusMode(entering);

    if (window.noveraDesktop?.toggleNativeFullscreen) {
      const isNative = await window.noveraDesktop.isNativeFullscreen();
      if (isNative !== entering) await window.noveraDesktop.toggleNativeFullscreen();
      return;
    }

    if (entering && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(err => {
        setFocusMode(false);
        console.warn('Fullscreen request failed:', err);
      });
    } else if (!entering && document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  }

  function setFocusMode(enabled) {
    focusMode = Boolean(enabled);
    document.body.classList.toggle('focus-mode', focusMode);
    const button = document.getElementById('fullscreen-btn');
    if (button) {
      button.classList.toggle('active', focusMode);
      button.setAttribute('aria-label', focusMode ? 'Exit focused fullscreen' : 'Enter focused fullscreen');
      button.title = focusMode ? 'Exit Fullscreen (F)' : 'Toggle Fullscreen (F)';
      button.innerHTML = focusMode
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
      button.blur();
    }
    const readerToolbar = document.getElementById('reader-toolbar');
    if (readerToolbar && document.activeElement && readerToolbar.contains(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function bindFullscreenState() {
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && !nativeFullscreen) setFocusMode(false);
    });

    window.noveraDesktop?.onNativeFullscreenChanged((isFullscreen) => {
      nativeFullscreen = isFullscreen;
      setFocusMode(isFullscreen);
    });

    const readerToolbar = document.getElementById('reader-toolbar');
    readerToolbar?.addEventListener('mouseleave', () => {
      if (document.body.classList.contains('focus-mode')) {
        if (document.activeElement && readerToolbar.contains(document.activeElement)) {
          document.activeElement.blur();
        }
      }
    });

    document.getElementById('focus-fullscreen-btn')?.addEventListener('click', () => {
      toggleFullscreen();
    });

    document.querySelector('.toolbar-actions')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.icon-btn');
      if (btn) btn.blur();
    });
  }

  function updateMaximizeButtons(isMaximized) {
    const maxButtons = document.querySelectorAll('[data-window-action="maximize"]');
    maxButtons.forEach(btn => {
      btn.title = isMaximized ? 'Restore Down' : 'Maximize';
      btn.setAttribute('aria-label', isMaximized ? 'Restore window' : 'Maximize window');
      btn.innerHTML = isMaximized
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V6a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-4"/><rect x="4" y="8" width="11" height="11" rx="1"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="1"/></svg>';
    });
  }

  function bindWindowControls() {
    if (window.noveraDesktop?.onWindowMaximizedChanged) {
      window.noveraDesktop.onWindowMaximizedChanged((isMax) => {
        updateMaximizeButtons(isMax);
      });
      window.noveraDesktop.isWindowMaximized?.().then((isMax) => {
        updateMaximizeButtons(isMax);
      }).catch(() => {});
    }

    document.addEventListener('click', (event) => {
      const control = event.target.closest('[data-window-action]');
      if (!control) return;

      const action = control.dataset.windowAction;
      if (action === 'close-reader') {
        openLibrary();
        return;
      }
      if (!window.noveraDesktop) return;
      if (action === 'minimize') window.noveraDesktop.minimizeWindow();
      if (action === 'maximize') window.noveraDesktop.maximizeWindow();
      if (action === 'close') window.noveraDesktop.closeWindow();
    });
  }

  function bindDrawersAndModals() {
    const overlay = document.getElementById('panel-overlay');

    // Navigation drawer (TOC / outline / page list depending on format)
    const tocButtons = [
      document.getElementById('toc-toggle-btn'),
      document.getElementById('focus-toc-btn')
    ].filter(Boolean);
    const closeTocBtn = document.getElementById('close-toc-btn');
    const tocPanel = document.getElementById('toc-panel');

    tocButtons.forEach(button => {
      button.addEventListener('click', () => {
        Reader.renderNavigation();
        toggleDrawer(tocPanel);
      });
    });
    if (closeTocBtn) {
      closeTocBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeDrawer(tocPanel);
      });
    }

    // Settings drawer
    const settingsButtons = [
      document.getElementById('settings-btn'),
      document.getElementById('library-settings-btn'),
      document.getElementById('focus-settings-btn')
    ].filter(Boolean);
    const closeSettingsBtn = document.getElementById('close-settings-btn');
    const settingsPanel = document.getElementById('settings-panel');

    settingsButtons.forEach(button => {
      button.addEventListener('click', () => {
        toggleDrawer(settingsPanel);
        // The panel shows the settings for wherever the user already is, so
        // the content is rebuilt at the moment it opens rather than when the
        // view last changed.
        SettingsUI.refresh();
      });
    });
    if (closeSettingsBtn) {
      closeSettingsBtn.addEventListener('click', () => {
        // Leaving settings always returns the panel to the normal sidebar
        // state, whatever was open when it was closed.
        SettingsUI.collapse();
        closeDrawer(settingsPanel);
      });
    }

    // Toolbar Info popover
    const infoBtn = document.getElementById('library-info-btn');
    const infoPopover = document.getElementById('library-info-popover');
    const infoOpenAboutBtn = document.getElementById('info-open-about-btn');
    const closeInfoPopover = () => {
      if (!infoPopover || infoPopover.classList.contains('hidden')) return;
      infoPopover.classList.add('hidden');
      infoBtn?.setAttribute('aria-expanded', 'false');
    };
    if (infoBtn && infoPopover) {
      infoBtn.addEventListener('click', e => {
        e.stopPropagation();
        const willOpen = infoPopover.classList.contains('hidden');
        infoPopover.classList.toggle('hidden', !willOpen);
        infoBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
      document.addEventListener('click', e => {
        if (!infoPopover.contains(e.target) && !infoBtn.contains(e.target)) closeInfoPopover();
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeInfoPopover();
      });
    }
    infoOpenAboutBtn?.addEventListener('click', () => {
      closeInfoPopover();
      if (!settingsPanel?.classList.contains('open')) {
        toggleDrawer(settingsPanel);
      }
      SettingsUI.refresh();
      SettingsUI.openSection?.('about');
    });

    // Annotations drawer
    const annBtn = document.getElementById('annotations-toggle-btn');
    const closeAnnBtn = document.getElementById('close-annotations-btn');
    const annPanel = document.getElementById('annotations-panel');

    if (annBtn) {
      annBtn.addEventListener('click', () => {
        Reader.refreshAnnotationsPanel();
        toggleDrawer(annPanel);
      });
    }
    if (closeAnnBtn) {
      closeAnnBtn.addEventListener('click', () => closeDrawer(annPanel));
    }

    // Annotations tab switcher
    document.querySelectorAll('.ann-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.ann-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        Reader.refreshAnnotationsPanel();
      });
    });

    // Clicking overlay closes all sliding panels
    if (overlay) {
      overlay.addEventListener('click', closeAllPanels);
    }

    // Shortcuts modal
    const shortcutsModal = document.getElementById('shortcuts-modal');
    const closeShortcutsBtn = document.getElementById('close-shortcuts-btn');
    if (closeShortcutsBtn) {
      closeShortcutsBtn.addEventListener('click', () => {
        shortcutsModal?.classList.add('hidden');
      });
    }
    if (shortcutsModal) {
      shortcutsModal.addEventListener('click', (e) => {
        if (e.target === shortcutsModal) shortcutsModal.classList.add('hidden');
      });
    }

    // Note Modal
    const noteModal = document.getElementById('note-modal');
    const closeNoteBtn = document.getElementById('close-note-btn');
    const cancelNoteBtn = document.getElementById('note-cancel-btn');
    const saveNoteBtn = document.getElementById('note-save-btn');

    [closeNoteBtn, cancelNoteBtn].forEach(btn => {
      if (btn) btn.addEventListener('click', () => noteModal?.classList.add('hidden'));
    });

    if (noteModal) {
      noteModal.addEventListener('click', (e) => {
        if (e.target === noteModal) noteModal.classList.add('hidden');
      });
    }

    if (saveNoteBtn) {
      saveNoteBtn.addEventListener('click', async () => {
        const textarea = document.getElementById('note-textarea');
        const note = textarea ? textarea.value.trim() : '';
        await EpubLoader.addHighlight('yellow', note);
        noteModal?.classList.add('hidden');
        if (textarea) textarea.value = '';
      });
    }
  }

  function resolvePanel(panel) {
    if (!panel) return null;
    if (typeof panel === 'string') return document.getElementById(panel);
    return panel;
  }

  function toggleDrawer(panel) {
    panel = resolvePanel(panel);
    if (!panel) return;
    const isOpen = panel.classList.contains('open');
    closeAllPanels();
    if (!isOpen) {
      if (typeof AutoScroll !== 'undefined') AutoScroll.pause?.('Paused while panel is open');
      panel.classList.add('open');
      panel.setAttribute('aria-hidden', 'false');
      document.getElementById('panel-overlay')?.classList.add('visible');
    }
  }

  function closeDrawer(panel) {
    panel = resolvePanel(panel);
    if (!panel) return;
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    document.getElementById('panel-overlay')?.classList.remove('visible');
  }

  function closeAllPanels() {
    document.querySelectorAll('.panel').forEach(p => {
      p.classList.remove('open');
      p.setAttribute('aria-hidden', 'true');
    });
    // Closing the settings panel always returns it to the normal sidebar
    // state, whether it was closed with Escape, the overlay, or by switching
    // views.
    SettingsUI.collapse();
    document.getElementById('panel-overlay')?.classList.remove('visible');
    document.getElementById('search-overlay')?.classList.remove('visible');
    document.getElementById('shortcuts-modal')?.classList.add('hidden');
    document.getElementById('book-details-modal')?.classList.add('hidden');
    document.getElementById('note-modal')?.classList.add('hidden');
    document.getElementById('collection-modal')?.classList.add('hidden');
  }

  function bindSelectionToolbar() {
    let currentDictionaryEntry = null;
    // Highlight color clicks
    document.querySelectorAll('.sel-color').forEach(btn => {
      btn.addEventListener('click', () => {
        const color = btn.dataset.color || 'yellow';
        EpubLoader.addHighlight(color);
      });
    });

    // Add note button
    const noteBtn = document.getElementById('sel-add-note');
    if (noteBtn) {
      noteBtn.addEventListener('click', () => {
        const sel = EpubLoader.getActiveSelection();
        if (!sel) return;

        const quoteEl = document.getElementById('note-selected-text');
        const textarea = document.getElementById('note-textarea');
        const noteModal = document.getElementById('note-modal');

        if (quoteEl) quoteEl.textContent = `"${sel.text}"`;
        if (textarea) textarea.value = '';
        if (noteModal) noteModal.classList.remove('hidden');
        if (textarea) textarea.focus();
      });
    }

    // Copy text button
    const copyBtn = document.getElementById('sel-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const sel = EpubLoader.getActiveSelection();
        if (!sel || !sel.text) return;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(sel.text);
          } else {
            const desktop = window.liruneDesktop || window.noveraDesktop;
            const res = await desktop?.writeClipboardText?.(sel.text);
            if (!res?.success) throw new Error(res?.error || 'Clipboard unavailable');
          }
          Utils.toast('Copied to clipboard', 'info');
        } catch (_err) {
          try {
            const desktop = window.liruneDesktop || window.noveraDesktop;
            const res = await desktop?.writeClipboardText?.(sel.text);
            if (res?.success) {
              Utils.toast('Copied to clipboard', 'info');
              return;
            }
          } catch (_fallbackErr) { /* handled below */ }
          Utils.toast('Could not copy to clipboard', 'error');
        }
      });
    }

    const defineBtn = document.getElementById('sel-define');
    const dictionaryModal = document.getElementById('dictionary-modal');
    const closeDictionary = document.getElementById('dictionary-close');
    defineBtn?.addEventListener('click', async () => {
      const epubSelection = EpubLoader.getActiveSelection();
      const domText = (!epubSelection?.text && typeof window.getSelection === 'function') ? window.getSelection()?.toString() : '';
      const rawText = (epubSelection?.text || domText || '').trim();
      const word = rawText.split(/\s+/)[0]?.trim();
      if (!word) return;
      const entry = await window.noveraDesktop?.lookupWord?.(word).catch(() => null);
      const wordEl = document.getElementById('dictionary-word');
      const posEl = document.getElementById('dictionary-part-of-speech');
      const definitionEl = document.getElementById('dictionary-definition');
      const synonymsEl = document.getElementById('dictionary-synonyms');
      if (!entry) {
        Utils.toast('No offline definition found for that word', 'info');
        return;
      }
      currentDictionaryEntry = { ...entry, context: rawText, dateCreated: Date.now() };
      if (wordEl) wordEl.textContent = entry.word;
      if (posEl) posEl.textContent = entry.partOfSpeech;
      if (definitionEl) definitionEl.textContent = entry.definition;
      if (synonymsEl) synonymsEl.textContent = entry.synonyms?.length ? `Similar words: ${entry.synonyms.join(', ')}` : '';
      dictionaryModal?.classList.add('visible');
      dictionaryModal?.setAttribute('aria-hidden', 'false');
    });

    const vocabularyList = document.getElementById('dictionary-vocabulary-list');
    const saveWordButton = document.getElementById('dictionary-save-word');
    const reviewWordsButton = document.getElementById('dictionary-review');
    const backToDefinitionButton = document.getElementById('dictionary-back');
    const setVocabularyMode = (reviewing) => {
      for (const id of ['dictionary-part-of-speech', 'dictionary-definition', 'dictionary-synonyms']) {
        document.getElementById(id)?.classList.toggle('hidden', reviewing);
      }
      vocabularyList?.classList.toggle('hidden', !reviewing);
      saveWordButton?.classList.toggle('hidden', reviewing || !currentDictionaryEntry);
      reviewWordsButton?.classList.toggle('hidden', reviewing);
      backToDefinitionButton?.classList.toggle('hidden', !reviewing);
      const title = document.getElementById('dictionary-word');
      if (title) title.textContent = reviewing ? 'Saved vocabulary' : (currentDictionaryEntry?.word || 'Definition');
    };
    const renderVocabulary = async () => {
      if (!vocabularyList) return;
      const saved = await NoveraDB.getPref('savedVocabulary', []);
      vocabularyList.replaceChildren();
      if (!Array.isArray(saved) || !saved.length) {
        const empty = document.createElement('p');
        empty.textContent = 'No saved words yet. Select a word in a book and choose Define.';
        vocabularyList.appendChild(empty);
        return;
      }
      saved.forEach((item) => {
        if (!item || typeof item.word !== 'string' || typeof item.definition !== 'string') return;
        const card = document.createElement('article');
        card.className = 'dictionary-vocabulary-card';
        const reveal = document.createElement('button');
        reveal.type = 'button';
        reveal.textContent = item.word;
        const answer = document.createElement('p');
        answer.className = 'hidden';
        answer.textContent = item.definition;
        reveal.addEventListener('click', () => answer.classList.toggle('hidden'));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.addEventListener('click', async () => {
          const next = saved.filter((entry) => entry.word?.toLocaleLowerCase() !== item.word.toLocaleLowerCase());
          await NoveraDB.setPref('savedVocabulary', next);
          await renderVocabulary();
        });
        card.append(reveal, answer, remove);
        vocabularyList.appendChild(card);
      });
    };
    saveWordButton?.addEventListener('click', async () => {
      if (!currentDictionaryEntry) return;
      const saved = await NoveraDB.getPref('savedVocabulary', []);
      const entries = Array.isArray(saved) ? saved : [];
      const exists = entries.some((item) => item?.word?.toLocaleLowerCase() === currentDictionaryEntry.word.toLocaleLowerCase());
      if (!exists) await NoveraDB.setPref('savedVocabulary', [currentDictionaryEntry, ...entries].slice(0, 2000));
      Utils.toast(exists ? 'Word is already saved' : 'Word saved for offline review', 'success');
    });
    reviewWordsButton?.addEventListener('click', () => {
      setVocabularyMode(true);
      renderVocabulary().catch(() => {});
    });
    backToDefinitionButton?.addEventListener('click', () => setVocabularyMode(false));
    closeDictionary?.addEventListener('click', () => {
      dictionaryModal?.classList.remove('visible');
      dictionaryModal?.setAttribute('aria-hidden', 'true');
      setVocabularyMode(false);
    });
  }

  function bindSearchOverlay() {
    const searchBtn = document.getElementById('search-toggle-btn');
    const overlay = document.getElementById('search-overlay');
    const closeBtn = document.getElementById('search-close-btn');
    const input = document.getElementById('search-input');
    const prevBtn = document.getElementById('search-prev-btn');
    const nextBtn = document.getElementById('search-next-btn');

    const showSearch = () => {
      if (typeof AutoScroll !== 'undefined') AutoScroll.pause?.('Paused for search');
      overlay?.classList.add('visible');
      input?.focus();
      input?.select();
    };

    if (searchBtn) {
      searchBtn.addEventListener('click', () => {
        if (!overlay) return;
        if (overlay.classList.contains('visible')) overlay.classList.remove('visible');
        else showSearch();
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => overlay?.classList.remove('visible'));
    }

    if (input) {
      input.addEventListener('input', Utils.debounce((e) => {
        Reader.search(e.target.value);
      }, 300));

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (e.shiftKey) Reader.prevSearchResult();
          else Reader.nextSearchResult();
        }
      });
    }

    if (prevBtn) prevBtn.addEventListener('click', () => Reader.prevSearchResult());
    if (nextBtn) nextBtn.addEventListener('click', () => Reader.nextSearchResult());
  }

  // ---------------------------------------------------------------
  // Keyboard: one authoritative shortcut table for the whole app.
  // The handler below dispatches from this same table, so the
  // Shortcuts list in Settings can never drift from what the app
  // actually does.
  // ---------------------------------------------------------------
  const ZOOM_IN_CODES = new Set(['Equal', 'NumpadAdd']);
  const ZOOM_OUT_CODES = new Set(['Minus', 'NumpadSubtract']);

  const SHORTCUTS = [
    { keys: ['Ctrl', '+'], description: 'Zoom in', contexts: ['library', 'reader'] },
    { keys: ['Ctrl', '-'], description: 'Zoom out', contexts: ['library', 'reader'] },
    { keys: ['Ctrl', 'F'], description: 'Search inside the book', contexts: ['reader'] },
    { keys: ['/'], description: 'Search inside the book', contexts: ['reader'] },
    { keys: ['Ctrl', 'P'], description: 'Print current book or document', contexts: ['reader'] },
    { keys: ['Ctrl', 'K'], description: 'Search the library', contexts: ['library'] },
    { keys: ['S'], description: 'Open reading settings', contexts: ['reader'] },
    { keys: ['T'], description: 'Toggle table of contents', contexts: ['reader'] },
    { keys: ['N'], description: 'Toggle annotations', contexts: ['reader'] },
    { keys: ['B'], description: 'Toggle bookmark', contexts: ['reader'] },
    { keys: ['G'], description: 'Toggle Auto-Scroll', contexts: ['reader'] },
    { keys: ['[', ']'], description: 'Adjust Auto-Scroll speed', contexts: ['reader'] },
    { keys: ['F'], description: 'Toggle fullscreen', contexts: ['reader'] },
    { keys: ['→', 'J', 'Space'], description: 'Next page', contexts: ['reader'] },
    { keys: ['←', 'K', 'Shift Space'], description: 'Previous page', contexts: ['reader'] },
    { keys: ['↓', '↑'], description: 'Scroll or turn the page', contexts: ['reader'] },
    { keys: ['PgDn', 'PgUp'], description: 'Next or previous page', contexts: ['reader'] },
    { keys: ['?'], description: 'Show this shortcut list', contexts: ['reader'] },
    { keys: ['Esc'], description: 'Close panels, leave fullscreen, or return to the library', contexts: ['library', 'reader'] }
  ];

  /** The shortcuts the app actually handles, in either context. */
  function getShortcuts() {
    return SHORTCUTS.map(shortcut => ({ ...shortcut, keys: [...shortcut.keys], contexts: [...shortcut.contexts] }));
  }

  function isZoomIn(event) {
    if (ZOOM_IN_CODES.has(event.code)) return true;
    return event.key === '+' || (event.key === '=' && event.shiftKey);
  }

  function isZoomOut(event) {
    if (ZOOM_OUT_CODES.has(event.code)) return true;
    return event.key === '-';
  }

  function bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const isInput = target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA'
        || target.tagName === 'SELECT'
        || target.isContentEditable;

      if (e.key === 'Escape') {
        const hasOpenPanels = document.querySelector('.panel.open')
          || document.querySelector('.modal-backdrop:not(.hidden)')
          || document.getElementById('search-overlay')?.classList.contains('visible');
        if (hasOpenPanels) {
          closeAllPanels();
          return;
        }

        if (focusMode || nativeFullscreen || document.fullscreenElement) {
          e.preventDefault();
          setFocusMode(false);
          if (nativeFullscreen && window.noveraDesktop?.toggleNativeFullscreen) {
            window.noveraDesktop.toggleNativeFullscreen();
          } else if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen();
          }
          return;
        }

        if (activeView === 'reader') {
          openLibrary();
          return;
        }
      }

      const mod = e.ctrlKey || e.metaKey;

      // Zoom is handled before the input guard so Ctrl +/- behaves like a
      // desktop zoom shortcut even while a text field has focus. The target
      // depends on which view is active, so the two never mix.
      if (mod && (isZoomIn(e) || isZoomOut(e))) {
        e.preventDefault();
        if (isZoomIn(e)) {
          if (activeView === 'reader') Reader.adjustZoom(10);
          else adjustHomeZoom(10);
        } else if (activeView === 'reader') {
          Reader.adjustZoom(-10);
        } else {
          adjustHomeZoom(-10);
        }
        return;
      }

      // Reader search must take precedence over the plain F fullscreen shortcut.
      if (activeView === 'reader' && mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (typeof AutoScroll !== 'undefined') AutoScroll.pause?.('Paused for search');
        const overlay = document.getElementById('search-overlay');
        overlay?.classList.add('visible');
        const input = document.getElementById('search-input');
        input?.focus();
        input?.select();
        return;
      }

      // Reader print shortcut: Ctrl+P
      if (activeView === 'reader' && mod && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        void printCurrentReader();
        return;
      }

      // Library search shortcut: Ctrl+K
      if (mod && e.key.toLowerCase() === 'k' && activeView === 'library') {
        e.preventDefault();
        const searchInput = document.getElementById('lib-search-input');
        searchInput?.focus();
        searchInput?.select();
        return;
      }

      if (isInput) return;

      if (activeView === 'reader') handleReaderKeys(e);
    });
  }

  function handleReaderKeys(e) {
    const flow = ReaderSettings.getSettings().flow;
    const inScrollMode = flow === 'scrolled';
    const pageDelta = Math.max(200, Math.round(window.innerHeight * 0.75));

    if (inScrollMode) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        Reader.scrollBy(0, 100);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        Reader.scrollBy(0, -100);
      } else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) {
        e.preventDefault();
        Reader.scrollBy(0, pageDelta);
      } else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) {
        e.preventDefault();
        Reader.scrollBy(0, -pageDelta);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        Reader.scrollBy(0, 150);
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        Reader.scrollBy(0, -150);
      } else if (e.key === 'Home') {
        e.preventDefault();
        const scroller = document.querySelector('#epub-container .epub-container') || document.querySelector('.doc-viewport') || document.getElementById('epub-container');
        if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.key === 'End') {
        e.preventDefault();
        const scroller = document.querySelector('#epub-container .epub-container') || document.querySelector('.doc-viewport') || document.getElementById('epub-container');
        if (scroller) scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
      }
    } else {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key.toLowerCase() === 'j' || (e.key === ' ' && !e.shiftKey)) {
        e.preventDefault();
        Reader.next();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key.toLowerCase() === 'k' || (e.key === ' ' && e.shiftKey)) {
        e.preventDefault();
        Reader.prev();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        Reader.prev();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        Reader.next();
      }
    }

    if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      Reader.renderNavigation();
      toggleDrawer(document.getElementById('toc-panel'));
    } else if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      SettingsUI.refresh();
      toggleDrawer(document.getElementById('settings-panel'));
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      Reader.refreshAnnotationsPanel();
      toggleDrawer(document.getElementById('annotations-panel'));
    } else if (e.key.toLowerCase() === 'b') {
      e.preventDefault();
      Reader.toggleBookmark();
    } else if (e.key === '/') {
      e.preventDefault();
      const overlay = document.getElementById('search-overlay');
      overlay?.classList.add('visible');
      document.getElementById('search-input')?.focus();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key === '?') {
      e.preventDefault();
      document.getElementById('shortcuts-modal')?.classList.remove('hidden');
    }
  }

  function showLibraryLoading(show) {
    const loader = document.getElementById('lib-loading');
    const content = document.getElementById('lib-content');
    const dropZone = document.getElementById('drop-zone');
    const libHeader = document.getElementById('lib-header');
    if (loader) loader.classList.toggle('hidden', !show);
    if (content) content.classList.toggle('is-loading', show);
    if (dropZone) dropZone.classList.toggle('loading-books', show);
    if (!show) {
      if (dropZone) dropZone.classList.remove('loading-books');
    }
    void libHeader;
  }

  function hideLibraryLoading() {
    showLibraryLoading(false);
  }

  // ---------------------------------------------------------------
  // Settings context: the application already knows which view is
  // active, so Settings asks the application rather than guessing from
  // the DOM. Both the quick settings panel and the expanded settings
  // view read this, which is what keeps them in step with the real
  // navigation state.
  // ---------------------------------------------------------------
  function getSettingsContext() {
    return activeView;
  }

  return {
    init,
    openLibrary,
    openReader,
    openDirectReader,
    closeDrawer,
    toggleDrawer,
    closeAllPanels,
    adjustHomeZoom,
    setHomeZoom,
    getHomeZoom,
    toggleFullscreen,
    getSettingsContext,
    getShortcuts,
    isReaderView: () => activeView === 'reader',
    getCurrentBook: async () => currentDirectBook || (currentBookId ? NoveraDB.getBook(currentBookId) : null)
  };
})();

// Bootstrap application on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
