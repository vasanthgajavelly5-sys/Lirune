/**
 * Lirune Reader — Unified Reader Controller
 *
 * Format-agnostic front end for every reader engine.
 *
 *   File -> BookFormat.detect() -> ReaderAdapter -> Reader -> Reader UI
 *
 * The controller owns the shared reader surface: progress reporting, the
 * navigation (TOC) panel, in-document search, zoom dispatch and the reader
 * status bar. Adapters own the format specifics. No format-specific parsing
 * lives in the UI, and there is exactly one implementation of each control.
 */

const Reader = (() => {
  const ADAPTERS = {
    jpg: () => ImageAdapter,
    png: () => ImageAdapter,
    webp: () => ImageAdapter,
    tiff: () => ImageAdapter,
    bmp: () => ImageAdapter,
    gif: () => ImageAdapter,
    avif: () => ImageAdapter,
    heic: () => ImageAdapter,
    heif: () => ImageAdapter,
    svg: () => ImageAdapter,
    csv: () => ({ Adapter: ExpansionAdapters.CsvAdapter }),
    tsv: () => ({ Adapter: ExpansionAdapters.TsvAdapter }),
    json: () => ({ Adapter: ExpansionAdapters.JsonAdapter }),
    xml: () => ({ Adapter: ExpansionAdapters.XmlAdapter }),
    yaml: () => ({ Adapter: ExpansionAdapters.YamlAdapter }),
    yml: () => ({ Adapter: ExpansionAdapters.YamlAdapter }),
    log: () => ({ Adapter: ExpansionAdapters.LogAdapter }),
    eml: () => ({ Adapter: ExpansionAdapters.EmlAdapter }),
    mht: () => ({ Adapter: ExpansionAdapters.MhtAdapter }),
    mhtml: () => ({ Adapter: ExpansionAdapters.MhtAdapter }),
    mbox: () => ({ Adapter: ExpansionAdapters.MboxAdapter }),
    vcf: () => ({ Adapter: ExpansionAdapters.VcfAdapter }),
    ics: () => ({ Adapter: ExpansionAdapters.IcsAdapter }),
    xlsx: () => SpreadsheetAdapter,
    xlsb: () => ({ Adapter: ExpansionAdapters.XlsbAdapter }),
    xlsm: () => SpreadsheetAdapter,
    xltx: () => SpreadsheetAdapter,
    xltm: () => SpreadsheetAdapter,
    ods: () => SpreadsheetAdapter,
    pptx: () => PresentationAdapter,
    pptm: () => PresentationAdapter,
    ppsx: () => PresentationAdapter,
    ppsm: () => PresentationAdapter,
    potx: () => PresentationAdapter,
    potm: () => PresentationAdapter,
    odp: () => PresentationAdapter,
    pages: () => IWorkAdapter,
    numbers: () => IWorkAdapter,
    key: () => IWorkAdapter,
    xps: () => XpsAdapter,
    oxps: () => XpsAdapter,
    epub: () => EpubReaderAdapter,
    kepub: () => EpubReaderAdapter,
    pdf: () => PdfAdapter,
    txt: () => TextAdapter,
    html: () => HtmlAdapter,
    fb2: () => Fb2Adapter,
    cbz: () => CbzAdapter,
    cbr: () => (typeof CbrAdapter !== 'undefined' ? CbrAdapter : ArchiveComicAdapter),
    cbt: () => ArchiveComicAdapter,
    cb7: () => ArchiveComicAdapter,
    zip: () => ArchiveComicAdapter,
    rar: () => ArchiveComicAdapter,
    docx: () => DocxAdapter,
    odt: () => OdtAdapter,
    rtf: () => RtfAdapter,
    md: () => MarkdownAdapter,
    fbz: () => Fb2Adapter,
    mobi: () => MobiAdapter,
    azw: () => MobiAdapter,
    azw3: () => MobiAdapter,
    doc: () => DocAdapter,
    xls: () => LegacySpreadsheetAdapter,
    ppt: () => LegacyOfficeAdapter,
    pps: () => LegacyOfficeAdapter,
    wps: () => LegacyOfficeAdapter,
    msg: () => MsgAdapter,
    chm: () => ChmAdapter,
    djvu: () => DjvuAdapter
  };

  let adapter = null;
  let currentRecord = null;
  let currentFormat = null;
  let zoomControl = null;
  let searchResults = [];
  let searchIndex = -1;
  let searchGeneration = 0;
  let progressTimer = null;
  let readingStatsTimer = null;
  let currentSessionToken = 0;
  const NON_PRINTABLE_FORMATS = new Set([
    'epub', 'kepub', 'fb2', 'fbz', 'mobi', 'azw', 'azw3',
    'cbz', 'cbr', 'cbt', 'cb7', 'zip', 'rar',
    'jpg', 'jpeg', 'png', 'webp', 'tiff', 'tif', 'bmp', 'gif', 'avif', 'heic', 'heif', 'svg'
  ]);

  function isPrintableFormat(formatOrId) {
    const id = String(typeof formatOrId === 'string' ? formatOrId : (formatOrId?.id || '')).toLowerCase().trim();
    return Boolean(id) && !NON_PRINTABLE_FORMATS.has(id);
  }

  function isCurrentFormatPrintable() {
    return isPrintableFormat(currentFormat);
  }
  let userInteracted = false;
  let initialLocation = '';
  let lastStatsLocation = '';
  let lastStatsPercent = 0;
  let lastStatsTick = 0;
  let initialProgressPercent = 0;
  let interactionListenerHost = null;
  let interactionHandler = null;
  let adapterAnnotations = [];
  let sessionFlowDefaultActive = false;

  // ---------------------------------------------------------------- hosts
  function epubHost() { return document.getElementById('epub-container'); }
  function documentHost() { return document.getElementById('format-container'); }

  function showOnly(host) {
    [epubHost(), documentHost()].forEach(node => {
      if (!node) return;
      node.classList.toggle('hidden', node !== host);
    });
  }

  // ---------------------------------------------------------------- init
  function init() {
    zoomControl = ZoomControl.create('reader-zoom-control', {
      min: 50,
      max: 200,
      step: 10,
      label: 'Reader zoom',
      onChange: (value, meta) => {
        if (meta?.changed) applyZoomToAdapter(value);
        const display = document.getElementById('zoom-display');
        if (display) display.textContent = `${value}%`;
      }
    });
  }

  // ---------------------------------------------------------------- open
  async function open(bookRecord) {
    await close();

    const sessionToken = ++currentSessionToken;
    currentRecord = bookRecord || null;
    if (!currentRecord) return false;
    userInteracted = false;
    initialLocation = bookRecord.currentCfi || '';
    initialProgressPercent = Number(bookRecord.progressPercent) || 0;
    lastStatsLocation = initialLocation;
    lastStatsPercent = initialProgressPercent;
    lastStatsTick = Date.now();

    const bytes = await readRecordBytes(bookRecord);
    if (sessionToken !== currentSessionToken) return false;
    if (bytes) bookRecord.fileData = bytes;

    const format = await BookFormat.detect(bookRecord.originalName || bookRecord.title || '', bytes);
    if (sessionToken !== currentSessionToken) return false;

    if (!format.supported) {
      showLoading(false);
      Utils.toast(`${format.label} files are not supported: ${format.reason || 'unsupported format'}`, 'error');
      return false;
    }
    if (!ADAPTERS[format.id]) {
      showLoading(false);
      Utils.toast(`${format.label} files are not supported in this build.`, 'error');
      return false;
    }

    currentFormat = format;
    showLoading(true, 'Opening book...');

    const host = ['epub', 'kepub'].includes(format.id) ? epubHost() : documentHost();
    if (!host) {
      showLoading(false);
      return false;
    }

    try {
      showOnly(host);

      const settings = ReaderSettings.getSettings();
      const isScrollByDefault = ['pdf', 'docx', 'doc', 'txt', 'md', 'html', 'htm'].includes(format.id);
      sessionFlowDefaultActive = isScrollByDefault && !bookRecord.flowOverride;
      if (sessionFlowDefaultActive) {
        settings.flow = 'scrolled';
      }
      const AdapterClass = ADAPTERS[format.id]().Adapter;
      const instance = new AdapterClass(host, bookRecord);

      const hooks = {
        onLocationChange: (isUser) => {
          if (isUser) userInteracted = true;
          if (sessionToken === currentSessionToken) scheduleProgress();
        },
        onSectionChange: () => { if (sessionToken === currentSessionToken) refreshNavigationPanel(); },
        onPageChange: () => {
          if (sessionToken === currentSessionToken) scheduleProgress();
        }
      };
      if (typeof instance.open === 'function') await instance.open(hooks);
      if (sessionToken !== currentSessionToken) {
        try { await instance.destroy?.(); } catch {}
        return false;
      }

      adapter = instance;
      applyAdapterSettings(settings);
      applyZoomToAdapter(zoomControl ? zoomControl.get() : 100);
      if (typeof AutoScroll !== 'undefined') AutoScroll.onBookOpened?.();

      attachInteractionTracker(host);

      adapterAnnotations = (currentFormat?.id === 'epub' || bookRecord.isDirectOpen)
        ? []
        : await NoveraDB.getAnnotations(bookRecord.id).catch(() => []);
      renderNavigation();
      updateProgressUI();
      updateFormatUI(format);
      showLoading(false);
      startProgressLoop();
      startReadingStatsLoop();
      return true;
    } catch (error) {
      console.error(`Could not open ${format.id}: ${error?.name || 'Error'}: ${error?.message || error}`);
      console.error(error);
      adapter = null;
      currentFormat = null;
      if (typeof AutoScroll !== 'undefined') AutoScroll.stop?.({ notify: false });
      showLoading(false);
      Utils.toast(`Could not open this ${format.label} file: ${error.message || 'unreadable'}`, 'error');
      return false;
    }
  }

  async function readRecordBytes(record) {
    try {
      if (record.fileData) return record.fileData;
      const desktopApi = window.liruneDesktop || window.noveraDesktop;
      if (record.tempPath && desktopApi?.readArchiveTempFile) {
        return await desktopApi.readArchiveTempFile(record.tempPath);
      }
      if (record.storageId && desktopApi?.readManagedBook) {
        return await desktopApi.readManagedBook(record.storageId, record.fingerprint, record.fileSize);
      }
    } catch (error) {
      console.warn('Could not read book bytes:', error);
    }
    return null;
  }

  function attachInteractionTracker(host) {
    detachInteractionTracker();
    if (!host) return;
    interactionListenerHost = host;
    interactionHandler = () => { userInteracted = true; };
    host.addEventListener('wheel', interactionHandler, { passive: true });
    host.addEventListener('pointerdown', interactionHandler, { passive: true });
    host.addEventListener('keydown', interactionHandler, { passive: true });
  }

  function detachInteractionTracker() {
    if (interactionListenerHost && interactionHandler) {
      interactionListenerHost.removeEventListener('wheel', interactionHandler);
      interactionListenerHost.removeEventListener('pointerdown', interactionHandler);
      interactionListenerHost.removeEventListener('keydown', interactionHandler);
    }
    interactionListenerHost = null;
    interactionHandler = null;
  }

  async function flushActiveReadingElapsed() {
    if (!currentRecord?.id || currentRecord?.isDirectOpen) {
      lastStatsTick = Date.now();
      return;
    }
    const nowMs = Date.now();
    const rawDelta = lastStatsTick ? nowMs - lastStatsTick : 0;
    lastStatsTick = nowMs;
    if (document.visibilityState !== 'visible') return;
    const elapsed = Math.max(0, Math.min(10_000, rawDelta));
    if (elapsed < 1000) return;
    const now = new Date(nowMs);
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const totals = await NoveraDB.getPref('readingDailyTotals', {});
    const updated = totals && typeof totals === 'object' && !Array.isArray(totals) ? { ...totals } : {};
    updated[key] = Math.max(0, Number(updated[key]) || 0) + elapsed;
    const oldKeys = Object.keys(updated).sort();
    for (const oldKey of oldKeys.slice(0, Math.max(0, oldKeys.length - 400))) delete updated[oldKey];
    if (await NoveraDB.setPref('readingDailyTotals', updated)) {
      document.dispatchEvent(new CustomEvent('lirune:reading-stats-updated'));
    }
  }

  async function close() {
    currentSessionToken++;
    showLoading(false);
    if (typeof AutoScroll !== 'undefined') AutoScroll.stop?.({ notify: false });
    detachInteractionTracker();
    stopProgressLoop();
    await flushActiveReadingElapsed().catch(() => {});
    stopReadingStatsLoop();
    const closingTempPath = currentRecord?.tempPath || null;
    if (adapter && currentRecord?.id && !currentRecord?.isDirectOpen) {
      try { await persistProgress(); } catch (error) { console.warn('Progress save on close failed:', error); }
    }
    searchGeneration++;
    searchResults = [];
    searchIndex = -1;
    if (adapter) {
      try { await adapter.destroy?.(); } catch (error) { console.warn('Adapter cleanup warning:', error); }
    }
    const desktopApi = window.liruneDesktop || window.noveraDesktop;
    if (closingTempPath && desktopApi?.cleanupArchiveTemp) {
      try { await desktopApi.cleanupArchiveTemp(closingTempPath); } catch (_) {}
    }
    adapter = null;
    currentFormat = null;
    currentRecord = null;
    adapterAnnotations = [];
    sessionFlowDefaultActive = false;
    userInteracted = false;
    initialLocation = '';
    lastStatsLocation = '';
    lastStatsPercent = 0;
    lastStatsTick = 0;
    initialProgressPercent = 0;
    const printBtn = document.getElementById('print-reader-btn');
    if (printBtn) {
      printBtn.classList.add('hidden');
      printBtn.disabled = true;
    }
    clearSearchUi();
  }

  function stopReadingStatsLoop() {
    if (readingStatsTimer) clearInterval(readingStatsTimer);
    readingStatsTimer = null;
  }

  function startReadingStatsLoop() {
    stopReadingStatsLoop();
    lastStatsTick = Date.now();
    readingStatsTimer = setInterval(() => {
      void flushActiveReadingElapsed();
    }, 5_000);
  }

  // ---------------------------------------------------------------- guards
  function requireAdapter() {
    if (!adapter) {
      Utils.toast('No document is open.', 'info');
      return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- navigation
  async function next() { if (requireAdapter()) { userInteracted = true; await adapter.next?.(); } }
  async function prev() { if (requireAdapter()) { userInteracted = true; await adapter.prev?.(); } }
  async function goTo(target) { if (requireAdapter()) { userInteracted = true; await adapter.goTo?.(target); } }

  async function scrollBy(dx, dy) {
    if (!requireAdapter()) return;
    userInteracted = true;
    if (adapter.scroll) return adapter.scroll(dy);
    if (adapter.scrollBy) return adapter.scrollBy(dx, dy);
  }

  function scrollMode() {
    return (adapter?.flow || ReaderSettings.getSettings().flow) === 'scrolled';
  }

  // ---------------------------------------------------------------- settings / zoom
  function applyAdapterSettings(settings) {
    if (!adapter) return;
    adapter.applySettings?.(settings);
  }

  function applyZoomToAdapter(value) {
    adapter?.setZoom?.(value);
  }

  function applySettings(settings) {
    if (!adapter) return;
    let effective = settings;
    if (settings && settings._explicitFlow) {
      sessionFlowDefaultActive = false;
      if (currentRecord && settings.flow) currentRecord.flowOverride = settings.flow;
    } else if (sessionFlowDefaultActive && settings && adapter.flow) {
      effective = { ...settings, flow: adapter.flow };
    }
    adapter.applySettings?.(effective);
    if (typeof AutoScroll !== 'undefined') AutoScroll.syncAvailability?.();
  }

  function getZoom() { return zoomControl ? zoomControl.get() : 100; }
  function adjustZoom(delta) { zoomControl?.adjust(delta); }
  function setZoom(value) { zoomControl?.set(value); }
  function showZoomControl() { zoomControl?.show(); }
  function clampZoomControl() { zoomControl?.clampToViewport(); }

  // ---------------------------------------------------------------- progress
  function getProgress() {
    return adapter?.getProgress?.() || { percent: 0, chapter: '', page: null, pageCount: null, locationLabel: '' };
  }

  function getLocation() {
    return adapter?.getLocation?.() || '';
  }

  function getFormatInfo() {
    return currentFormat;
  }

  function getAdapter() {
    return adapter;
  }

  function startProgressLoop() {
    stopProgressLoop();
    progressTimer = setInterval(() => {
      if (document.getElementById('reader-view')?.classList.contains('hidden')) return stopProgressLoop();
      persistProgress();
    }, 3000);
  }

  function stopProgressLoop() {
    clearInterval(progressTimer);
    progressTimer = null;
  }

  function scheduleProgress() {
    updateProgressUI();
    persistProgress();
  }

  function updateProgressUI() {
    const progress = getProgress();
    const percent = Number.isFinite(progress.percent) ? progress.percent : 0;
    const chapter = progress.chapter || '';
    const locationLabel = progress.locationLabel || '';
    const settings = typeof ReaderSettings !== 'undefined' ? ReaderSettings.getSettings() : {};

    const showChapter = settings.progressShowChapter !== false;
    const showPage = settings.progressShowPage !== false;
    const showPercent = settings.progressShowPercent !== false;

    const chapterEl = document.getElementById('progress-chapter');
    const pageInfoEl = document.getElementById('page-info');
    const sepEl = document.querySelector('.toolbar-progress-info .toolbar-sep');
    const fillEl = document.getElementById('reading-stripe-fill');
    const stripe = document.getElementById('reading-stripe');
    const statusChapter = document.getElementById('status-chapter-name');
    const statusPct = document.getElementById('status-progress-pct');
    const statusPage = document.getElementById('status-page');

    if (chapterEl) {
      chapterEl.textContent = chapter || 'Reading';
      chapterEl.style.display = showChapter ? '' : 'none';
    }
    if (sepEl) {
      sepEl.style.display = (showChapter && (showPage || showPercent)) ? '' : 'none';
    }
    if (pageInfoEl) {
      let label = '';
      if (showPage && showPercent) {
        label = locationLabel || `${Math.round(percent)}%`;
      } else if (showPage && locationLabel) {
        label = locationLabel.replace(/·\s*\d+%/g, '').trim();
      } else if (showPercent) {
        label = `${Math.round(percent)}%`;
      }
      pageInfoEl.textContent = label;
      pageInfoEl.style.display = (showPage || showPercent) ? '' : 'none';
    }

    if (fillEl) fillEl.style.width = `${percent}%`;
    if (stripe) stripe.setAttribute('aria-valuenow', String(percent));
    if (statusChapter) {
      statusChapter.textContent = chapter || 'Reading';
      statusChapter.style.display = showChapter ? '' : 'none';
    }
    if (statusPct) {
      statusPct.textContent = `${Math.round(percent)}% read`;
      statusPct.style.display = showPercent ? '' : 'none';
    }
    if (statusPage) {
      statusPage.textContent = locationLabel;
      statusPage.style.display = showPage ? '' : 'none';
    }
    const bookmarkButton = document.getElementById('bookmark-btn');
    if (bookmarkButton && currentFormat && currentFormat.id !== 'epub') {
      const locator = String(getLocation() || chapter || 'start');
      bookmarkButton.classList.toggle('bookmarked', adapterAnnotations.some(ann => ann.type === 'bookmark' && ann.cfiRange === locator));
    }
    const appPrefs = typeof AppPrefs !== 'undefined' ? AppPrefs.getAll() : {};
    if (appPrefs.windowTitleProgress && currentRecord?.title) {
      document.title = `${currentRecord.title} — ${Math.round(percent)}% — Lirune Reader`;
    } else {
      document.title = 'Lirune Reader — A calm home for your books';
    }
  }

  async function persistProgress() {
    if (!currentRecord?.id || currentRecord?.isDirectOpen || !adapter || AppPrefs.getAll().saveProgress === false) return;
    try {
      const progress = getProgress();
      const location = getLocation();
      const currentPercent = Number.isFinite(progress.percent) ? progress.percent : 0;
      const shouldUpdateLastRead = Boolean(userInteracted);

      await NoveraDB.updateProgress(currentRecord.id, {
        currentCfi: location || '',
        progressPercent: currentPercent,
        currentChapter: progress.chapter || 'Reading',
        updateLastRead: shouldUpdateLastRead
      });
      if (userInteracted && (location !== lastStatsLocation || currentPercent > lastStatsPercent)) {
        const pctDelta = Math.max(0, currentPercent - lastStatsPercent);
        const pagesDelta = pctDelta > 0
          ? Math.max(1, Math.min(50, Math.round((pctDelta / 100) * Math.max(20, (currentRecord.chapterCount || 1) * 12))))
          : 1;
        lastStatsLocation = location || '';
        if (currentPercent > lastStatsPercent) lastStatsPercent = currentPercent;
        const now = new Date();
        const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const existing = await NoveraDB.getPref('readingDailyProgress', {});
        const updated = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};
        const prevDay = updated[key] || { pages: 0, words: 0 };
        updated[key] = { pages: (Number(prevDay.pages) || 0) + pagesDelta, words: (Number(prevDay.words) || 0) + pagesDelta * 250 };
        await NoveraDB.setPref('readingDailyProgress', updated);
      }
    } catch (error) {
      console.warn('Progress save failed:', error);
    }
  }

  function updateFormatUI(format) {
    const title = document.getElementById('reader-title');
    const author = document.getElementById('reader-author');
    if (title) title.textContent = currentRecord?.title || 'Untitled';
    if (author) author.textContent = currentRecord?.author ? `by ${currentRecord.author}` : format.label;

    const capabilities = adapter?.capabilities || {};
    document.getElementById('settings-panel')?.toggleAttribute('data-unsupported', capabilities.typography === false);
    document.getElementById('annotations-toggle-btn')?.toggleAttribute('disabled', capabilities.annotations === false);
    document.getElementById('search-toggle-btn')?.toggleAttribute('disabled', capabilities.search === false);
    const tocDisabled = capabilities.toc === false;
    document.getElementById('toc-toggle-btn')?.toggleAttribute('disabled', tocDisabled);
    document.getElementById('focus-toc-btn')?.toggleAttribute('disabled', tocDisabled);

    const printBtn = document.getElementById('print-reader-btn');
    if (printBtn) {
      const canPrint = isPrintableFormat(format);
      printBtn.classList.toggle('hidden', !canPrint);
      printBtn.disabled = !canPrint;
    }

    const note = document.getElementById('format-note');
    if (note) {
      note.textContent = capabilities.typography === false
        ? `${format.label} is a fixed-layout format. Typography settings do not apply.`
        : '';
      note.classList.toggle('hidden', !note.textContent);
    }

    // Layout controls are format-specific: flowing text has flow/spread,
    // fixed-layout and image formats have fit mode instead.
    const flowing = capabilities.typography === true;
    const flowRow = document.getElementById('flow-control-row');
    const spreadRow = document.getElementById('spread-control-row');
    const spreadHeading = document.getElementById('spread-subheading');
    const fitRow = document.getElementById('fit-control-row');
    const fitHeading = document.getElementById('fit-subheading');
    flowRow?.classList.toggle('hidden', !flowing);
    spreadRow?.classList.toggle('hidden', !flowing || currentFormat.id !== 'epub');
    spreadHeading?.classList.toggle('hidden', !flowing || currentFormat.id !== 'epub');
    fitRow?.classList.toggle('hidden', flowing);
    fitHeading?.classList.toggle('hidden', flowing);

    document.querySelectorAll('[data-fit]').forEach(button => {
      button.classList.toggle('active', button.dataset.fit === (adapter?.getFit?.() || 'width'));
    });
    document.querySelectorAll('[data-font], [data-alignment], #spacing-slider, #margin-slider')
      .forEach(control => { control.disabled = capabilities.typography === false; });
  }

  // ---------------------------------------------------------------- navigation panel
  function getNavigation() {
    return adapter?.getNavigation?.() || [];
  }

  /**
   * Adapters own the notion of "where am I" in their own navigation list, so
   * the panel can highlight the right row for every format without the UI
   * knowing how a chapter, page or section is identified.
   */
  function getActiveNavId() {
    const reported = adapter?.getActiveNavId?.();
    return reported == null ? null : String(reported);
  }

  function renderNavigation() {
    const listEl = document.getElementById('toc-list');
    const filterInput = document.getElementById('toc-filter-input');
    const titleEl = document.getElementById('toc-panel-title');
    if (!listEl) return;

    const items = getNavigation();
    if (titleEl) {
      const layout = currentFormat?.layout;
      titleEl.textContent = layout === 'image' ? 'Pages' : (layout === 'fixed' ? 'Document outline' : 'Contents');
    }

    listEl.innerHTML = '';
    if (!items.length) {
      listEl.innerHTML = '<p class="toc-empty">This document has no navigation entries.</p>';
      filterInput?.setAttribute('disabled', 'true');
      return;
    }
    filterInput?.removeAttribute('disabled');

    const activeId = getActiveNavId();
    const fragment = document.createDocumentFragment();
    items.slice(0, 5000).forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `toc-entry depth-${Math.min(2, item.depth || 0)}`;
      button.dataset.navId = item.id;
      button.dataset.navTarget = item.target ?? '';
      const isActive = String(item.id) === String(activeId);
      button.classList.toggle('active', isActive);
      if (isActive) button.setAttribute('aria-current', 'true');
      button.innerHTML = `<span class="toc-progress-dot" aria-hidden="true"></span><span class="toc-text">${Utils.escapeHTML(item.label)}</span>`;
      button.addEventListener('click', async () => {
        if (item.target == null) return;
        await goTo(item.target);
        App.closeDrawer('toc-panel');
      });
      fragment.appendChild(button);
    });
    listEl.appendChild(fragment);

    if (filterInput) {
      filterInput.value = '';
      filterInput.oninput = event => {
        const query = event.target.value.toLowerCase().trim();
        let matchCount = 0;
        listEl.querySelectorAll('.toc-entry').forEach(entry => {
          const match = !query || (entry.textContent || '').toLowerCase().includes(query);
          entry.hidden = !match;
          entry.style.display = match ? '' : 'none';
          if (match) matchCount++;
        });
        let emptyNotice = listEl.querySelector('.toc-filter-empty');
        if (matchCount === 0 && query) {
          if (!emptyNotice) {
            emptyNotice = document.createElement('div');
            emptyNotice.className = 'toc-filter-empty';
            emptyNotice.textContent = 'No matching chapters found';
            listEl.appendChild(emptyNotice);
          }
          emptyNotice.style.display = 'block';
        } else if (emptyNotice) {
          emptyNotice.style.display = 'none';
        }
      };
    }
  }

  function refreshNavigationPanel() {
    const listEl = document.getElementById('toc-list');
    if (!listEl || !listEl.querySelector('.toc-entry')) return;
    const activeId = String(getActiveNavId() ?? '');
    let best = null;
    listEl.querySelectorAll('.toc-entry').forEach(entry => {
      const isActive = activeId && String(entry.dataset.navId) === activeId;
      entry.classList.toggle('active', isActive);
      if (isActive) {
        entry.setAttribute('aria-current', 'true');
        best = entry;
      } else {
        entry.removeAttribute('aria-current');
      }
    });
    if (best && document.getElementById('toc-panel')?.classList.contains('open')) {
      best.scrollIntoView({ block: 'nearest' });
    }
  }

  // ---------------------------------------------------------------- search
  async function search(query) {
    if (!adapter) return;
    if (typeof AutoScroll !== 'undefined') AutoScroll.pause?.('Paused for search');
    const capabilities = adapter.capabilities || {};
    const countEl = document.getElementById('search-count');
    const resultsEl = document.getElementById('search-results');
    const generation = ++searchGeneration;
    const text = (query || '').trim();

    if (capabilities.search === false) {
      if (countEl) countEl.textContent = 'Not available';
      if (resultsEl) resultsEl.innerHTML = '<div class="search-empty">This format has no searchable text layer.</div>';
      return [];
    }
    if (text.length < 2) {
      searchResults = [];
      searchIndex = -1;
      if (countEl) countEl.textContent = '0 results';
      if (resultsEl) resultsEl.innerHTML = '';
      return [];
    }

    if (countEl) countEl.textContent = 'Searching...';
    if (resultsEl) resultsEl.innerHTML = '<div class="search-empty">Searching document...</div>';

    const found = await adapter.search(text);
    if (generation !== searchGeneration) return [];

    searchResults = Array.isArray(found) ? found : [];
    searchIndex = searchResults.length ? 0 : -1;

    if (countEl) countEl.textContent = `${searchResults.length} result${searchResults.length === 1 ? '' : 's'}`;
    renderSearchResults(text);
    if (searchResults.length) await adapter.goToSearchResult(0);
    return searchResults;
  }

  function renderSearchResults(query) {
    const resultsEl = document.getElementById('search-results');
    if (!resultsEl) return;
    resultsEl.innerHTML = '';
    if (!searchResults.length) {
      resultsEl.innerHTML = '<div class="search-empty">No occurrences found.</div>';
      return;
    }
    const needle = query.toLowerCase();
    const fragment = document.createDocumentFragment();
    searchResults.slice(0, 200).forEach((hit, index) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'search-result';
      const excerpt = Utils.escapeHTML(hit.excerpt || '');
      row.innerHTML = `<div class="search-result-excerpt">${excerpt.replace(new RegExp(`(${escapeRegExp(Utils.escapeHTML(needle))})`, 'gi'), '<mark>$1</mark>')}</div>`;
      row.addEventListener('click', async () => {
        searchIndex = index;
        await adapter.goToSearchResult(index);
        highlightSearchResult(index);
      });
      fragment.appendChild(row);
    });
    resultsEl.appendChild(fragment);
    highlightSearchResult(0);
  }

  function highlightSearchResult(index) {
    const rows = document.querySelectorAll('.search-result');
    rows.forEach((row, i) => row.classList.toggle('active', i === index));
  }

  async function nextSearchResult() {
    if (!searchResults.length) return;
    searchIndex = (searchIndex + 1) % searchResults.length;
    await adapter.goToSearchResult(searchIndex);
    highlightSearchResult(searchIndex);
  }

  async function prevSearchResult() {
    if (!searchResults.length) return;
    searchIndex = (searchIndex - 1 + searchResults.length) % searchResults.length;
    await adapter.goToSearchResult(searchIndex);
    highlightSearchResult(searchIndex);
  }

  function clearSearchUi() {
    const countEl = document.getElementById('search-count');
    const resultsEl = document.getElementById('search-results');
    if (countEl) countEl.textContent = '0 results';
    if (resultsEl) resultsEl.innerHTML = '';
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ---------------------------------------------------------------- loading
  function showLoading(show, text) {
    const loader = document.getElementById('reader-loading');
    const label = document.getElementById('reader-loading-text');
    if (loader) loader.classList.toggle('hidden', !show);
    if (label) label.textContent = text || 'Opening book...';
  }

  // ---------------------------------------------------------------- fit modes
  function setFit(mode) {
    adapter?.setFit?.(mode);
  }

  function getFit() {
    return adapter?.getFit?.() || 'width';
  }

  /**
   * Re-mount the open document with the current settings, preserving the
   * reading position. Only formats that need to rebuild their layout use it.
   */
  async function reRender() {
    if (!adapter || !currentRecord) return false;
    if (currentFormat?.id === 'epub') {
      return EpubLoader.reRender();
    }
    const record = currentRecord;
    const position = getLocation();
    const progress = getProgress();
    const success = await open(record);
    if (success && position) {
      if (progress.page && (currentFormat?.layout === 'image' || currentFormat?.layout === 'fixed')) {
        await goTo(String(progress.page));
      } else if (currentFormat?.layout === 'reflowable') {
        const target = tocItemsTargetFor(progress.chapter);
        if (target) await goTo(target);
      }
    }
    return success;
  }

  function tocItemsTargetFor(chapterLabel) {
    if (!chapterLabel) return null;
    const entry = getNavigation().find(item => item.label === chapterLabel && item.target != null);
    return entry ? entry.target : null;
  }

  async function toggleBookmark() {
    if (!currentRecord || !adapter) return;
    if (currentFormat?.id === 'epub') return EpubLoader.toggleBookmark();
    const locator = String(getLocation() || getProgress().chapter || 'start');
    const existing = adapterAnnotations.find(item => item.type === 'bookmark' && item.cfiRange === locator);
    if (existing) {
      await NoveraDB.deleteAnnotation(existing.id);
      adapterAnnotations = adapterAnnotations.filter(item => item.id !== existing.id);
      Utils.toast('Bookmark removed');
    } else {
      const progress = getProgress();
      const bm = {
        id: Utils.generateId(),
        bookId: currentRecord.id,
        type: 'bookmark',
        cfiRange: locator,
        text: progress.label || `Bookmark at ${progress.chapter || locator}`,
        note: '',
        color: 'purple',
        chapter: progress.chapter || 'Bookmark',
        dateAdded: Date.now()
      };
      await NoveraDB.saveAnnotation(bm);
      adapterAnnotations.push(bm);
      Utils.toast('Page bookmarked', 'success');
    }
    updateProgressUI();
    refreshAnnotationsPanel();
  }

  function refreshAnnotationsPanel() {
    if (!currentRecord) return;
    if (currentFormat?.id === 'epub') return EpubLoader.refreshAnnotationsPanel();
    const listEl = document.getElementById('ann-list-content');
    if (!listEl) return;
    const activeTab = document.querySelector('.ann-tab.active')?.dataset.tab || 'highlights';
    const type = activeTab === 'bookmarks' ? 'bookmark' : (activeTab === 'notes' ? 'note' : 'highlight');
    const filtered = adapterAnnotations.filter(item => item.type === type);
    listEl.innerHTML = '';
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:var(--sp-8);"><p>No ${Utils.escapeHTML(activeTab)} yet.</p></div>`;
      return;
    }
    filtered.forEach(item => {
      const card = document.createElement('div');
      card.className = item.type === 'bookmark' ? 'bookmark-item' : 'ann-item';
      card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-start;"><div><div class="bookmark-label">${Utils.escapeHTML(item.chapter || item.text || 'Bookmark')}</div><div class="bookmark-date">${Utils.formatDate(item.dateAdded)}</div></div><button class="btn btn-ghost icon-btn btn-sm delete-ann-btn" title="Delete">✕</button></div>`;
      card.addEventListener('click', event => {
        if (event.target.closest('.delete-ann-btn')) return;
        if (item.cfiRange) void goTo(item.cfiRange);
        document.getElementById('annotations-panel')?.classList.remove('open');
        document.getElementById('panel-overlay')?.classList.remove('visible');
      });
      card.querySelector('.delete-ann-btn')?.addEventListener('click', async event => {
        event.stopPropagation();
        await NoveraDB.deleteAnnotation(item.id);
        adapterAnnotations = adapterAnnotations.filter(ann => ann.id !== item.id);
        updateProgressUI();
        refreshAnnotationsPanel();
      });
      listEl.appendChild(card);
    });
  }

  return {
    init,
    open,
    close,
    reRender,
    next,
    prev,
    goTo,
    scrollBy,
    scrollMode,
    applySettings,
    getZoom,
    setZoom,
    adjustZoom,
    showZoomControl,
    clampZoomControl,
    getProgress,
    getLocation,
    getNavigation,
    getActiveNavId,
    renderNavigation,
    refreshNavigationPanel,
    getFormatInfo,
    isPrintableFormat,
    isCurrentFormatPrintable,
    getAdapter,
    showLoading,
    search,
    nextSearchResult,
    prevSearchResult,
    updateProgressUI,
    toggleBookmark,
    refreshAnnotationsPanel,
    setFit,
    getFit
  };
})();
