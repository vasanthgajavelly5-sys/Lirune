/**
 * Lirune Reader — Library Management System
 * Handles drag-and-drop, EPUB ingestion, IndexedDB persistence,
 * library rendering, search, sort, and sample book generation.
 */

const Library = (() => {
  let allBooks = [];
  let allArchives = [];
  let currentSort = 'recent';
  let currentFilter = 'all';
  let currentCollection = 'all';
  let collections = [];
  let searchQuery = '';
  let isListView = false;
  let activeContextBook = null;
  let detailsCoverDraft = null;
  let deleteConfirmationResolver = null;
  let isLoading = true;

  // ── Library display settings ────────────────────────────────
  // These are real presentation preferences, persisted through the
  // existing NoveraDB preference store under a single key so the
  // library keeps one source of truth. Density and metadata are
  // applied as attributes on the grid, which changes how the library
  // looks without re-rendering 300+ cards.
  const DEFAULT_VIEW = {
    view: 'grid',
    sortBy: 'recent',
    sortOrder: 'desc',
    density: 'comfortable',
    showMetadata: true,
    groupBySeries: false
  };

  let viewPrefs = { ...DEFAULT_VIEW };

  async function loadViewPrefs() {
    const saved = await NoveraDB.getPref('libraryView', DEFAULT_VIEW);
    viewPrefs = normalizeViewPrefs(saved);
    return { ...viewPrefs };
  }

  function normalizeViewPrefs(prefs) {
    const source = prefs || {};
    return {
      view: source.view === 'list' ? 'list' : 'grid',
      sortBy: ['recent', 'added', 'title', 'author', 'type', 'series', 'progress'].includes(source.sortBy) ? source.sortBy : DEFAULT_VIEW.sortBy,
      sortOrder: source.sortOrder === 'asc' ? 'asc' : 'desc',
      density: source.density === 'compact' ? 'compact' : 'comfortable',
      showMetadata: source.showMetadata !== false,
      groupBySeries: Boolean(source.groupBySeries)
    };
  }

  function persistViewPrefs() {
    NoveraDB.setPref('libraryView', { ...viewPrefs });
  }

  function getViewState() {
    return { ...viewPrefs };
  }

  /**
   * Applies library display settings. Attributes are used for the
   * purely visual preferences so a density or metadata change never
   * rebuilds the card grid; view and sort go through the existing
   * render path, which is what keeps favourites, collections,
   * filters and chapter counts intact.
   */
  function setView(patch) {
    if (!patch || typeof patch !== 'object') return getViewState();
    const previous = { ...viewPrefs };
    const next = normalizeViewPrefs({ ...viewPrefs, ...patch });
    viewPrefs = next;

    if (next.view !== previous.view) isListView = next.view === 'list';
    if (next.sortBy !== previous.sortBy) currentSort = next.sortBy;
    applyViewAttributes();
    syncViewControls();
    persistViewPrefs();

    if (next.view !== previous.view || next.sortBy !== previous.sortBy || next.sortOrder !== previous.sortOrder || next.groupBySeries !== previous.groupBySeries) {
      renderLibraryUI();
    }
    return getViewState();
  }

  function applyViewAttributes() {
    const grid = document.getElementById('books-grid');
    if (!grid) return;
    grid.dataset.density = viewPrefs.density;
    grid.dataset.metadata = viewPrefs.showMetadata ? 'shown' : 'hidden';
    // The list class is applied here rather than only while rendering cards so
    // an empty or filtered-to-nothing shelf still shows the chosen layout.
    grid.classList.toggle('list-view', viewPrefs.view === 'list');
  }

  const tr = (key, fallback) => (
    typeof LiruneI18n !== 'undefined' && typeof LiruneI18n.t === 'function'
      ? LiruneI18n.t(key)
      : fallback
  );

  const getSortLabels = () => ({
    recent: tr('library.sortRecent', 'Recently Read'),
    added: tr('library.sortAdded', 'Recently Added'),
    title: tr('library.sortTitle', 'Title (A–Z)'),
    author: tr('library.sortAuthor', 'Author (A–Z)'),
    type: tr('library.sortType', 'Type (Format)'),
    series: tr('library.sortSeries', 'Series reading order'),
    progress: tr('library.sortProgress', 'Reading Progress'),
  });

  function localizeControls() {
    const filterSelect = document.getElementById('filter-select');
    if (filterSelect) {
      const filterMap = {
        all: tr('library.filterAll', 'All'),
        reading: tr('library.filterReading', 'Reading'),
        favorites: tr('library.filterFavorites', 'Favorites'),
        finished: tr('library.filterFinished', 'Finished'),
      };
      Array.from(filterSelect.options).forEach((opt) => {
        if (filterMap[opt.value]) opt.textContent = filterMap[opt.value];
      });
      filterSelect._customDropdownSync?.();
    }
    syncViewControls();
  }

  /** Keeps the existing toolbar controls in step with the stored settings. */
  function syncViewControls() {
    const sortDirGlyph = document.getElementById('sort-dir-glyph');
    if (sortDirGlyph) sortDirGlyph.textContent = viewPrefs.sortOrder === 'asc' ? '↑' : '↓';
    const sortMenuBtn = document.getElementById('sort-menu-btn');
    if (sortMenuBtn) {
      const sortLabel = getSortLabels()[viewPrefs.sortBy] || tr('library.sortRecent', 'Recently Read');
      sortMenuBtn.setAttribute(
        'aria-label',
        `Sort by ${sortLabel}, ${viewPrefs.sortOrder === 'asc' ? 'ascending' : 'descending'}`
      );
      sortMenuBtn.classList.toggle('active', Boolean(viewPrefs.groupBySeries));
    }
    const sortDirText = document.getElementById('sort-direction-text');
    if (sortDirText) {
      sortDirText.textContent = viewPrefs.sortOrder === 'asc'
        ? tr('library.sortAsc', '↑ Ascending')
        : tr('library.sortDesc', '↓ Descending');
    }
    const groupSeriesOpt = document.getElementById('sort-group-series-opt');
    if (groupSeriesOpt) {
      const checked = Boolean(viewPrefs.groupBySeries);
      groupSeriesOpt.classList.toggle('active', checked);
      groupSeriesOpt.setAttribute('aria-checked', checked ? 'true' : 'false');
    }
    document.querySelectorAll('#sort-popover [data-sort]').forEach((btn) => {
      const selected = btn.dataset.sort === viewPrefs.sortBy;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
    });
    const filterSelect = document.getElementById('filter-select');
    if (filterSelect && filterSelect.value !== currentFilter) filterSelect.value = currentFilter;
    filterSelect?._customDropdownSync?.();
    const collectionSelect = document.getElementById('collection-select');
    if (collectionSelect && collectionSelect.value !== currentCollection) collectionSelect.value = currentCollection;
    collectionSelect?._customDropdownSync?.();
    const searchInput = document.getElementById('lib-search-input');
    if (searchInput && searchInput.value !== searchQuery) searchInput.value = searchQuery;
    const viewToggle = document.getElementById('view-toggle-btn');
    if (viewToggle) viewToggle.classList.toggle('active', isListView);
  }

  async function resetView() {
    viewPrefs = { ...DEFAULT_VIEW };
    isListView = false;
    currentSort = DEFAULT_VIEW.sortBy;
    currentFilter = 'all';
    currentCollection = 'all';
    searchQuery = '';
    const searchInput = document.getElementById('lib-search-input');
    if (searchInput) searchInput.value = '';
    const filterSelect = document.getElementById('filter-select');
    if (filterSelect) {
      filterSelect.value = 'all';
      filterSelect._customDropdownSync?.();
    }
    const collectionSelect = document.getElementById('collection-select');
    if (collectionSelect) {
      collectionSelect.value = 'all';
      collectionSelect._customDropdownSync?.();
    }
    applyViewAttributes();
    syncViewControls();
    persistViewPrefs();
    renderLibraryUI();
    if (typeof Utils !== 'undefined' && typeof Utils.toast === 'function') {
      Utils.toast('Library view reset to defaults', 'success');
    }
    return getViewState();
  }

  let libraryInitialized = false;
  let libraryInitPromise = null;

  async function init() {
    let resolveInit;
    libraryInitPromise = new Promise(r => { resolveInit = r; });
    try {
      await loadViewPrefs();
      isListView = viewPrefs.view === 'list';
      currentSort = viewPrefs.sortBy;
      bindDropAndFileInput();
      bindSearchAndSort();
      bindModals();
      // The Storage & Data controls live in the settings panel and are owned by
      // SettingsUI, which needs to show progress, previews and confirmations that
      // a plain listener callback cannot.
      collections = await NoveraDB.getCollections();
      renderCollectionOptions();
      applyViewAttributes();
      localizeControls();
      window.addEventListener('lirune:localechange', () => {
        localizeControls();
        renderLibraryUI();
      });
    await loadAndRenderBooks();
      refreshGreeting();
      libraryInitialized = true;
    } finally {
      resolveInit();
    }
  }

  async function loadAndRenderBooks() {
    isLoading = true;
    try {
      const [books, archives, fetchedCollections] = await Promise.all([
        NoveraDB.getAllBooks(),
        NoveraDB.getAllArchives().catch(() => []),
        NoveraDB.getCollections().catch(() => collections)
      ]);
      allBooks = books;
      allArchives = archives;
      if (Array.isArray(fetchedCollections)) {
        collections = fetchedCollections;
        renderCollectionOptions();
      }
    } finally {
      isLoading = false;
    }
    renderLibraryUI();
    void scheduleCoverBackfill(allBooks);
  }

  let coverBackfillRunning = false;
  async function scheduleCoverBackfill(books) {
    if (coverBackfillRunning || typeof CoverPreview === 'undefined' || !Array.isArray(books) || !books.length) return;
    const candidates = books.filter(book => {
      if (!book || book.isArchiveEntry || book.availability === 'missing' || book.availability === 'unavailable') return false;
      if (book.metadata?.metadataOverrides?.cover === true) return false;
      const safe = Utils.sanitizeCoverUrl ? Utils.sanitizeCoverUrl(book.coverDataUrl) : book.coverDataUrl;
      const fmt = String(book.format || '').toLowerCase();
      const needsRefresh = ['docx', 'odt', 'png', 'webp', 'gif', 'svg'].includes(fmt) && book.coverPreviewVersion !== 2;
      return !safe || needsRefresh;
    });
    if (!candidates.length) return;

    coverBackfillRunning = true;
    const desktop = typeof window !== 'undefined' ? (window.noveraDesktop || window.liruneDesktop) : null;
    try {
      for (const book of candidates) {
        try {
          let bytes = book.fileData || null;
          if (!bytes && book.storageId && desktop?.readManagedBook) {
            bytes = await desktop.readManagedBook(book.storageId, book.fingerprint, book.fileSize);
          }
          if (!bytes && book.sourcePath && desktop?.readBookFile) {
            const loaded = await desktop.readBookFile(book.sourcePath);
            bytes = loaded?.data || null;
          }
          if (!bytes) continue;

          const ext = BookFormat.extensionOf(book.originalName || book.title || '') || book.format || 'epub';
          const fmt = String(book.format || ext).toLowerCase();
          const generated = await CoverPreview.generateForBook(bytes, book.originalName || book.title, fmt, book);
          const safeCover = generated?.coverDataUrl && (Utils.sanitizeCoverUrl ? Utils.sanitizeCoverUrl(generated.coverDataUrl) : generated.coverDataUrl);
          if (!safeCover) continue;

          const patch = { coverDataUrl: safeCover, coverPreviewVersion: 2 };
          if (!Number.isFinite(Number(book.chapterCount)) && Number.isFinite(Number(generated.chapterCount))) {
            patch.chapterCount = generated.chapterCount;
          }
          if (!Number.isFinite(Number(book.pageCount)) && Number.isFinite(Number(generated.pageCount))) {
            patch.pageCount = generated.pageCount;
          }

          await NoveraDB.updateBookMetadata(book.id, patch);
          Object.assign(book, patch);

          document.querySelectorAll(`.book-card[data-book-id="${CSS.escape(book.id)}"] .card-cover-wrap`).forEach(wrap => {
            const existingImg = wrap.querySelector('img.card-cover');
            if (existingImg) {
              existingImg.src = safeCover;
              return;
            }
            const fallback = wrap.querySelector('.card-cover-fallback');
            if (!fallback) return;
            const img = document.createElement('img');
            img.src = safeCover;
            img.alt = book.title || '';
            img.className = 'card-cover';
            img.loading = 'lazy';
            fallback.replaceWith(img);
          });
          document.querySelectorAll('#continue-cards .continue-card, #continue-card').forEach(cardEl => {
            const titleEl = cardEl.querySelector('.continue-title');
            if (titleEl && titleEl.textContent === (book.title || '')) {
              const existingImg = cardEl.querySelector('img.continue-cover');
              if (existingImg) {
                existingImg.src = safeCover;
                return;
              }
              const fb = cardEl.querySelector('.continue-cover-fallback');
              if (fb) {
                const img = document.createElement('img');
                img.src = safeCover;
                img.alt = book.title || '';
                img.className = 'continue-cover';
                fb.replaceWith(img);
              }
            }
          });
        } catch (err) {
          console.warn(`Cover backfill skipped for ${book.title || book.id}:`, err);
        }
        await new Promise(resolve => setTimeout(resolve, 30));
      }
    } finally {
      coverBackfillRunning = false;
    }
  }

  let greetingListenersBound = false;

  function readGreetingState() {
    let state = {};
    try {
      const saved = JSON.parse(localStorage.getItem(window.LiruneGreetings.STORAGE_KEY) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) state = saved;
      else if (saved !== null) console.warn('Persisted Library greeting state was not an object');
    } catch (error) {
      console.warn('Could not read persisted Library greeting state:', error);
    }

    try {
      const legacy = JSON.parse(localStorage.getItem('liruneLibrarySession') || '{}');
      if (!Number(state.lastVisitAt)) {
        state.lastVisitAt = Number(state.lastActive) || Number(state.lastActiveAt) || Number(legacy.lastActive) || 0;
      }
      if (!Number(state.lastActiveAt)) {
        state.lastActiveAt = Number(legacy.lastActive) || Number(state.lastActive) || 0;
      }
    } catch (error) {
      console.warn('Could not migrate legacy Library greeting activity:', error);
    }
    return state;
  }

  function saveGreetingState(state) {
    try {
      localStorage.setItem(window.LiruneGreetings.STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Could not persist Library greeting state:', error);
    }
  }

  function getGreetingBooks() {
    return allBooks.map(book => ({
      format: book.format,
      progress: Number(book.progressPercent ?? book.progress) || 0,
      lastReadAt: Number(book.lastReadDate ?? book.lastRead) || 0,
      availability: book.availability
    }));
  }

  function markGreetingInactive() {
    if (typeof window.LiruneGreetings !== 'object') return;
    const result = window.LiruneGreetings.markInactive(readGreetingState(), new Date());
    if (result.changed) saveGreetingState(result.state);
  }

  function refreshGreeting() {
    if (typeof window.LiruneGreetings !== 'object') return;
    const now = new Date();
    const greeting = window.LiruneGreetings.resolveSession(
      { books: getGreetingBooks() },
      now,
      readGreetingState()
    );
    const title = document.getElementById('library-greeting-title');
    if (title && title.textContent !== greeting.text) title.textContent = greeting.text;
    if (greeting.changed) saveGreetingState(greeting.state);

    if (!greetingListenersBound) {
      greetingListenersBound = true;
      window.addEventListener('blur', markGreetingInactive);
      window.addEventListener('focus', () => {
        refreshGreeting();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          refreshGreeting();
        } else {
          markGreetingInactive();
        }
      });
      setInterval(() => {
        if (document.visibilityState === 'visible') refreshGreeting();
      }, 60_000);
    }
  }

  function isBookFinished(book) {
    if (!book) return false;
    const progress = Number(book.progressPercent ?? book.progress) || 0;
    return Boolean(book.finishedAt) || progress >= 100;
  }

  async function toggleBookFinished(bookId, nextFinished) {
    const book = (await NoveraDB.getBook(bookId)) || allBooks.find(b => b.id === bookId);
    if (!book) return null;
    const prevSnapshot = {
      progressPercent: Number(book.progressPercent) || 0,
      finishedAt: book.finishedAt ?? null,
      lastReadDate: book.lastReadDate ?? null,
    };
    const finished = typeof nextFinished === 'boolean' ? nextFinished : !isBookFinished(book);
    const now = Date.now();
    const patch = finished
      ? { progressPercent: 100, finishedAt: now, lastReadDate: book.lastReadDate || now }
      : { progressPercent: 0, finishedAt: null };
    const updated = await NoveraDB.updateBookMetadata(book.id, patch);
    if (updated) {
      allBooks = allBooks.map(item => (item.id === book.id ? updated : item));
      await loadAndRenderBooks();
      if (activeContextBook?.id === book.id && !document.getElementById('book-details-modal')?.classList.contains('hidden')) {
        openBookDetails(updated);
      }
      document.dispatchEvent(new CustomEvent('lirune:reading-stats-updated'));
      Utils.toast(
        finished ? `Marked "${book.title || 'book'}" as finished` : `Marked "${book.title || 'book'}" as unread`,
        'success',
        5000,
        {
          label: 'Undo',
          onClick: () => {
            void (async () => {
              const reverted = await NoveraDB.updateBookMetadata(book.id, prevSnapshot);
              if (reverted) {
                allBooks = allBooks.map(item => (item.id === book.id ? reverted : item));
              }
              await loadAndRenderBooks();
              if (activeContextBook?.id === book.id && reverted && !document.getElementById('book-details-modal')?.classList.contains('hidden')) {
                openBookDetails(reverted);
              }
              document.dispatchEvent(new CustomEvent('lirune:reading-stats-updated'));
            })();
          },
        }
      );
    }
    return updated;
  }

  function renderLibraryUI() {
    if (isLoading) return;
    refreshGreeting();

    const dropZone = document.getElementById('drop-zone');
    const libHeader = document.getElementById('lib-header');
    const continueSection = document.getElementById('continue-section');
    const booksGrid = document.getElementById('books-grid');
    const emptyState = document.getElementById('empty-state');
    const bookCount = document.getElementById('book-count');

    // Filter books by collection, reading status, and search query
    let filtered = allBooks.filter(book => {
      const progress = Number(book.progressPercent) || 0;
      const finished = isBookFinished(book);
      if (currentCollection !== 'all' && !book.collectionIds?.includes(currentCollection)) return false;
      if (currentFilter === 'reading' && (finished || progress <= 0 || progress >= 100)) return false;
      if (currentFilter === 'finished' && !finished) return false;
      if (currentFilter === 'favorites' && !book.favorite) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (book.title && book.title.toLowerCase().includes(q)) ||
             (book.author && book.author.toLowerCase().includes(q)) ||
             String(book.publisher || book.metadata?.publisher || '').toLowerCase().includes(q) ||
             String(book.series || book.metadata?.series || '').toLowerCase().includes(q) ||
             (Array.isArray(book.metadata?.tags) && book.metadata.tags.join(' ').toLowerCase().includes(q));
    });

    // Sort books
    sortBooks(filtered, currentSort, viewPrefs.sortOrder);

    const libView = document.getElementById('library-view');
    const libContent = document.getElementById('lib-content');
    if (allBooks.length === 0 && allArchives.length === 0) {
      // Empty library: show hero drop zone without empty search clutter
      if (libView) libView.classList.add('is-empty-library');
      if (libContent) libContent.classList.add('is-empty-library');
      if (dropZone) dropZone.classList.remove('has-books');
      if (libHeader) libHeader.classList.remove('visible');
      if (continueSection) continueSection.classList.remove('visible');
      if (booksGrid) booksGrid.classList.remove('visible');
      if (emptyState) emptyState.classList.add('hidden');
      return;
    }

    // Has books: hide standalone drop zone, show library view
    if (libView) libView.classList.remove('is-empty-library');
    if (libContent) libContent.classList.remove('is-empty-library');
    if (dropZone) dropZone.classList.add('has-books');
    if (libHeader) libHeader.classList.add('visible');
    if (booksGrid) booksGrid.classList.add('visible');

    if (bookCount) {
      const bLabel = typeof LiruneI18n !== 'undefined' && typeof LiruneI18n.tPlural === 'function'
        ? LiruneI18n.tPlural('library.bookCount', allBooks.length)
        : `${allBooks.length} book${allBooks.length === 1 ? '' : 's'}`;
      const aLabel = allArchives.length > 0
        ? ` · ${typeof LiruneI18n !== 'undefined' && typeof LiruneI18n.tPlural === 'function' ? LiruneI18n.tPlural('library.archiveCount', allArchives.length) : `${allArchives.length} archive${allArchives.length === 1 ? '' : 's'}`}`
        : '';
      bookCount.textContent = `${bLabel}${aLabel}`;
    }

    // Render "Continue Reading" strip for most recently read book
    renderContinueReading();

    const filteredArchives = allArchives.filter(arch => {
      if (currentCollection !== 'all' || currentFilter !== 'all') return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (arch.title && arch.title.toLowerCase().includes(q)) ||
             (arch.originalName && arch.originalName.toLowerCase().includes(q));
    });

    // Check if search or filter returned zero results
    if (filtered.length === 0 && filteredArchives.length === 0 && (searchQuery || currentFilter !== 'all' || currentCollection !== 'all')) {
      if (booksGrid) booksGrid.innerHTML = '';
      if (emptyState) {
        const searching = Boolean(searchQuery);
        const title = emptyState.querySelector('h3');
        const description = emptyState.querySelector('p');
        const button = emptyState.querySelector('button');
        if (title) title.textContent = tr(searching ? 'library.noSearchMatches' : 'library.noFilterMatches', searching ? 'No books match your search' : 'No books match this filter');
        if (description) description.textContent = tr(searching ? 'library.noBooksSearchDesc' : 'library.noBooksFilterDesc', searching ? 'Try another title or author.' : 'Show all books to return to your library.');
        if (button) button.textContent = tr(searching ? 'library.clearSearch' : 'library.showAll', searching ? 'Clear search' : 'Show all books');
        emptyState.classList.remove('hidden');
      }
      return;
    }
    if (emptyState) emptyState.classList.add('hidden');

    // Render archive folders + book cards in grid / list
    renderBookCards(filtered, filteredArchives);
  }

  function createContinueCardHtml(book) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(book.progressPercent) || 0)));
    const safeCoverUrl = Utils.sanitizeCoverUrl ? Utils.sanitizeCoverUrl(book.coverDataUrl) : null;
    const coverHtml = safeCoverUrl
      ? `<img src="${Utils.escapeAttr(safeCoverUrl)}" alt="${Utils.escapeAttr(book.title)}" class="continue-cover">`
      : `<div class="continue-cover-fallback">
           <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
         </div>`;

    return `
      ${coverHtml}
      <div class="continue-info">
        <div class="continue-title">${Utils.escapeHTML(book.title)}</div>
        <div class="continue-author">${Utils.escapeHTML(book.author || 'Unknown')}</div>
        <div class="continue-progress-row">
          <div class="continue-progress-bar">
            <div class="continue-progress-fill" style="width:${pct}%"></div>
          </div>
          <span class="continue-pct">${pct}%</span>
        </div>
        <div class="continue-chapter">${Utils.escapeHTML(book.currentChapter || 'Reading')}</div>
      </div>
      <div class="continue-action">
        <button class="btn btn-accent btn-sm" aria-label="Resume reading">${Utils.escapeHTML(tr('library.resume', 'Resume'))}</button>
      </div>
    `;
  }

  function renderContinueReading() {
    const continueSection = document.getElementById('continue-section');
    if (!continueSection) return;

    const readBooks = allBooks.filter(b => {
      const lastRead = Number(b.lastReadDate) || 0;
      return b.availability !== 'missing'
        && b.availability !== 'unavailable'
        && !b.isArchiveEntry
        && !isBookFinished(b)
        && lastRead > 0;
    });
    if (readBooks.length === 0) {
      continueSection.classList.remove('visible');
      return;
    }

    readBooks.sort((a, b) => (Number(b.lastReadDate) || 0) - (Number(a.lastReadDate) || 0));

    // Deduplicate by book id and take up to 2 books
    const seenIds = new Set();
    const booksToDisplay = [];
    for (const b of readBooks) {
      if (!seenIds.has(b.id)) {
        seenIds.add(b.id);
        booksToDisplay.push(b);
        if (booksToDisplay.length === 2) break;
      }
    }

    const cardsWrapper = document.getElementById('continue-cards');
    if (cardsWrapper) {
      cardsWrapper.innerHTML = '';
      booksToDisplay.forEach((b, idx) => {
        const card = document.createElement('div');
        card.className = 'continue-card';
        if (idx === 0) card.id = 'continue-card';
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `Continue reading ${b.title || 'current book'}`);
        card.innerHTML = createContinueCardHtml(b);
        card.onclick = () => App.openReader(b.id);
        card.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            App.openReader(b.id);
          }
        };
        cardsWrapper.appendChild(card);
      });
    } else {
      const continueCard = document.getElementById('continue-card');
      if (continueCard) {
        continueCard.innerHTML = createContinueCardHtml(booksToDisplay[0]);
        continueCard.onclick = () => App.openReader(booksToDisplay[0].id);
      }
    }

    continueSection.classList.add('visible');
  }

  async function hydrateChapterCount(book, card) {
    if (!book || Number.isFinite(Number(book.chapterCount))) return;
    if (book.format && book.format !== 'epub') return;
    if (!window.ePub) return;
    try {
      let epubData = book.fileData;
      if (!epubData && book.storageId && window.noveraDesktop?.readManagedBook) {
        epubData = await window.noveraDesktop.readManagedBook(book.storageId, book.fingerprint, book.fileSize);
      }
      if (!epubData) return;

      const tempBook = ePub(epubData);
      let count = 0;
      try {
        const navigation = await tempBook.loaded.navigation;
        const flatten = (items) => {
          let total = 0;
          for (const item of (items || [])) {
            total += 1;
            if (item.subitems?.length) total += flatten(item.subitems);
          }
          return total;
        };
        count = flatten(navigation?.toc);
        if (!count) {
          await tempBook.ready;
          count = tempBook.spine?.spineItems?.length || 0;
        }
      } finally {
        tempBook.destroy();
      }

      if (!count) return;
      book.chapterCount = count;
      await NoveraDB.updateBookMetadata(book.id, { chapterCount: count });

      const chapterEl = card?.querySelector('.card-chapter-count');
      if (chapterEl) {
        chapterEl.textContent = `${count} chapter${count === 1 ? '' : 's'}`;
        chapterEl.classList.remove('is-loading');
      }
    } catch (error) {
      console.warn(`Could not determine chapter count for ${book.title || book.id}:`, error);
    }
  }

  function observeMissingChapterCounts(books, grid) {
    if (!isListView || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        observer.unobserve(card);
        const book = books.find(item => item.id === card.dataset.bookId);
        if (book && !Number.isFinite(Number(book.chapterCount))) {
          hydrateChapterCount(book, card);
        }
      });
    }, { root: null, rootMargin: '160px 0px' });

    grid.querySelectorAll('.book-card[data-book-id]').forEach(card => {
      const book = books.find(item => item.id === card.dataset.bookId);
      if (book && !Number.isFinite(Number(book.chapterCount))) observer.observe(card);
    });
  }

  let renderBatchTimer = null;
let renderBatchIndex = 0;
const RENDER_BATCH_SIZE = 50;

  function renderBatch(grid, books) {
    const start = renderBatchIndex;
    const end = Math.min(start + RENDER_BATCH_SIZE, books.length);
    const fragment = document.createDocumentFragment();

    for (let i = start; i < end; i++) {
      fragment.appendChild(createBookCard(books[i]));
    }
    grid.appendChild(fragment);
    renderBatchIndex = end;

    if (end < books.length) {
      renderBatchTimer = requestAnimationFrame(() => renderBatch(grid, books));
    } else if (isListView) {
      observeMissingChapterCounts(books, grid);
    }
  }

  function renderAllBooks(grid, books) {
    const fragment = document.createDocumentFragment();
    books.forEach(book => fragment.appendChild(createBookCard(book)));
    grid.appendChild(fragment);
    if (isListView) {
      observeMissingChapterCounts(books, grid);
    }
  }

  function createBookCard(book) {
    const card = document.createElement('div');
    card.className = 'book-card';
    card.dataset.bookId = book.id;
    card.dataset.format = book.format || 'epub';
    card.setAttribute('role', 'listitem');
    card.setAttribute('tabindex', '0');

    const pct = Math.max(0, Math.min(100, Math.round(Number(book.progressPercent ?? book.progress) || 0)));
    const unavailable = book.availability === 'unavailable';
    const formatLabel = BookFormat.describe(book.format || 'epub');
    const numericChapterCount = Number(book.chapterCount);
    const hasChapterCount = Number.isFinite(numericChapterCount);
    const chapterText = hasChapterCount
      ? `${Math.max(0, Math.round(numericChapterCount))} ${book.format === 'cbz' || book.format === 'pdf' ? (numericChapterCount === 1 ? 'page' : 'pages') : (numericChapterCount === 1 ? 'chapter' : 'chapters')}`
      : (book.format === 'epub' ? 'Chapters' : 'Pages');

    const safeCoverUrl = Utils.sanitizeCoverUrl ? Utils.sanitizeCoverUrl(book.coverDataUrl) : null;
    const coverHtml = safeCoverUrl
      ? `<img src="${Utils.escapeAttr(safeCoverUrl)}" alt="${Utils.escapeAttr(book.title)}" class="card-cover" loading="lazy">`
      : `<div class="card-cover-fallback">
           <svg class="card-fallback-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
           <span class="card-fallback-title">${Utils.escapeHTML(book.title)}</span>
         </div>`;

    card.innerHTML = `
      <div class="card-cover-wrap">
        ${coverHtml}
        ${unavailable ? '<div class="card-badge card-badge-warning">File unavailable</div>' : ''}
        <button class="card-fav ${book.favorite ? 'visible' : ''}" type="button" aria-label="${book.favorite ? 'Remove from favorites' : 'Add to favorites'}" title="${book.favorite ? 'Remove from favorites' : 'Add to favorites'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="${book.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.8 8.8c0 5.5-8.8 10.2-8.8 10.2S3.2 14.3 3.2 8.8A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.8 2.7Z"/></svg>
        </button>
        ${pct > 0 ? `<div class="card-progress-bar"><div class="card-progress-fill" style="width:${pct}%"></div></div>` : ''}
        ${pct >= 100 ? `<div class="card-badge">${Utils.escapeHTML(tr('library.completed', 'Completed'))}</div>` : (pct > 0 ? `<div class="card-badge">${pct}%</div>` : '')}
        <span class="card-format-badge" title="File format">${Utils.escapeHTML(formatLabel)}</span>
      </div>
      <div class="card-meta">
        <div class="card-title" title="${Utils.escapeAttr(book.title)}">${Utils.escapeHTML(book.title)}</div>
        <div class="card-author-row">
          <span class="card-author">${Utils.escapeHTML(book.author || tr('library.unknownAuthor', 'Unknown'))}</span>
          <span class="card-format-pill">${Utils.escapeHTML(formatLabel)}</span>
        </div>
        <div class="card-progress-list">
          <div class="card-progress-list-bar">
            <div class="card-progress-list-fill" style="width:${pct}%"></div>
          </div>
          <span class="card-progress-pct">${pct > 0 ? `${pct}%` : Utils.escapeHTML(tr('library.unread', 'Unread'))}</span>
        </div>
      </div>
      <div class="card-chapter-count ${hasChapterCount ? '' : 'is-loading'}">${chapterText}</div>
      <div class="card-actions">
        <button class="card-fav-btn ${book.favorite ? 'is-fav' : ''}" type="button" aria-label="${book.favorite ? 'Remove from favorites' : 'Add to favorites'}" title="${book.favorite ? 'Remove from favorites' : 'Add to favorites'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="${book.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.8 8.8c0 5.5-8.8 10.2-8.8 10.2S3.2 14.3 3.2 8.8A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.8 2.7Z"/></svg>
        </button>
        <button class="list-read-btn" type="button" aria-label="${pct > 0 ? 'Resume reading' : 'Read book'}">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
          <span>${Utils.escapeHTML(pct > 0 ? tr('library.resume', 'Resume') : tr('library.read', 'Read'))}</span>
        </button>
        <button class="card-more-btn" type="button" aria-label="Book options" title="Book options">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>
        </button>
      </div>
    `;

    const favButtons = card.querySelectorAll('.card-fav, .card-fav-btn');
    favButtons.forEach(btn => {
      btn.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        favButtons.forEach(b => { b.disabled = true; });
        try {
          const newFavorite = await NoveraDB.updateFavorite(book.id, !book.favorite);
          if (newFavorite === null) return;
          book.favorite = newFavorite;
          updateFavoriteCard(card, newFavorite);
          if (currentFilter === 'favorites') renderLibraryUI();
        } catch (error) {
          console.error('Failed to update favorite:', error);
          Utils.toast('Could not update favorite', 'error');
        } finally {
          favButtons.forEach(b => { b.disabled = false; });
        }
      });
    });

    card.querySelector('.list-read-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      App.openReader(book.id);
    });

    card.querySelector('.card-more-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openContextMenu(e.clientX, e.clientY, book);
    });

    // Click to open book
    card.addEventListener('click', () => {
      App.openReader(book.id);
    });

    // Context menu on right click
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openContextMenu(e.clientX, e.clientY, book);
    });

    // Keyboard support
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        App.openReader(book.id);
      }
    });

    return card;
  }

  function createArchiveCard(arch) {
    const card = document.createElement('div');
    card.className = 'book-card archive-folder-card';
    card.dataset.archiveId = arch.id;
    card.dataset.format = arch.format || 'zip';
    card.setAttribute('role', 'listitem');
    card.setAttribute('tabindex', '0');

    const title = arch.title || arch.originalName || 'Archive';
    const bookCnt = Number(arch.supportedBookCount) || 0;
    const countLabel = typeof LiruneI18n !== 'undefined' && typeof LiruneI18n.tPlural === 'function'
      ? LiruneI18n.tPlural('library.booksInside', bookCnt)
      : `${bookCnt} book${bookCnt === 1 ? '' : 's'} inside`;
    const badgeCountLabel = typeof LiruneI18n !== 'undefined' && typeof LiruneI18n.tPlural === 'function'
      ? LiruneI18n.tPlural('library.bookCount', bookCnt)
      : `${bookCnt} book${bookCnt === 1 ? '' : 's'}`;
    const formatBadge = `${String(arch.format || 'ZIP').toUpperCase()} Folder`;
    const missing = arch.availability === 'unavailable';

    card.innerHTML = `
      <div class="card-cover-wrap">
        <div class="card-cover-fallback">
          <svg class="card-fallback-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="4" width="20" height="5" rx="2"/>
            <path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/>
            <path d="M10 13h4"/>
          </svg>
          <span class="card-fallback-title">${Utils.escapeHTML(title)}</span>
        </div>
        ${missing ? '<div class="card-badge card-badge-warning">File missing</div>' : `<div class="card-badge">${Utils.escapeHTML(badgeCountLabel)}</div>`}
        <span class="card-format-badge" title="Virtual archive folder">${Utils.escapeHTML(formatBadge)}</span>
      </div>
      <div class="card-meta">
        <div class="card-title" title="${Utils.escapeAttr(title)}">${Utils.escapeHTML(title)}</div>
        <div class="card-author-row">
          <span class="card-author">${Utils.escapeHTML(countLabel)}</span>
          <span class="card-format-pill">${Utils.escapeHTML(formatBadge)}</span>
        </div>
      </div>
      <div class="card-actions">
        <div class="archive-folder-actions-row">
          <button class="list-read-btn archive-open-btn" type="button" aria-label="Open archive folder ${Utils.escapeAttr(title)}">${Utils.escapeHTML(tr('library.open', 'Open'))}</button>
          <button class="card-more-btn archive-remove-btn" type="button" aria-label="Remove archive ${Utils.escapeAttr(title)}" title="Remove archive folder">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </div>
    `;

    card.querySelector('.archive-open-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openVirtualArchiveFolder(arch);
    });
    card.querySelector('.archive-remove-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteArchiveFolder(arch.id);
    });
    card.addEventListener('click', () => openVirtualArchiveFolder(arch));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openVirtualArchiveFolder(arch);
      }
    });
    return card;
  }

  const collapsedLibraryGroups = new Set();

  function renderBookCards(books, archives = []) {
    const grid = document.getElementById('books-grid');
    if (!grid) return;
    grid.innerHTML = '';
    grid.classList.toggle('list-view', isListView);
    grid.classList.add('visible');

    if (Array.isArray(archives) && archives.length > 0) {
      const archFrag = document.createDocumentFragment();
      archives.forEach(arch => archFrag.appendChild(createArchiveCard(arch)));
      grid.appendChild(archFrag);
    }

    const groupingMode = viewPrefs.groupBySeries ? 'series' : viewPrefs.sortBy;
    const groups = LibraryGrouping.groupBooks(books, groupingMode);
    if (groups.length > 0) {
      const frag = document.createDocumentFragment();
      groups.forEach((group, index) => {
        const groupKey = `${groupingMode}:${group.id}`;
        const itemsId = `library-group-items-${index}`;
        const expanded = !collapsedLibraryGroups.has(groupKey);
        const header = document.createElement('button');
        header.type = 'button';
        header.className = 'series-group-header';
        header.setAttribute('aria-expanded', String(expanded));
        header.setAttribute('aria-controls', itemsId);
        header.setAttribute('aria-label', `${group.title}, ${group.items.length} ${group.items.length === 1 ? 'book' : 'books'}, ${expanded ? 'expanded' : 'collapsed'}`);
        header.innerHTML = `<span class="library-group-chevron" aria-hidden="true">${expanded ? '▾' : '▸'}</span><span class="library-group-title">${Utils.escapeHTML(group.title)}</span><span class="series-group-count">${group.items.length} ${group.items.length === 1 ? 'book' : 'books'}</span>`;
        frag.appendChild(header);
        const items = document.createElement('div');
        items.id = itemsId;
        items.className = 'library-group-items';
        items.hidden = !expanded;
        group.items.forEach((item) => items.appendChild(createBookCard(item)));
        frag.appendChild(items);
        header.addEventListener('click', () => {
          const nextExpanded = header.getAttribute('aria-expanded') !== 'true';
          header.setAttribute('aria-expanded', String(nextExpanded));
          header.setAttribute('aria-label', `${group.title}, ${group.items.length} ${group.items.length === 1 ? 'book' : 'books'}, ${nextExpanded ? 'expanded' : 'collapsed'}`);
          header.querySelector('.library-group-chevron').textContent = nextExpanded ? '▾' : '▸';
          items.hidden = !nextExpanded;
          if (nextExpanded) collapsedLibraryGroups.delete(groupKey);
          else collapsedLibraryGroups.add(groupKey);
        });
      });
      grid.appendChild(frag);
      return;
    }

    // For large libraries in grid view, render in batches to avoid blocking the main thread
    if (books.length > RENDER_BATCH_SIZE && !isListView) {
      renderBatchIndex = 0;
      renderBatch(grid, books);
    } else {
      renderAllBooks(grid, books);
    }
  }

  function updateFavoriteCard(card, isFavorite) {
    const favBtn = card.querySelector('.card-fav');
    if (favBtn) {
      favBtn.classList.toggle('visible', isFavorite);
      favBtn.setAttribute('aria-label', isFavorite ? 'Remove from favorites' : 'Add to favorites');
      favBtn.setAttribute('title', isFavorite ? 'Remove from favorites' : 'Add to favorites');
      const svg = favBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', isFavorite ? 'currentColor' : 'none');
    }
    const favListBtn = card.querySelector('.card-fav-btn');
    if (favListBtn) {
      favListBtn.classList.toggle('is-fav', isFavorite);
      favListBtn.setAttribute('aria-label', isFavorite ? 'Remove from favorites' : 'Add to favorites');
      favListBtn.setAttribute('title', isFavorite ? 'Remove from favorites' : 'Add to favorites');
      const svg = favListBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', isFavorite ? 'currentColor' : 'none');
    }
  }

  /**
   * Sorts the visible list. Every criterion is compared in one direction and
   * then the whole list is reversed when the user asks for the other order, so
   * ascending and descending always describe the same ranking.
   */
  function sortBooks(books, criterion, order) {
    const direction = order === 'asc' ? 1 : -1;
    const compare = {
      recent: (a, b) => (a.lastReadDate || 0) - (b.lastReadDate || 0),
      added: (a, b) => (a.dateAdded || 0) - (b.dateAdded || 0),
      title: (a, b) => (a.title || '').localeCompare(b.title || ''),
      author: (a, b) => (a.author || '').localeCompare(b.author || ''),
      type: (a, b) => {
        const typeA = (a.format || 'epub').toUpperCase();
        const typeB = (b.format || 'epub').toUpperCase();
        const diff = typeA.localeCompare(typeB);
        return diff !== 0 ? diff : (a.title || '').localeCompare(b.title || '');
      },
      series: (a, b) => {
        const seriesA = String(a.series || a.metadata?.series || '').trim().toLocaleLowerCase();
        const seriesB = String(b.series || b.metadata?.series || '').trim().toLocaleLowerCase();
        if (!seriesA && seriesB) return 1;
        if (seriesA && !seriesB) return -1;
        const seriesOrder = seriesA.localeCompare(seriesB);
        const numberA = Number(a.seriesIndex ?? a.metadata?.seriesIndex ?? Number.POSITIVE_INFINITY);
        const numberB = Number(b.seriesIndex ?? b.metadata?.seriesIndex ?? Number.POSITIVE_INFINITY);
        return seriesOrder || numberA - numberB || String(a.title || '').localeCompare(String(b.title || ''));
      },
      progress: (a, b) => (a.progressPercent || 0) - (b.progressPercent || 0)
    }[criterion];

    if (!compare) return;
    books.sort((a, b) => compare(a, b) * direction);
  }

  // File drag-and-drop & Picker handlers
  function bindDropAndFileInput() {
    const fileInput = document.getElementById('file-input');
    if (fileInput && typeof BookFormat?.importExtensions === 'function') {
      fileInput.accept = [...new Set([...BookFormat.importExtensions(), 'zip', '7z', 'rar'])]
        .map(extension => `.${extension}`)
        .join(',');
    }
    const browseBtn = document.getElementById('browse-btn');
    const addBtn = document.getElementById('add-book-btn');
    const addMoreBtn = document.getElementById('add-more-btn');
    const dropZone = document.getElementById('drop-zone');

    const importModal = document.getElementById('import-modal');
    const closeImportBtn = document.getElementById('close-import-btn');
    const importFileBtn = document.getElementById('import-file-btn');
    const importFolderBtn = document.getElementById('import-folder-btn');
    const importProgress = document.getElementById('import-progress');
    const importProgressLabel = document.getElementById('import-progress-label');
    const importProgressPercent = document.getElementById('import-progress-percent');
    const importProgressFill = document.getElementById('import-progress-fill');

    const closeImport = () => importModal?.classList.add('hidden');
    const openImport = () => {
      updateImportProgress(0, '', false);
      importModal?.classList.remove('hidden');
    };
    const updateImportProgress = (percent, label = '', visible = true) => {
      const value = Math.max(0, Math.min(100, Math.round(percent)));
      if (importProgress) importProgress.hidden = !visible;
      if (importProgressLabel && label) importProgressLabel.textContent = label;
      if (importProgressPercent) importProgressPercent.textContent = `${value}%`;
      if (importProgressFill) importProgressFill.style.width = `${value}%`;
      const track = importProgress?.querySelector('[role="progressbar"]');
      if (track) track.setAttribute('aria-valuenow', String(value));
    };

    const handleFileChoice = async () => {
      if (window.noveraDesktop?.openFileDialog) {
        const result = await window.noveraDesktop.openFileDialog();
        showImportErrors(result.errors);
        if (!result.canceled && result.files?.length) {
          closeImport();
          const archiveFiles = result.files.filter(f => isArchiveFilename(f.name || f.path));
          const regularFiles = result.files.filter(f => !isArchiveFilename(f.name || f.path));
          if (regularFiles.length) await processNativeFiles(regularFiles, null, updateImportProgress);
          if (archiveFiles.length) await importArchiveContainers(archiveFiles);
        }
      } else {
        closeImport();
        fileInput?.click();
      }
    };
    const handleFolderChoice = async () => {
      if (!window.noveraDesktop?.openFolderDialog) {
        Utils.toast('Folder import is available in the desktop app', 'info');
        return;
      }
      const result = await window.noveraDesktop.openFolderDialog();
      showImportErrors(result.errors);
      if (!result.canceled && result.files?.length) {
        closeImport();
        const archiveFiles = result.files.filter(f => isArchiveFilename(f.name || f.path));
        const regularFiles = result.files.filter(f => !isArchiveFilename(f.name || f.path));
        updateImportProgress(0, 'Scanning folder...');
        if (regularFiles.length) await processNativeFiles(regularFiles, null, updateImportProgress);
        if (archiveFiles.length) await importArchiveContainers(archiveFiles);
      } else if (!result.canceled) {
        updateImportProgress(0, 'No supported book or archive files found in that folder.');
      }
    };

    const homeCaptionAddBtn = document.getElementById('home-caption-add-btn');
    [browseBtn, addBtn, addMoreBtn, homeCaptionAddBtn].forEach(btn => {
      if (btn) btn.addEventListener('click', openImport);
    });
    closeImportBtn?.addEventListener('click', closeImport);
    importModal?.addEventListener('click', (event) => {
      if (event.target === importModal) closeImport();
    });
    importFileBtn?.addEventListener('click', handleFileChoice);
    importFolderBtn?.addEventListener('click', handleFolderChoice);

    const sampleBookBtn = document.getElementById('sample-book-btn');
    if (sampleBookBtn) {
      sampleBookBtn.addEventListener('click', () => {
        generateSampleBook();
      });
    }

    BackgroundQueue.init();
    initArchiveImportUI();

    // File input change (browser/fallback)
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
          const archiveFiles = files.filter(f => isArchiveFilename(f.name));
          const regularFiles = files.filter(f => !isArchiveFilename(f.name));
          if (regularFiles.length > 0) {
            await processFiles(regularFiles);
          }
          if (archiveFiles.length > 0) {
            await importArchiveContainers(archiveFiles);
          }
          fileInput.value = '';
        }
      });
    }

    async function openBookFromFilePath(filePath) {
      if (!filePath) return;
      const fileName = filePath.replace(/^[\\/]/, '').split(/[\\/]/).pop() || 'Book';
      window.__externalFileOpening = true;

      try {
        if (!libraryInitialized && libraryInitPromise) {
          await libraryInitPromise;
        }
        if (isArchiveFilename(fileName)) {
          await App.openLibrary();
          const imported = await importArchiveContainers([{ path: filePath, name: fileName }]);
          if (imported?.[0]) await openVirtualArchiveFolder(imported[0]);
          return;
        }
        Reader.showLoading?.(true, 'Opening book...');
      } catch (err) {
        window.__externalFileOpening = false;
        Reader.showLoading?.(false);
        Utils.toast(Utils.friendlyError(err, 'Could not open the selected file.'), 'error');
        return;
      }

      const normalizedTarget = String(filePath).toLowerCase();
      const existing = allBooks.find(b =>
        (b.sourcePath && b.sourcePath.toLowerCase() === normalizedTarget) ||
        (b.diskPath && b.diskPath.toLowerCase() === normalizedTarget)
      );
      if (existing) {
        try {
          await App.openReader(existing.id);
        } finally {
          window.__externalFileOpening = false;
        }
        return;
      }

      // Direct Open reads directly from the accessible source path without
      // copying bytes into managed storage or adding a permanent Library row.
      try {
        const file = await window.noveraDesktop.readBookFile(filePath);
        if (!file?.data) throw new Error('Could not read file data');
        const format = await BookFormat.detect(file.name, file.data);
        if (!format.supported) {
          throw new Error(`${format.label} files are not supported. ${format.reason || ''}`.trim());
        }
        const fingerprint = await getFingerprint(file.data, file.size || file.data.byteLength, file.name);
        const existingByFp = allBooks.find(b => b.fingerprint && b.fingerprint === fingerprint);
        if (existingByFp) {
          await App.openReader(existingByFp.id);
          return;
        }
        const meta = await parseBookMetadata(file.data, file.name, file.size || file.data.byteLength, format);
        await App.openDirectReader({
          ...meta,
          id: `direct_${Date.now()}`,
          format: format.id,
          sourcePath: filePath,
          fileData: file.data,
          isDirectOpen: true
        });
      } catch (err) {
        console.error('Failed to open book directly:', err);
        Reader.showLoading?.(false);
        window.noveraDesktop?.revokePendingBookFile?.(filePath);
        Utils.toast(Utils.friendlyError(err, 'Could not open the selected file.'), 'error');
      } finally {
        window.__externalFileOpening = false;
      }
    }

    // Windows OS launch / Double-click file listener (serialized so concurrent opens never race)
    let externalOpenQueue = Promise.resolve();
    const handleIncomingFiles = (files) => {
      if (!Array.isArray(files) || files.length === 0) return externalOpenQueue;
      externalOpenQueue = externalOpenQueue.then(async () => {
        await openBookFromFilePath(files[0]);
        for (let i = 1; i < files.length; i++) {
          try {
            const file = await window.noveraDesktop.readBookFile(files[i]);
            if (file?.data) {
              await importOneFile(file.data, file.name, file.size || file.data.byteLength, files[i]);
            }
          } catch (e) {
            console.warn('Could not queue incoming file:', files[i], e);
          }
        }
      }).catch((err) => {
        console.error('Incoming external open queue error:', err);
      });
      return externalOpenQueue;
    };

    if (window.noveraDesktop && window.noveraDesktop.onOpenFiles) {
      window.noveraDesktop.onOpenFiles((filePaths) => {
        handleIncomingFiles(filePaths);
      });
    } else if (window.noveraDesktop && window.noveraDesktop.onOpenFile) {
      window.noveraDesktop.onOpenFile((filePath) => {
        openBookFromFilePath(filePath);
      });
    }

    if (window.noveraDesktop && window.noveraDesktop.signalRendererReady) {
      window.noveraDesktop.signalRendererReady().then(async () => {
        const pendingFiles = await window.noveraDesktop.getPendingOpenFiles?.();
        if (Array.isArray(pendingFiles) && pendingFiles.length > 0) {
          handleIncomingFiles(pendingFiles);
        } else {
          const pending = await window.noveraDesktop.getPendingOpenFile?.();
          if (pending) {
            openBookFromFilePath(pending);
          }
        }
      }).catch(err => console.warn('Could not signal renderer ready:', err));
    }

    // Drag-and-drop on entire document
    let dragCounter = 0;

    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      if (dropZone) dropZone.classList.add('drag-active');
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        if (dropZone) dropZone.classList.remove('drag-active');
      }
    });

    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      dragCounter = 0;
      if (dropZone) dropZone.classList.remove('drag-active');

      const files = Array.from(e.dataTransfer?.files || []);
      const archiveFiles = files.filter(f => isArchiveFilename(f.name || f.path));
      const regularFiles = files.filter(f => isImportableFile(f) && !isArchiveFilename(f.name || f.path));

      if (regularFiles.length === 0 && archiveFiles.length === 0) {
        Utils.toast(await rejectionReason(files), 'error');
        return;
      }

      if (regularFiles.length > 0) {
        await processFiles(regularFiles);
      }
      if (archiveFiles.length > 0) {
        await importArchiveContainers(archiveFiles);
      }
    });
  }

  /**
   * A dropped file the app recognised but cannot read gets that format's own
   * reason, because "unsupported" without a cause is not an answer. Anything
   * unrecognised falls back to the list of formats that do work.
   */
  async function rejectionReason(files) {
    const supported = `Drop a supported book file (${BookFormat.importExtensions().map(e => '.' + e).join(', ')}, .zip, .7z, .rar)`;
    const candidate = files.find(f => f && f.size);
    if (!candidate) return supported;
    try {
      const buffer = await candidate.arrayBuffer();
      const format = await BookFormat.detect(candidate.name, buffer);
      if (format && format.supported === false && format.reason) {
        return `${format.label}: ${format.reason}`;
      }
    } catch {
      // Unreadable bytes are covered by the generic message.
    }
    return supported;
  }

  function isImportableFile(file) {
    if (!file) return false;
    const ext = BookFormat.extensionOf(file.name || file.path || '');
    if (BookFormat.importExtensions().includes(ext)) return true;
    if (['zip', '7z', 'rar'].includes(ext)) return true;
    const type = (file.type || '').toLowerCase();
    return Object.values(BookFormat.FORMATS).some(format => format.supported && format.mime === type);
  }

  /** Managed storage keeps the real extension so a book can be re-detected. */
  function storageIdFor(fingerprint, extension) {
    return `${fingerprint}.${extension || 'epub'}`;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Virtual Archive Library Folders (.zip, .7z, .rar)
  // ─────────────────────────────────────────────────────────────────────────────
  function isArchiveFilename(name) {
    if (!name || typeof name !== 'string') return false;
    const dot = name.lastIndexOf('.');
    if (dot < 0) return false;
    return ['zip', '7z', 'rar'].includes(name.slice(dot + 1).toLowerCase());
  }

  async function computeVirtualBookId(archiveId, entryPath) {
    const raw = `${archiveId}:${entryPath}`;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
      const hex = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
      return `archbook_${hex}`;
    }
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `archbook_${(h >>> 0).toString(16)}`;
  }

  function showImportErrors(errors) {
    if (!errors || errors.length === 0) return;
    const first = errors.slice(0, 3).map(item => `${item.name}: ${item.error}`).join(' | ');
    Utils.toast(`${errors.length} file${errors.length === 1 ? '' : 's'} skipped. ${first}`, 'error');
  }

  async function importArchiveContainers(fileItems) {
    const imported = [];
    const errors = [];
    const desktopApi = window.liruneDesktop || window.noveraDesktop;
    for (const item of (fileItems || [])) {
      const rawName = item?.name || (item?.path ? item.path.replace(/^[\\/]/, '').split(/[\\/]/).pop() : 'archive.zip');
      try {
        if (!desktopApi?.importManagedArchive) {
          throw new Error('Archive container storage is unavailable.');
        }
        let buffer = item?.data || null;
        if (!item?.path && item instanceof File) {
          buffer = await item.arrayBuffer();
        }
        const res = await desktopApi.importManagedArchive({
          filePath: item?.path || null,
          fileName: rawName,
          buffer
        });
        if (!res?.success || !res.archive) {
          throw new Error(res?.error || 'Could not inspect archive');
        }
        const existing = allArchives.find(a => a.fingerprint === res.archive.fingerprint || a.id === res.archive.id);
        if (existing) {
          imported.push(existing);
          continue;
        }
        await NoveraDB.saveArchive(res.archive);
        imported.push(res.archive);
      } catch (err) {
        errors.push({ name: rawName, error: err?.message || 'Could not import archive' });
      }
    }
    if (imported.length > 0) {
      await loadAndRenderBooks();
      Utils.toast(`Added ${imported.length} archive folder${imported.length === 1 ? '' : 's'} to library`, 'success');
    }
    if (errors.length > 0) showImportErrors(errors);
    return imported;
  }

  let currentArchiveContext = null;

  function showArchiveBanner(message, isError = false) {
    const banner = document.getElementById('archive-state-banner');
    if (!banner) return;
    if (!message) {
      banner.textContent = '';
      banner.classList.add('hidden');
      banner.classList.remove('is-error');
      return;
    }
    banner.textContent = message;
    banner.classList.remove('hidden');
    banner.classList.toggle('is-error', Boolean(isError));
  }

  function renderArchiveBreadcrumbs(archive, folderPath) {
    const el = document.getElementById('archive-breadcrumbs');
    if (!el) return;
    const parts = folderPath ? folderPath.split('/').filter(Boolean) : [];
    const crumbs = [{ name: archive.title || archive.originalName, path: '' }];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      crumbs.push({ name: part, path: acc });
    }
    el.innerHTML = '';
    crumbs.forEach((crumb, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `archive-crumb-btn${idx === crumbs.length - 1 ? ' active' : ''}`;
      btn.textContent = crumb.name;
      btn.disabled = idx === crumbs.length - 1;
      btn.addEventListener('click', () => loadArchiveFolderPage(crumb.path, false));
      el.appendChild(btn);
      if (idx < crumbs.length - 1) {
        const sep = document.createElement('span');
        sep.textContent = '/';
        sep.setAttribute('aria-hidden', 'true');
        el.appendChild(sep);
      }
    });
  }

  async function openArchiveBookEntry(arch, entry) {
    if (entry.isNestedArchive) {
      Utils.toast('Nested archive browsing is capped at this archive level to stay safe.', 'info');
      return;
    }
    if (entry.encrypted) {
      Utils.toast('This entry is password-protected or encrypted and cannot be opened.', 'error');
      return;
    }
    const desktopApi = window.liruneDesktop || window.noveraDesktop;
    if (!desktopApi?.extractArchiveEntryTemp) return;
    Utils.toast(`Opening ${entry.name}...`, 'info');
    try {
      const res = await desktopApi.extractArchiveEntryTemp({
        storageId: arch.storageId,
        entryPath: entry.path
      });
      if (!res?.success || !res.tempPath) {
        throw new Error(res?.error || 'Could not extract entry');
      }
      const virtualId = await computeVirtualBookId(arch.id, entry.path);
      const savedProg = await NoveraDB.getArchiveEntryProgress(virtualId).catch(() => null);
      const ext = (entry.ext || BookFormat.extensionOf(entry.name) || 'epub').toLowerCase();
      await NoveraDB.saveArchiveEntryProgress({
        id: virtualId,
        archiveId: arch.id,
        entryPath: entry.path,
        title: entry.name.replace(/\.[^.]+$/, ''),
        format: ext,
        currentCfi: savedProg?.currentCfi || '',
        progressPercent: savedProg?.progressPercent || 0,
        currentChapter: savedProg?.currentChapter || 'Reading',
        lastReadDate: Date.now()
      });
      await NoveraDB.saveArchive({ ...arch, lastOpenedDate: Date.now() });
      closeArchiveModal();
      await App.openReader(virtualId, {
        id: virtualId,
        archiveId: arch.id,
        entryPath: entry.path,
        title: savedProg?.title || entry.name.replace(/\.[^.]+$/, ''),
        author: arch.title || 'From Archive',
        originalName: entry.name,
        format: ext,
        fileSize: res.size,
        tempPath: res.tempPath,
        currentCfi: savedProg?.currentCfi || '',
        progressPercent: savedProg?.progressPercent || 0,
        currentChapter: savedProg?.currentChapter || 'Reading',
        isArchiveEntry: true,
        isDirectOpen: false
      });
    } catch (err) {
      Utils.toast(err?.message || 'Could not open entry from archive', 'error');
    }
  }

  async function importArchiveEntryToLibrary(arch, entry) {
    const desktopApi = window.liruneDesktop || window.noveraDesktop;
    if (!desktopApi?.extractArchiveEntryTemp || !desktopApi?.readArchiveTempFile) return;
    let tempPath = null;
    try {
      const res = await desktopApi.extractArchiveEntryTemp({ storageId: arch.storageId, entryPath: entry.path });
      if (!res?.success || !res.tempPath) throw new Error(res?.error || 'Could not extract entry');
      tempPath = res.tempPath;
      const bytes = await desktopApi.readArchiveTempFile(tempPath);
      const saved = await importOneFile(bytes, entry.name, res.size, null);
      if (saved === 'duplicate') {
        Utils.toast(`"${entry.name}" is already in your library.`, 'info');
      } else {
        await loadAndRenderBooks();
        Utils.toast(`Imported "${entry.name}" into Library.`, 'success');
      }
    } catch (err) {
      Utils.toast(err?.message || 'Could not import entry', 'error');
    } finally {
      if (tempPath) {
        try { await desktopApi.cleanupArchiveTemp?.(tempPath); } catch (_) {}
      }
    }
  }

  async function loadArchiveFolderPage(folderPath = '', append = false) {
    if (!currentArchiveContext) return;
    const arch = currentArchiveContext.archive;
    const desktopApi = window.liruneDesktop || window.noveraDesktop;
    const listEl = document.getElementById('archive-book-list');
    const countEl = document.getElementById('archive-selection-count');
    const loadMoreBtn = document.getElementById('archive-load-more-btn');
    const PAGE_SIZE = 100;
    const nextOffset = append ? currentArchiveContext.items.length : 0;

    if (!append) {
      currentArchiveContext.folderPath = folderPath;
      currentArchiveContext.items = [];
      if (listEl) listEl.innerHTML = '<div class="search-empty">Loading archive folder...</div>';
      renderArchiveBreadcrumbs(arch, folderPath);
    }
    showArchiveBanner('');

    const res = await desktopApi.listManagedArchiveEntries({
      storageId: arch.storageId,
      folderPath,
      offset: nextOffset,
      limit: PAGE_SIZE
    });
    if (!res?.success) {
      if (res?.missing) {
        await NoveraDB.saveArchive({ ...arch, availability: 'unavailable' });
        await loadAndRenderBooks();
      }
      if (listEl) listEl.innerHTML = '';
      showArchiveBanner(res?.error || 'Archive cannot be opened.', true);
      loadMoreBtn?.classList.add('hidden');
      return;
    }

    const batch = res.items || [];
    currentArchiveContext.items = append ? [...currentArchiveContext.items, ...batch] : batch;
    if (countEl) countEl.textContent = `${res.totalItems} item${res.totalItems === 1 ? '' : 's'} (${res.totalSupportedBooks} books)`;
    loadMoreBtn?.classList.toggle('hidden', !res.hasMore);

    if (res.encryptedCount > 0 || res.unsupportedMethodCount > 0) {
      const notes = [];
      if (res.encryptedCount > 0) notes.push(`${res.encryptedCount} encrypted entry hidden or locked`);
      if (res.unsupportedMethodCount > 0) notes.push(`${res.unsupportedMethodCount} entry uses unsupported compression`);
      showArchiveBanner(notes.join(' · '), false);
    }

    if (!listEl) return;
    if (currentArchiveContext.items.length === 0) {
      listEl.innerHTML = '<div class="search-empty">No supported books in this folder.</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    if (!append) listEl.innerHTML = '';

    const itemsToRender = append ? batch : currentArchiveContext.items;
    const progressList = await NoveraDB.getArchiveProgressForArchive(arch.id).catch(() => []);
    const progMap = new Map(progressList.map(p => [p.entryPath, p]));

    for (const item of itemsToRender) {
      const row = document.createElement('div');
      row.className = 'archive-book-item';
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.dataset.path = item.path;

      if (item.isDirectory) {
        row.innerHTML = `
          <span class="archive-badge">DIR</span>
          <div class="archive-book-info">
            <span class="archive-book-name">${Utils.escapeHTML(item.name)}</span>
            <span class="archive-book-meta">${item.count} book${item.count === 1 ? '' : 's'} inside</span>
          </div>
        `;
        const enterDir = () => loadArchiveFolderPage(item.path, false);
        row.addEventListener('click', enterDir);
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enterDir(); } });
      } else {
        const saved = progMap.get(item.path);
        const pct = saved?.progressPercent ? ` · ${Math.round(saved.progressPercent)}% read` : '';
        const flag = item.encrypted ? ' · Locked' : (item.unsupportedCompression ? ' · Unsupported compression' : (item.isNestedArchive ? ' · Nested archive' : ''));
        const badgeText = item.isNestedArchive ? String(item.ext || 'ZIP').toUpperCase() : String(item.ext || 'BOOK').toUpperCase();
        row.innerHTML = `
          <span class="archive-badge">${Utils.escapeHTML(badgeText)}</span>
          <div class="archive-book-info">
            <span class="archive-book-name" title="${Utils.escapeAttr(item.name)}">${Utils.escapeHTML(item.name)}</span>
            <span class="archive-book-meta">${Utils.formatBytes(item.size || 0)}${Utils.escapeHTML(pct + flag)}</span>
          </div>
          ${!item.isNestedArchive && !item.encrypted && !item.unsupportedCompression ? '<button class="btn btn-secondary archive-entry-action" type="button" title="Copy standalone book into Library">Import to Library</button>' : ''}
        `;
        row.querySelector('.archive-entry-action')?.addEventListener('click', (e) => {
          e.stopPropagation();
          importArchiveEntryToLibrary(arch, item);
        });
        const openItem = () => openArchiveBookEntry(arch, item);
        row.addEventListener('click', openItem);
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openItem(); } });
      }
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  async function openVirtualArchiveFolder(arch) {
    const modal = document.getElementById('archive-import-modal');
    const titleEl = document.getElementById('archive-modal-title');
    const subtitleEl = document.getElementById('archive-modal-subtitle');
    if (!modal || !arch) return;
    currentArchiveContext = { archive: arch, folderPath: '', items: [] };
    if (titleEl) titleEl.textContent = arch.title || arch.originalName || 'Archive Folder';
    if (subtitleEl) subtitleEl.textContent = `${String(arch.format || 'zip').toUpperCase()} Virtual Folder • ${arch.supportedBookCount || 0} supported books`;
    modal.classList.remove('hidden');
    await loadArchiveFolderPage('', false);
  }

  function closeArchiveModal() {
    const modal = document.getElementById('archive-import-modal');
    if (modal) modal.classList.add('hidden');
    currentArchiveContext = null;
  }

  async function deleteArchiveFolder(archiveId) {
    const arch = allArchives.find(a => a.id === archiveId) || await NoveraDB.getArchive(archiveId);
    if (!arch) return false;
    await NoveraDB.deleteArchive(archiveId);
    if (arch.storageId) {
      await window.noveraDesktop?.deleteManagedArchive?.(arch.storageId);
    }
    await loadAndRenderBooks();
    Utils.toast('Archive folder removed from library', 'info');
    return true;
  }

  function initArchiveImportUI() {
    const archiveModal = document.getElementById('archive-import-modal');
    document.getElementById('close-archive-modal-btn')?.addEventListener('click', closeArchiveModal);
    document.getElementById('cancel-archive-import-btn')?.addEventListener('click', closeArchiveModal);
    document.getElementById('archive-load-more-btn')?.addEventListener('click', () => {
      if (currentArchiveContext) loadArchiveFolderPage(currentArchiveContext.folderPath, true);
    });
    archiveModal?.addEventListener('click', (e) => {
      if (e.target === archiveModal) closeArchiveModal();
    });
  }

  const BackgroundQueue = typeof LibraryBackgroundQueue !== 'undefined'
    ? LibraryBackgroundQueue
    : (typeof require !== 'undefined' ? require('./library/backgroundQueue.js') : { enqueue: () => [], setStatus: () => {}, setCancelHandler: () => {}, markCancelled: () => {}, updatePill: () => {}, openModal: () => {}, closeModal: () => {}, init: () => {} });

  function createImportBatchController(queueItems) {
    let cancelMode = null;
    const importedRecords = [];
    const queueIds = (queueItems || []).map(q => q.id);

    async function rollbackImported() {
      const toRemove = importedRecords.splice(0, importedRecords.length);
      for (const rec of toRemove) {
        if (!rec?.id) continue;
        try {
          await deleteBook(rec.id, { confirmed: true, refresh: false });
        } catch (_) {}
      }
      return toRemove.length;
    }

    BackgroundQueue.setCancelHandler?.(async (mode) => {
      if (cancelMode) return;
      cancelMode = mode;
      BackgroundQueue.markCancelled?.(queueIds, mode === 'cancel-all');
      if (mode === 'cancel-all') {
        await rollbackImported();
    await loadAndRenderBooks();
        Utils.toast('Import cancelled — removed all files from this batch', 'info');
      } else {
        if (importedRecords.length > 0) await loadAndRenderBooks();
        Utils.toast(`Import stopped — loaded ${importedRecords.length} imported book${importedRecords.length === 1 ? '' : 's'}`, 'info');
      }
      BackgroundQueue.closeModal?.();
    });

    return {
      isCancelled: () => cancelMode !== null,
      getMode: () => cancelMode,
      async trackOrRollback(bookData, qItem) {
        if (!bookData || typeof bookData !== 'object') return false;
        if (cancelMode === 'cancel-all') {
          if (bookData.id) {
            try { await deleteBook(bookData.id, { confirmed: true, refresh: true }); } catch (_) {}
          }
          if (qItem) BackgroundQueue.setStatus(qItem.id, 'cancelled');
          return false;
        }
        importedRecords.push({ id: bookData.id, storageId: bookData.storageId });
        if (qItem) BackgroundQueue.setStatus(qItem.id, 'completed');
        return true;
      },
      finish() {
        BackgroundQueue.setCancelHandler?.(null);
      }
    };
  }

  async function processNativeFiles(fileList, _setStatus, updateProgress) {
    const queueItems = BackgroundQueue.enqueue(fileList);
    const batch = createImportBatchController(queueItems);
    Utils.toast(`Importing ${fileList.length} book${fileList.length === 1 ? '' : 's'}...`);

    let importedCount = 0;
    const errors = [];
    try {
      for (const [index, file] of fileList.entries()) {
        if (batch.isCancelled()) break;
        const qItem = queueItems[index];
        if (qItem) BackgroundQueue.setStatus(qItem.id, 'importing');
        let savedStorageId = null;
        try {
          const completed = Math.round((index / fileList.length) * 100);
          updateProgress?.(completed, `Importing ${index + 1} of ${fileList.length}: ${file.name}`);
          const normalized = (file.path || '').toLowerCase();
          if (normalized) {
            const existing = allBooks.find(book =>
              (book.sourcePath && book.sourcePath.toLowerCase() === normalized) ||
              (book.diskPath && book.diskPath.toLowerCase() === normalized)
            );
            if (existing) {
              if (qItem) BackgroundQueue.setStatus(qItem.id, 'completed');
              continue;
            }
          }

          let fileData = file.data;
          if (!fileData && file.path && window.noveraDesktop?.readBookFile) {
            const res = await window.noveraDesktop.readBookFile(file.path);
            fileData = res?.data;
          }
          if (batch.isCancelled()) {
            fileData = null;
            break;
          }
          if (!fileData) {
            errors.push({ name: file.name, error: 'Could not read file' });
            if (qItem) BackgroundQueue.setStatus(qItem.id, 'error', 'Could not read file');
            continue;
          }

          const imported = await importOneFile(fileData, file.name, file.size, file.path);
          fileData = null; // Release buffer immediately to free memory
          if (imported === 'duplicate') {
            if (qItem) BackgroundQueue.setStatus(qItem.id, 'completed');
            continue;
          }
          if (imported === 'skipped') {
            errors.push({ name: file.name, error: 'Unsupported file type' });
            if (qItem) BackgroundQueue.setStatus(qItem.id, 'error', 'Unsupported file type');
            continue;
          }
          savedStorageId = imported?.storageId || null;
          if (await batch.trackOrRollback(imported, qItem)) {
            importedCount++;
          }
        } catch (err) {
          console.error('Failed to import book:', file.name, err);
          if (savedStorageId) {
            try { await window.noveraDesktop.deleteBookFromStorage(savedStorageId); } catch (_) {}
          }
          if (!batch.isCancelled()) {
            const msg = Utils.friendlyError(err, 'Could not read this file.');
            errors.push({ name: file.name, error: msg });
            if (qItem) BackgroundQueue.setStatus(qItem.id, 'error', msg);
          }
        }
      }
    } finally {
      batch.finish();
    }

    if (batch.getMode() === 'cancel-all') {
      updateProgress?.(0, 'Import cancelled');
      return;
    }

    updateProgress?.(100, batch.isCancelled()
      ? `Stopped: ${importedCount} book${importedCount === 1 ? '' : 's'} imported`
      : `Finished: ${importedCount} book${importedCount === 1 ? '' : 's'} imported`);
    showBatchErrors(errors);
    if (importedCount > 0) {
      if (!batch.isCancelled()) Utils.toast(`Added ${importedCount} book${importedCount === 1 ? '' : 's'} to library`, 'success');
    await loadAndRenderBooks();
    }
  }

  async function processFiles(fileList) {
    const queueItems = BackgroundQueue.enqueue(fileList);
    const batch = createImportBatchController(queueItems);
    Utils.toast(`Importing ${fileList.length} book${fileList.length === 1 ? '' : 's'}...`);

    let importedCount = 0;
    const errors = [];
    try {
      for (const [index, file] of fileList.entries()) {
        if (batch.isCancelled()) break;
        const qItem = queueItems[index];
        if (qItem) BackgroundQueue.setStatus(qItem.id, 'importing');
        try {
          const arrayBuffer = await file.arrayBuffer();
          if (batch.isCancelled()) break;
          const imported = await importOneFile(arrayBuffer, file.name, file.size, null);
          if (imported === 'duplicate' || imported === 'skipped') {
            if (qItem) BackgroundQueue.setStatus(qItem.id, 'completed');
            continue;
          }
          if (await batch.trackOrRollback(imported, qItem)) {
            importedCount++;
          }
        } catch (err) {
          console.error('Failed to import book:', file.name, err);
          if (!batch.isCancelled()) {
            const msg = Utils.friendlyError(err, 'Could not import this file.');
            Utils.toast(`Could not import "${file.name}"`, 'error');
            errors.push({ name: file.name, error: msg });
            if (qItem) BackgroundQueue.setStatus(qItem.id, 'error', msg);
          }
        }
      }
    } finally {
      batch.finish();
    }

    if (batch.getMode() === 'cancel-all') return;
    showBatchErrors(errors);
    if (importedCount > 0) {
      if (!batch.isCancelled()) Utils.toast(`Added ${importedCount} book${importedCount === 1 ? '' : 's'} to library`, 'success');
    await loadAndRenderBooks();
    }
  }

  /**
   * Detect, validate, describe and persist one book file. This is the single
   * import path for every format, so detection rules cannot drift between the
   * file dialog, drag-and-drop and folder import.
   */
  async function importOneFile(arrayBuffer, fileName, fileSize, sourcePath) {
    const format = await BookFormat.detect(fileName, arrayBuffer);
    if (!format.supported) {
      throw new Error(`${format.label} files are not supported. ${format.reason || ''}`.trim());
    }

    const fingerprint = await getFingerprint(arrayBuffer, fileSize || arrayBuffer.byteLength, fileName);
    if (allBooks.some(book => book.fingerprint && book.fingerprint === fingerprint)) return 'duplicate';

    const bookData = await parseBookMetadata(arrayBuffer, fileName, fileSize, format);
    bookData.fingerprint = fingerprint;
    bookData.format = format.id;
    if (sourcePath) bookData.sourcePath = sourcePath;

    if (window.noveraDesktop && window.noveraDesktop.saveBookToStorage) {
      const extension = BookFormat.extensionOf(fileName) || format.id || 'epub';
      const expectedStorageId = storageIdFor(fingerprint, extension);
      const res = await window.noveraDesktop.saveBookToStorage(fileName, arrayBuffer, expectedStorageId);
      if (res && res.success && res.storageId === expectedStorageId) {
        bookData.storageId = res.storageId;
        bookData.fileSize = res.fileSize ?? bookData.fileSize;
      } else {
        throw new Error(res?.error || 'Could not save the file to managed storage');
      }
    }

    await NoveraDB.saveBook(bookData);
    return bookData;
  }

  function showBatchErrors(errors) {
    if (!errors.length) return;
    const first = errors.slice(0, 3).map(item => `${item.name}: ${item.error}`).join(' | ');
    Utils.toast(`${errors.length} book file${errors.length === 1 ? '' : 's'} could not be imported. ${first}`, 'error');
  }

  async function validateEpubArchive(arrayBuffer) {
    if (!window.JSZip) throw new Error('EPUB validation is unavailable');
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('Not a readable ZIP archive');
    const zip = await JSZip.loadAsync(arrayBuffer);
    if (zip.file('META-INF/rights.xml')) throw new Error('DRM-protected EPUBs are not supported');
    if (zip.file('META-INF/encryption.xml')) throw new Error('Encrypted EPUB resources are not supported');
    const container = zip.file('META-INF/container.xml');
    if (!container) throw new Error('Missing META-INF/container.xml');
    const xml = await container.async('text');
    const match = xml.match(/full-path\s*=\s*["']([^"']+)["']/i);
    if (!match || !zip.file(match[1])) throw new Error('Missing EPUB package document (OPF)');
  }

  async function getFingerprint(data, size, name) {
    if (window.crypto?.subtle) {
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
    }
    return `${size}:${name}`;
  }

  function baseBookRecord(fileName, fileSize, arrayBuffer, format) {
    return {
      id: Utils.generateId(),
      title: fileName.replace(/\.[A-Za-z0-9]+$/i, ''),
      author: 'Unknown Author',
      description: '',
      chapterCount: null,
      coverDataUrl: null,
      format: format.id,
      ...(window.noveraDesktop ? {} : { fileData: arrayBuffer }),
      originalName: fileName,
      schemaVersion: 3,
      fileSize: fileSize || arrayBuffer.byteLength,
      dateAdded: Date.now(),
      lastReadDate: 0,
      currentCfi: null,
      progressPercent: 0,
      currentChapter: 'Not started'
    };
  }

  /**
   * Read a book's own metadata. Each format is described from its real source
   * data (EPUB package document, PDF document info, HTML <head>, FB2
   * <description>) so the library never shows a placeholder title for a format
   * that carries its own metadata.
   */
  async function parseBookMetadata(arrayBuffer, fileName, fileSize, format) {
    let record = baseBookRecord(fileName, fileSize, arrayBuffer, format);
    try {
      switch (format.id) {
        case 'epub': record = await parseEpubMetadata(arrayBuffer, fileName, fileSize, format); break;
        case 'pdf': record = await parsePdfMetadata(arrayBuffer, record); break;
        case 'html': record = parseHtmlMetadata(arrayBuffer, record); break;
        case 'fb2': record = parseFb2Metadata(arrayBuffer, record); break;
        case 'fbz': record = await parseFbzMetadata(arrayBuffer, record); break;
        case 'cbz': record = await parseCbzMetadata(arrayBuffer, record); break;
        case 'cbr':
        case 'cbt':
        case 'cb7': record = await parseCbrMetadata(arrayBuffer, record); break;
        case 'jpg':
        case 'png':
        case 'webp':
        case 'gif':
        case 'bmp':
        case 'tiff':
        case 'svg':
        case 'avif':
        case 'heic':
        case 'heif': {
          record.pageCount = 1;
          record.chapterCount = 1;
          break;
        }
        case 'txt': record = parseTextMetadata(arrayBuffer, record); break;
        case 'md': record = parseMarkdownMetadata(arrayBuffer, record); break;
        case 'mobi': record = parseMobiMetadata(arrayBuffer, record); break;
        case 'docx': record = await parseDocxMetadata(arrayBuffer, record); break;
        case 'odt': record = await parseOdtMetadata(arrayBuffer, record); break;
        case 'rtf': record = parseRtfMetadata(arrayBuffer, record); break;
        case 'doc': record = parseDocMetadata(arrayBuffer, record); break;
        case 'chm': record = parseChmMetadata(arrayBuffer, record); break;
        case 'djvu': record = parseDjvuMetadata(arrayBuffer, record); break;
        default: break;
      }

      if (!record.coverDataUrl && typeof CoverPreview !== 'undefined') {
        const preview = await CoverPreview.generateForBook(arrayBuffer, fileName, format.id, record).catch(() => null);
        if (preview?.coverDataUrl) {
          record.coverDataUrl = preview.coverDataUrl;
          record.coverPreviewVersion = 2;
        }
        if (!record.chapterCount && preview?.chapterCount) record.chapterCount = preview.chapterCount;
        if (!record.pageCount && preview?.pageCount) record.pageCount = preview.pageCount;
        const cleanFallback = fileName.replace(/\.[A-Za-z0-9]+$/i, '');
        if ((!record.title || record.title === cleanFallback) && preview?.title) record.title = preview.title;
        if ((!record.author || record.author === 'Unknown Author') && preview?.author) record.author = preview.author;
      }
      return record;
    } catch (error) {
      console.warn(`Metadata extraction failed for ${fileName}:`, error);
      return record;
    }
  }

  async function parsePdfMetadata(arrayBuffer, record) {
    const pdfjs = await PdfAdapter.loadPdfJs().catch(() => null);
    if (pdfjs) {
      try {
        // pdf.js takes ownership of the buffer it is given, so it receives a
        // copy: the original is still needed for managed storage afterwards.
        const doc = await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)), isEvalSupported: false }).promise;
        const info = await doc.getMetadata().catch(() => null);
        if (info?.info) {
          if (info.info.Title) record.title = String(info.info.Title).trim();
          if (info.info.Author) record.author = String(info.info.Author).trim();
          if (info.info.Subject) record.description = String(info.info.Subject).trim();
        }
        record.pageCount = doc.numPages;
        // Render page 1 at thumbnail size for the library card.
        try {
          const page = await doc.getPage(1);
          const viewport = page.getViewport({ scale: 0.45 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          record.coverDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        } catch (coverError) {
          console.warn('PDF cover render failed:', coverError);
        }
        const outline = await doc.getOutline?.().catch(() => null);
        record.chapterCount = Array.isArray(outline) && outline.length ? countOutline(outline) : (doc.numPages || null);
        await doc.destroy?.();
        return record;
      } catch (error) {
        console.warn('PDF metadata failed, falling back to file name:', error);
      }
    }
    const titleMatch = /\/Title\s*\(([^)]{1,200})\)\s*(?:\/|$)/.exec(new TextDecoder('latin1').decode(new Uint8Array(arrayBuffer)));
    if (titleMatch) record.title = titleMatch[1].trim();
    return record;
  }

  function countOutline(items) {
    return (items || []).reduce((total, item) => total + 1 + countOutline(item.items || []), 0);
  }

  function parseHtmlMetadata(arrayBuffer, record) {
    const source = TextAdapter.decodeText(new Uint8Array(arrayBuffer));
    const parsed = new DOMParser().parseFromString(source, 'text/html');
    const title = parsed.querySelector('title')?.textContent?.trim();
    if (title) record.title = title;
    const author = parsed.querySelector('meta[name="author"]')?.content
      || parsed.querySelector('meta[property="author"]')?.content;
    if (author) record.author = author.trim();
    const description = parsed.querySelector('meta[name="description"]')?.content;
    if (description) record.description = description.trim();
    const headings = parsed.querySelectorAll('h1,h2,h3,h4,h5,h6').length;
    record.chapterCount = headings || null;
    return record;
  }

  function parseFb2Metadata(arrayBuffer, record) {
    const source = TextAdapter.decodeText(new Uint8Array(arrayBuffer));
    const info = new Fb2Adapter.Adapter(null, record).extractMetadata(new TextEncoder().encode(source));
    if (info.title) record.title = info.title;
    if (info.author) record.author = info.author;
    if (info.description) record.description = String(info.description).slice(0, 400);
    try {
      const Parser = (typeof DOMParser !== 'undefined') ? DOMParser : (typeof require !== 'undefined' ? require('@xmldom/xmldom').DOMParser : null);
      if (!Parser) return record;
      const doc = new Parser().parseFromString(source, 'application/xml');
      record.chapterCount = (doc.querySelectorAll ? doc.querySelectorAll('body > section').length : doc.getElementsByTagName('section')?.length) || null;
      let cover = doc.querySelector ? (doc.querySelector('coverpage image') || doc.querySelector('image')) : null;
      if (!cover && doc.getElementsByTagNameNS) {
        const coverpages = doc.getElementsByTagNameNS('*', 'coverpage');
        if (coverpages && coverpages.length > 0) {
          const imgs = coverpages[0].getElementsByTagNameNS('*', 'image');
          if (imgs && imgs.length > 0) cover = imgs[0];
        }
      }
      if (!cover && doc.getElementsByTagName) {
        const coverpages = doc.getElementsByTagName('coverpage');
        if (coverpages && coverpages.length > 0) {
          const imgs = coverpages[0].getElementsByTagName('image');
          if (imgs && imgs.length > 0) cover = imgs[0];
        }
      }
      if (cover) {
        const rawHref = (cover.getAttributeNS && (cover.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || cover.getAttributeNS('http://www.w3.org/1999/xlink', 'l:href')))
          || cover.getAttribute('xlink:href') || cover.getAttribute('l:href') || cover.getAttribute('href') || '';
        const coverId = rawHref.trim().replace(/^#/, '').trim();
        if (coverId) {
          const binaries = doc.querySelectorAll ? doc.querySelectorAll('binary') : (doc.getElementsByTagNameNS ? doc.getElementsByTagNameNS('*', 'binary') : doc.getElementsByTagName('binary'));
          const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
          for (let i = 0; i < (binaries?.length || 0); i++) {
            const b = binaries[i];
            const bId = b.getAttribute('id') || b.getAttribute('xml:id') || (b.getAttributeNS && b.getAttributeNS(null, 'id')) || '';
            if (bId.trim() === coverId) {
              const contentType = (b.getAttribute('content-type') || b.getAttribute('contentType') || 'image/jpeg').toLowerCase().trim();
              if (ALLOWED_IMAGE_TYPES.has(contentType)) {
                const rawBase64 = (b.textContent || '').replace(/\s+/g, '');
                if (/^[A-Za-z0-9+/=]+$/.test(rawBase64) && rawBase64.length >= 4) {
                  const candidateDataUrl = `data:${contentType};base64,${rawBase64}`;
                  const safeUtils = (typeof Utils !== 'undefined') ? Utils : (typeof require !== 'undefined' ? require('./utils.js') : null);
                  const safeCover = safeUtils?.sanitizeCoverUrl ? safeUtils.sanitizeCoverUrl(candidateDataUrl) : null;
                  if (safeCover) {
                    record.coverDataUrl = safeCover;
                  }
                }
              }
              break;
            }
          }
        }
      }
    } catch { /* optional */ }
    return record;
  }

  async function parseCbzMetadata(arrayBuffer, record) {
    if (typeof JSZip === 'undefined') return record;
    const zip = await JSZip.loadAsync(arrayBuffer);
    const comicInfoEntry = Object.values(zip.files).find(entry => !entry.dir && /(^|\/)ComicInfo\.xml$/i.test(entry.name));
    if (comicInfoEntry) {
      try {
        const xmlText = await comicInfoEntry.async('text');
        const readTag = (tag) => {
          const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(xmlText);
          return match ? match[1].trim() : '';
        };
        const ciTitle = readTag('Title');
        const ciWriter = readTag('Writer') || readTag('Author');
        const ciSeries = readTag('Series');
        const ciNumber = readTag('Number');
        const ciPublisher = readTag('Publisher');
        const ciSummary = readTag('Summary');
        const ciTags = [readTag('Tags'), readTag('Genre')]
          .filter(Boolean)
          .flatMap(val => val.split(/[,;]+/))
          .map(s => s.trim())
          .filter(Boolean);
        if (ciTitle) record.title = ciTitle;
        if (ciWriter) record.author = ciWriter;
        if (ciSummary) record.description = ciSummary.slice(0, 5000);
        if (ciSeries) record.series = ciSeries;
        if (ciNumber && Number.isFinite(Number(ciNumber))) record.seriesIndex = Number(ciNumber);
        if (ciPublisher) record.publisher = ciPublisher;
        record.metadata = {
          ...(record.metadata || {}),
          ...(ciSeries ? { series: ciSeries } : {}),
          ...(ciNumber && Number.isFinite(Number(ciNumber)) ? { seriesIndex: Number(ciNumber) } : {}),
          ...(ciPublisher ? { publisher: ciPublisher } : {}),
          ...(ciTags.length > 0 ? { tags: [...new Set(ciTags)].slice(0, 50) } : {}),
        };
      } catch (ciErr) {
        console.warn('ComicInfo.xml parsing failed:', ciErr);
      }
    }
    const images = Object.values(zip.files)
      .filter(entry => !entry.dir && BookFormat.IMAGE_EXT.includes(BookFormat.extensionOf(entry.name)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    record.pageCount = images.length;
    record.chapterCount = images.length || null;
    if (images.length) {
      try {
        const blob = await images[0].async('blob');
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, 420 / Math.max(bitmap.width, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
        canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
        const cbzCtx = canvas.getContext('2d');
        cbzCtx.fillStyle = '#FFFFFF';
        cbzCtx.fillRect(0, 0, canvas.width, canvas.height);
        cbzCtx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
        record.coverDataUrl = canvas.toDataURL('image/jpeg', 0.82);
      } catch (error) {
        console.warn('Comic cover render failed:', error);
      }
    }
    return record;
  }

  async function parseFbzMetadata(arrayBuffer, record) {
    if (typeof JSZip === 'undefined') return record;
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const fb2Entry = Object.values(zip.files).find(entry => !entry.dir && entry.name.toLowerCase().endsWith('.fb2'));
      if (fb2Entry) {
        const fb2Buffer = await fb2Entry.async('arraybuffer');
        return parseFb2Metadata(fb2Buffer, record);
      }
    } catch (e) {
      console.warn('FBZ metadata extraction failed:', e);
    }
    return record;
  }

  async function parseCbrMetadata(arrayBuffer, record) {
    if (typeof CbrAdapter !== 'undefined' && CbrAdapter.parseMetadata) {
      return await CbrAdapter.parseMetadata(arrayBuffer, record);
    }
    return record;
  }

  function parseMarkdownMetadata(arrayBuffer, record) {
    if (typeof MarkdownAdapter !== 'undefined' && MarkdownAdapter.parseMetadata) {
      return MarkdownAdapter.parseMetadata(arrayBuffer, record);
    }
    return parseTextMetadata(arrayBuffer, record);
  }

  function parseMobiMetadata(arrayBuffer, record) {
    if (typeof MobiAdapter !== 'undefined' && MobiAdapter.parseMetadata) {
      return MobiAdapter.parseMetadata(arrayBuffer, record);
    }
    return record;
  }

  function parseDocMetadata(arrayBuffer, record) {
    if (typeof DocAdapter !== 'undefined' && DocAdapter.parseMetadata) {
      return DocAdapter.parseMetadata(arrayBuffer, record);
    }
    return record;
  }

  function parseChmMetadata(arrayBuffer, record) {
    if (typeof ChmAdapter !== 'undefined' && ChmAdapter.parseMetadata) {
      return ChmAdapter.parseMetadata(arrayBuffer, record);
    }
    return record;
  }

  function parseDjvuMetadata(arrayBuffer, record) {
    if (typeof DjvuAdapter !== 'undefined' && DjvuAdapter.parseMetadata) {
      return DjvuAdapter.parseMetadata(arrayBuffer, record);
    }
    return record;
  }

  function parseTextMetadata(arrayBuffer, record) {
    const source = TextAdapter.decodeText(new Uint8Array(arrayBuffer));
    const lines = source.split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      // Project Gutenberg and similar plain-text releases open with licence
      // boilerplate; that is not the book's title.
      .filter(line => !/^(the project gutenberg|this ebook is for the use|start of (the|this) project|produced by|end of (the|this) project)/i.test(line))
      .slice(0, 8);
    if (lines.length && lines[0].length <= 120) {
      record.title = lines[0].replace(/^(title|book)\s*:\s*/i, '');
      if (lines[1] && lines[1].length <= 120) record.author = lines[1].replace(/^(author|by)\s*:?\s*/i, '');
    }
    return record;
  }

  async function parseDocxMetadata(arrayBuffer, record) {
    if (typeof JSZip === 'undefined') return record;
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const coreFile = zip.file('docProps/core.xml');
      if (coreFile) {
        const xml = await coreFile.async('text');
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const title = doc.querySelector('title')?.textContent?.trim();
        const creator = doc.querySelector('creator')?.textContent?.trim();
        const description = doc.querySelector('description')?.textContent?.trim();
        if (title) record.title = title;
        if (creator) record.author = creator;
        if (description) record.description = description.slice(0, 400);
      }
      // Count headings for chapter count
      const docFile = zip.file('word/document.xml');
      if (docFile) {
        const xml = await docFile.async('text');
        const headings = (xml.match(/<w:pStyle w:val="Heading/g) || []).length;
        record.chapterCount = headings || null;
      }
      // Read book title/author metadata; first-page preview is generated by CoverPreview
      // so transparent logos or watermarks in word/media are never mistaken for covers.
    } catch (e) {
      console.warn('DOCX metadata extraction failed:', e);
    }
    return record;
  }

  async function parseOdtMetadata(arrayBuffer, record) {
    if (typeof JSZip === 'undefined') return record;
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const metaFile = zip.file('meta.xml');
      if (metaFile) {
        const xml = await metaFile.async('text');
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const title = doc.querySelector('title')?.textContent?.trim();
        const creator = doc.querySelector('initial-creator,creator')?.textContent?.trim();
        const description = doc.querySelector('description')?.textContent?.trim();
        if (title) record.title = title;
        if (creator) record.author = creator;
        if (description) record.description = description.slice(0, 400);
      }
      // Count headings in content.xml
      const contentFile = zip.file('content.xml');
      if (contentFile) {
        const xml = await contentFile.async('text');
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        record.chapterCount = doc.querySelectorAll('h').length || null;
      }
    } catch (e) {
      console.warn('ODT metadata extraction failed:', e);
    }
    return record;
  }

  function parseRtfMetadata(arrayBuffer, record) {
    try {
      const raw = new TextDecoder('windows-1252', { fatal: false }).decode(new Uint8Array(arrayBuffer));
      // RTF stores the title inside {\info{\title ...}} groups
      const titleMatch = /\\title\s+([^\\{}]+)/i.exec(raw);
      const authorMatch = /\\author\s+([^\\{}]+)/i.exec(raw);
      if (titleMatch) record.title = titleMatch[1].trim().slice(0, 200);
      if (authorMatch) record.author = authorMatch[1].trim().slice(0, 200);
    } catch (e) {
      console.warn('RTF metadata extraction failed:', e);
    }
    return record;
  }

  async function parseEpubMetadata(arrayBuffer, fileName, fileSize, format) {
    const record = baseBookRecord(fileName, fileSize, arrayBuffer, format || BookFormat.FORMATS.epub);
    const tempBook = ePub(arrayBuffer);
    let title = fileName.replace(/\.epub$/i, '');
    let author = 'Unknown Author';
    let description = '';
    let coverDataUrl = null;
    let series = '';
    let seriesIndex;
    let opfSubjects = [];

    try {
      const meta = await tempBook.loaded.metadata;
      if (meta) {
        if (meta.title) title = meta.title;
        if (meta.creator) author = meta.creator;
        if (meta.description) description = meta.description;
      }

      // Read Calibre and EPUB 3 series & subject tags metadata from the already-open archive.
      try {
        const packageXml = await tempBook.load(tempBook.path.filename);
        const packageMetas = Array.from(packageXml.querySelectorAll('meta'));
        const calibreSeries = packageMetas.find(item => item.getAttribute('name')?.toLowerCase() === 'calibre:series');
        const collectionSeries = packageMetas.find(item => item.getAttribute('property') === 'belongs-to-collection');
        series = calibreSeries?.getAttribute('content') || collectionSeries?.textContent?.trim() || '';
        const calibreIndex = packageMetas.find(item => item.getAttribute('name')?.toLowerCase() === 'calibre:series_index')?.getAttribute('content');
        const groupPosition = packageMetas.find(item => item.getAttribute('property') === 'group-position')?.textContent?.trim();
        const rawIndex = calibreIndex ?? groupPosition;
        if (rawIndex != null && Number.isFinite(Number(rawIndex))) seriesIndex = Number(rawIndex);
        opfSubjects = Array.from(packageXml.querySelectorAll('subject'))
          .map(node => node.textContent?.trim() || '')
          .filter(Boolean);
      } catch (seriesError) {
        console.warn('EPUB series metadata unavailable:', seriesError);
      }

      // Extract cover image (fall back to OPF manifest inspection when epub.js returns null for prefixed <ns0:item> packages)
      try {
        const coverUrl = await tempBook.coverUrl();
        if (coverUrl) {
          coverDataUrl = await urlToDataUrl(coverUrl);
        }
        if (!coverDataUrl) {
          coverDataUrl = await extractEpubFallbackCover(arrayBuffer);
        }
      } catch (covErr) {
        console.warn('Cover extraction failed:', covErr);
      }
    } catch (e) {
      console.warn('Metadata load error, using defaults:', e);
    }

    let chapterCount = null;
    try {
      const navigation = await tempBook.loaded.navigation;
      const flatten = (items) => {
        let total = 0;
        for (const item of (items || [])) {
          total += 1;
          if (item.subitems?.length) total += flatten(item.subitems);
        }
        return total;
      };
      chapterCount = flatten(navigation?.toc) || null;
    } catch (_) {
      chapterCount = null;
    } finally {
      tempBook.destroy();
    }

    return {
      ...record,
      title,
      author,
      description,
      chapterCount,
      series,
      seriesIndex,
      metadata: {
        ...(record.metadata || {}),
        ...(series ? { series } : {}),
        ...(seriesIndex !== undefined ? { seriesIndex } : {}),
        ...(opfSubjects.length > 0 ? { tags: [...new Set(opfSubjects)].slice(0, 50) } : {}),
      },
      coverDataUrl
    };
  }

  async function extractEpubFallbackCover(arrayBuffer) {
    if (typeof JSZip === 'undefined' || !URL?.createObjectURL) return null;
    let objectUrl = null;
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const containerXml = await zip.file('META-INF/container.xml')?.async('text');
      const opfPath = containerXml?.match(/full-path\s*=\s*["']([^"']+)["']/i)?.[1] || 'OEBPS/content.opf';
      const rawOpf = await zip.file(opfPath)?.async('text');
      if (!rawOpf) return null;
      const opfXml = rawOpf.replace(/(<\/?)(?:[\w.-]+:)(package|metadata|manifest|item|spine|itemref|meta|guide|reference)(?=[\s/>])/gi, '$1$2');
      const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
      const manifest = [];
      for (const m of opfXml.matchAll(/<item\b([^>]+)\/?>/gi)) {
        const id = m[1].match(/\bid=["']([^"']+)["']/i)?.[1] || '';
        const href = m[1].match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
        const mt = m[1].match(/\bmedia-type=["']([^"']+)["']/i)?.[1] || '';
        const props = m[1].match(/\bproperties=["']([^"']+)["']/i)?.[1] || '';
        if (href) manifest.push({ id, href, mt, props });
      }
      const metaId = (
        opfXml.match(/<meta\b[^>]*\bname=["']cover["'][^>]*\bcontent=["']([^"']+)["']/i) ||
        opfXml.match(/<meta\b[^>]*\bcontent=["']([^"']+)["'][^>]*\bname=["']cover["']/i)
      )?.[1];
      const coverItem =
        (metaId && manifest.find(i => i.id === metaId)) ||
        manifest.find(i => i.props.toLowerCase().includes('cover-image')) ||
        manifest.find(i => i.id.toLowerCase().includes('cover') && (i.mt.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(i.href))) ||
        manifest.find(i => i.mt.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(i.href));
      if (!coverItem) return null;
      const rawPath = (coverItem.href.startsWith('/') ? coverItem.href.slice(1) : `${opfDir}${coverItem.href}`).replace(/\/\.\//g, '/');
      let entry = zip.file(rawPath);
      if (!entry) {
        const folded = decodeURIComponent(rawPath).toLowerCase();
        entry = Object.values(zip.files).find(f => !f.dir && (f.name.toLowerCase() === folded || f.name.toLowerCase().endsWith('/' + folded.split('/').pop())));
      }
      if (!entry) return null;
      const blob = await entry.async('blob');
      objectUrl = URL.createObjectURL(blob);
      return await urlToDataUrl(objectUrl);
    } catch {
      return null;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  function urlToDataUrl(url) {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 4000);

      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          if (!img.naturalWidth || !img.naturalHeight) {
            return resolve(null);
          }
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(null);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch (e) {
          console.warn('Canvas toDataURL failed:', e);
          resolve(null);
        }
      };
      img.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      };
      img.src = url;
    });
  }

  // Custom Glass Dropdown enhancement for library select controls
  function enhanceSelect(select) {
    if (typeof Utils !== 'undefined' && typeof Utils.enhanceSelect === 'function') {
      return Utils.enhanceSelect(select);
    }
  }

  // Search & Filter & Sort binding
  function bindSearchAndSort() {
    const searchInput = document.getElementById('lib-search-input');
    const clearBtn = document.getElementById('clear-search-btn');
    const filterSelect = document.getElementById('filter-select');
    const collectionSelect = document.getElementById('collection-select');
    const viewToggle = document.getElementById('view-toggle-btn');
    const sortWrap = document.getElementById('sort-menu-wrap');
    const sortMenuBtn = document.getElementById('sort-menu-btn');
    const sortPopover = document.getElementById('sort-popover');
    const sortDirectionBtn = document.getElementById('sort-direction-btn');
    const groupSeriesOpt = document.getElementById('sort-group-series-opt');

    enhanceSelect(filterSelect);
    enhanceSelect(collectionSelect);

    const setSortPopoverOpen = (open) => {
      if (!sortPopover || !sortMenuBtn) return;
      sortPopover.classList.toggle('hidden', !open);
      sortMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    if (searchInput) {
      searchInput.addEventListener('input', Utils.debounce((e) => {
        searchQuery = e.target.value.trim();
        renderLibraryUI();
      }, 150));
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        const wasSearching = Boolean(searchQuery);
        if (wasSearching) {
          if (searchInput) searchInput.value = '';
          searchQuery = '';
        } else {
          currentFilter = 'all';
          currentCollection = 'all';
          syncViewControls();
        }
        renderLibraryUI();
        if (wasSearching) searchInput?.focus();
      });
    }

    if (filterSelect) {
      filterSelect.addEventListener('change', (e) => {
        currentFilter = e.target.value;
        renderLibraryUI();
      });
    }

    collectionSelect?.addEventListener('change', event => {
      const value = event.target.value;
      if (value === '__new__') {
        event.target.value = currentCollection;
        collectionSelect._customDropdownSync?.();
        openCollectionModal();
        return;
      }
      currentCollection = value;
      renderLibraryUI();
    });

    if (viewToggle) {
      viewToggle.addEventListener('click', () => {
        setView({ view: isListView ? 'grid' : 'list' });
      });
    }

    sortMenuBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = sortPopover?.classList.contains('hidden');
      setSortPopoverOpen(Boolean(willOpen));
    });

    sortDirectionBtn?.addEventListener('click', () => {
      setView({ sortOrder: viewPrefs.sortOrder === 'asc' ? 'desc' : 'asc' });
    });

    groupSeriesOpt?.addEventListener('click', () => {
      setView({ groupBySeries: !viewPrefs.groupBySeries });
      setSortPopoverOpen(false);
    });

    sortPopover?.querySelectorAll('[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setView({ sortBy: btn.dataset.sort });
        setSortPopoverOpen(false);
      });
    });

    document.addEventListener('click', (e) => {
      if (sortWrap && !sortWrap.contains(e.target)) {
        setSortPopoverOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setSortPopoverOpen(false);
    });

    const collectionModal = document.getElementById('collection-modal');
    const collectionInput = document.getElementById('collection-name-input');
    const saveCollectionBtn = document.getElementById('save-collection-btn');
    const closeCollectionBtn = document.getElementById('close-collection-btn');
    const cancelCollectionBtn = document.getElementById('cancel-collection-btn');

    const closeCollectionModal = () => {
      collectionModal?.classList.add('hidden');
      if (collectionInput) collectionInput.value = '';
      clearCollectionError();
    };

    closeCollectionBtn?.addEventListener('click', closeCollectionModal);
    cancelCollectionBtn?.addEventListener('click', closeCollectionModal);
    collectionModal?.addEventListener('click', event => {
      if (event.target === collectionModal) closeCollectionModal();
    });
    saveCollectionBtn?.addEventListener('click', () => createCollection(closeCollectionModal));
    collectionInput?.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        createCollection(closeCollectionModal);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeCollectionModal();
      }
    });
  }

  function renderCollectionOptions() {
    const select = document.getElementById('collection-select');
    if (!select) return;
    select.replaceChildren(
      new Option('All collections', 'all'),
      new Option('+ New collection…', '__new__')
    );
    collections.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach(collection => {
      select.appendChild(new Option(collection.name, collection.id));
    });
    if (currentCollection !== 'all' && !collections.some(c => c.id === currentCollection)) {
      currentCollection = 'all';
    }
    select.value = currentCollection;
    select._customDropdownSync?.();
  }

  function clearCollectionError() {
    const error = document.getElementById('collection-name-error');
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }
  }

  function showCollectionError(message) {
    const error = document.getElementById('collection-name-error');
    if (error) {
      error.hidden = false;
      error.textContent = message;
    }
  }

  function openCollectionModal() {
    const modal = document.getElementById('collection-modal');
    const input = document.getElementById('collection-name-input');
    const titleEl = document.getElementById('collection-modal-title');
    const saveBtn = document.getElementById('save-collection-btn');
    if (!modal || !input) return;

    clearCollectionError();
    input.value = '';
    if (titleEl) titleEl.textContent = 'New collection';
    if (saveBtn) saveBtn.textContent = 'Create collection';
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  }

  function openAddToCollectionModal() {
    if (!activeContextBook) return;
    const modal = document.getElementById('add-to-collection-modal');
    const list = document.getElementById('add-to-collection-list');
    if (!modal || !list) return;

    // Populate collections
    list.innerHTML = '';
    if (collections.length === 0) {
      list.innerHTML = '<div class="add-to-collection-empty">No collections yet. Create one below.</div>';
    } else {
      collections.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach(collection => {
        const isIncluded = activeContextBook.collectionIds?.includes(collection.id);
        const item = document.createElement('label');
        item.className = 'add-to-collection-item';
        item.dataset.collectionId = collection.id;
        item.innerHTML = `
          <input type="checkbox" class="add-to-collection-checkbox" ${isIncluded ? 'checked' : ''}>
          <span class="add-to-collection-name">${Utils.escapeHTML(collection.name)}</span>
        `;
        const checkbox = item.querySelector('.add-to-collection-checkbox');
        checkbox?.addEventListener('change', async () => {
          const included = checkbox.checked;
          activeContextBook.collectionIds = await NoveraDB.setBookCollection(activeContextBook.id, collection.id, included);
          await loadAndRenderBooks();
        });
        list.appendChild(item);
      });
    }

    const closeModal = () => {
      modal.classList.add('hidden');
    };

    // Close handlers
    modal.querySelector('#close-add-to-collection-btn')?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    // New collection button opens the create modal
    modal.querySelector('#add-to-collection-new-btn')?.addEventListener('click', () => {
      closeModal();
      openCollectionModal();
    });

    modal.classList.remove('hidden');
  }

  async function createCollection(closeModal) {
    const input = document.getElementById('collection-name-input');
    const trimmed = input?.value.trim() || '';
    if (!trimmed) {
      showCollectionError('Enter a collection name.');
      input?.focus();
      return;
    }

    if (collections.some(collection => collection.name.toLowerCase() === trimmed.toLowerCase())) {
      showCollectionError('A collection with that name already exists.');
      input?.focus();
      input?.select();
      return;
    }

    const saveButton = document.getElementById('save-collection-btn');
    if (saveButton) saveButton.disabled = true;

    try {
      const collection = {
        id: Utils.generateId(),
        name: trimmed,
        dateCreated: Date.now()
      };
      await NoveraDB.saveCollection(collection);
      collections.push(collection);
      renderCollectionOptions();
      currentCollection = collection.id;
      const select = document.getElementById('collection-select');
      if (select) {
        select.value = currentCollection;
        select._customDropdownSync?.();
      }
      renderLibraryUI();
      closeModal?.();
    } catch (error) {
      console.error('Collection creation failed:', error);
      showCollectionError('Could not create the collection. Please try again.');
    } finally {
      if (saveButton) saveButton.disabled = false;
    }
  }

  /**
   * Checks every managed book against the file that backs it.
   *
   * This is strictly a read: it compares the recorded size and fingerprint with
   * what is actually on disk and reports the difference. Nothing is written,
   * moved or deleted, and no availability flag is changed, so running a check
   * can never make a problem worse. Recording the outcome is a separate,
   * explicit step the user takes afterwards.
   *
   * onProgress is called with { done, total, title } so a long check on a large
   * library can show real progress rather than an indefinite spinner.
   */
  async function runIntegrityCheck(onProgress) {
    if (!window.noveraDesktop?.inspectManagedBook || !window.noveraDesktop?.listManagedBooks) {
      return { supported: false };
    }

    const report = (current) => { try { onProgress?.(current); } catch { /* reporting must never fail the check */ } };

    const books = await NoveraDB.getAllBooks();
    const storedIds = new Set(await window.noveraDesktop.listManagedBooks());

    const healthy = [];
    const missingFile = [];
    const damaged = [];
    const unreadable = [];
    const needsMigration = [];
    const noFile = [];

    let done = 0;
    for (const book of books) {
      const title = book.title || 'Untitled';
      report({ done, total: books.length, title });
      done += 1;

      // A record with no managed identity. Two very different situations land
      // here and they must not be conflated: a book restored from a backup
      // never had a file, while a legacy record still has its bytes and is
      // perfectly readable.
      if (!book.storageId) {
        if (book.availability === 'needs-file') {
          noFile.push(summarizeBook(book));
        } else {
          needsMigration.push(summarizeBook(book));
        }
        continue;
      }

      let info;
      try {
        info = await window.noveraDesktop.inspectManagedBook(book.storageId);
      } catch (error) {
        unreadable.push({ ...summarizeBook(book), detail: error?.message || 'Could not read the file' });
        continue;
      }

      if (!info?.exists) {
        missingFile.push(summarizeBook(book));
        continue;
      }

      // A size mismatch is detected without trusting the hash, which is the
      // cheap and unambiguous signal for a truncated file.
      if (Number.isFinite(Number(book.fileSize)) && Number(info.size) !== Number(book.fileSize)) {
        damaged.push({ ...summarizeBook(book), detail: `Expected ${book.fileSize} bytes, found ${info.size}` });
        continue;
      }

      if (book.fingerprint && info.fingerprint && info.fingerprint !== String(book.fingerprint).toLowerCase()) {
        damaged.push({ ...summarizeBook(book), detail: 'File contents do not match the original book' });
        continue;
      }

      healthy.push(summarizeBook(book));
    }

    const orphans = [...storedIds].filter(storageId => !books.some(book => book.storageId === storageId));

    report({ done: books.length, total: books.length, title: 'Finishing' });

    return {
      supported: true,
      total: books.length,
      healthy,
      missingFile,
      damaged,
      unreadable,
      needsMigration,
      noFile,
      orphans,
      // A record that never had a file is not corruption, so it is excluded
      // from the issue count: it is expected to be in this state.
      issues: missingFile.length + damaged.length + unreadable.length,
      checkedAt: Date.now()
    };
  }

  function summarizeBook(book) {
    return {
      id: book.id,
      title: book.title || 'Untitled',
      author: book.author || 'Unknown',
      format: book.format || 'epub',
      storageId: book.storageId || null,
      availability: book.availability || null
    };
  }

  /**
   * Records the outcome of an integrity check on the book records.
   *
   * Only the availability marker changes: a book whose file is absent or damaged
   * is marked so the library can show it, and one that is healthy again has the
   * marker cleared. No book or file is ever deleted here.
   */
  async function applyIntegrityReport(report) {
    if (!report?.supported) return { updated: 0 };
    let updated = 0;

    const mark = async (entries, availability) => {
      for (const entry of entries) {
        await NoveraDB.updateAvailability(entry.id, availability);
        const book = allBooks.find(item => item.id === entry.id);
        if (book) book.availability = availability;
        updated += 1;
      }
    };

    await mark(report.missingFile, 'unavailable');
    await mark(report.damaged, 'unavailable');
    await mark(report.unreadable, 'unavailable');
    await mark(report.healthy, 'available');

    if (updated) renderLibraryUI();
    return { updated };
  }

  /**
   * Repairs what can genuinely be repaired.
   *
   * A damaged or missing file is not something the application can invent: if
   * the bytes are gone, only re-importing the book can restore it. What repair
   * can do honestly is clear a stale unavailable marker once the file is
   * confirmed present and correct again. Anything else is reported as needing
   * the original file rather than being claimed as fixed.
   */
  async function repairLibrary(report) {
    if (!report?.supported) return { repaired: 0, notRepairable: 0 };

    let repaired = 0;
    let notRepairable = 0;

    // Nothing can be fabricated, so these are reported as needing the original
    // file instead of being silently counted as fixed.
    for (const entry of report.missingFile) notRepairable += 1;
    for (const entry of report.damaged) notRepairable += 1;
    for (const entry of report.unreadable) notRepairable += 1;

    // A book marked unavailable whose file is verifiably intact can be brought
    // back without touching the file at all.
    for (const entry of report.healthy) {
      const book = allBooks.find(item => item.id === entry.id);
      if (!book) continue;
      if (book.availability === 'unavailable') {
        await NoveraDB.updateAvailability(entry.id, 'available');
        book.availability = 'available';
        repaired += 1;
      }
    }

    renderLibraryUI();
    return { repaired, notRepairable };
  }

  /**
   * Removes managed files that no book record refers to.
   *
   * The referenced list is recomputed immediately before deleting so a library
   * that changed since the preview cannot cause the wrong file to be removed,
   * and the main process independently refuses to delete anything still
   * referenced. Callers must obtain confirmation from the user first.
   */
  async function cleanupOrphans(previewIds) {
    if (!window.noveraDesktop?.deleteOrphanFiles) return { removed: [], skipped: [] };

    const books = await NoveraDB.getAllBooks();
    const referencedIds = books.map(book => book.storageId).filter(Boolean);
    const requested = Array.isArray(previewIds) && previewIds.length
      ? previewIds.filter(storageId => !referencedIds.includes(storageId))
      : [];

    if (requested.length === 0) return { removed: [], skipped: [] };
    return window.noveraDesktop.deleteOrphanFiles(requested, referencedIds);
  }

  /**
   * Storage figures for the Storage & Data section. Every number is measured
   * from the live database and the real managed files on disk, so the figures
   * describe what is actually stored rather than a cached guess. Anything that
   * cannot be measured is reported as null and shown as unknown.
   */
  async function getBookStats() {
    const books = await NoveraDB.getAllBooks();
    const byFormat = {};
    let recordedBytes = 0;
    let bytesKnown = true;

    for (const book of books) {
      const format = book.format || 'epub';
      byFormat[format] = (byFormat[format] || 0) + 1;
      if (Number.isFinite(Number(book.fileSize))) recordedBytes += Number(book.fileSize);
      else bytesKnown = false;
    }

    const annotationList = await NoveraDB.getAllAnnotations();

    let managedFiles = null;
    let actualBytes = null;
    if (window.noveraDesktop?.listManagedBooks) {
      try {
        const storedIds = await window.noveraDesktop.listManagedBooks();
        managedFiles = storedIds.length;

        // Real disk usage, measured rather than assumed. It can differ from the
        // sum of recorded sizes when a file is missing or a legacy record has no
        // size, which is exactly the kind of difference worth surfacing.
        if (window.noveraDesktop.inspectManagedBook) {
          let total = 0;
          let measuredAll = true;
          for (const storageId of storedIds) {
            try {
              const info = await window.noveraDesktop.inspectManagedBook(storageId);
              if (info?.exists) total += Number(info.size) || 0;
              else measuredAll = false;
            } catch {
              measuredAll = false;
            }
          }
          actualBytes = measuredAll ? total : null;
        }
      } catch {
        managedFiles = null;
      }
    }

    let storageLocation = null;
    if (window.noveraDesktop?.getStoragePath) {
      try {
        storageLocation = await window.noveraDesktop.getStoragePath();
      } catch {
        storageLocation = null;
      }
    }

    return {
      books: books.length,
      byFormat,
      annotations: annotationList.length,
      collections: (await NoveraDB.getCollections()).length,
      recordedBytes: bytesKnown ? recordedBytes : null,
      actualBytes,
      managedFiles,
      storageLocation,
      pendingAvailability: books.filter(book => book.availability === 'unavailable').length
    };
  }

  /**
   * Removes every book, its managed file and its annotations. Uses the same
   * delete path as removing a single book so favourites, collections and the
   * database schema are handled by the existing code rather than a second
   * implementation.
   */
  async function deleteAllBooks() {
    const books = await NoveraDB.getAllBooks();
    let removed = 0;
    let failed = 0;

    for (const book of books) {
      try {
        if (book.storageId && window.noveraDesktop?.deleteBookFromStorage) {
          await window.noveraDesktop.deleteBookFromStorage(book.storageId);
        }
        await NoveraDB.deleteBook(book.id);
        removed += 1;
      } catch (error) {
        console.error('Failed to remove book during library reset:', error);
        failed += 1;
      }
    }

    await loadAndRenderBooks();
    return { removed, failed };
  }

  function downloadText(filename, content, type = 'application/json') {    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const BACKUP_FORMAT = 'LIRUNE_METADATA_BACKUP';
  const BACKUP_VERSION = 1;
  const OFFLINE_BUNDLE_FORMAT = 'LIRUNE_OFFLINE_BUNDLE';
  const OFFLINE_BUNDLE_MAX_BYTES = 512 * 1024 * 1024;

  /**
   * Preferences that are worth carrying between installations.
   *
   * This is an explicit list rather than a dump of the preference store,
   * because the store is also where anything operational may end up. Only
   * display and reading preferences travel; nothing that could identify the
   * machine, the user or a session is included.
   */
  const BACKUP_PREFERENCE_KEYS = [
    'appTheme',
    'readerTheme',
    'accentColor',
    'readerSettings',
    'libraryView',
    'appPrefs',
    'readingProfiles',
    'accessibility',
    'bookOverrides',
    'savedVocabulary'
  ];

  /** Keys that must never be written into an export, whatever the store holds. */
  const BACKUP_FORBIDDEN_KEY_PATTERN = /(pass|secret|token|key|credential|auth|cookie|session|license|email|user)/i;

  /**
   * Book fields that belong in a backup. The book file itself is deliberately
   * excluded: a backup is meant to be small and safe to keep, and the file is
   * already in the library's managed storage. The fingerprint is kept because
   * it is what makes duplicate detection work on restore.
   */
  function bookForBackup(book) {
    const metadata = {};
    for (const key of ['series', 'seriesIndex', 'publisher', 'language', 'isbn', 'tags']) {
      const value = book.metadata?.[key] ?? book[key];
      if (typeof value === 'string' || (key === 'seriesIndex' && value !== null && value !== '' && Number.isFinite(Number(value)))) metadata[key] = value;
      else if (key === 'tags' && Array.isArray(value)) metadata.tags = value.filter(tag => typeof tag === 'string').slice(0, 100);
    }
    const overridesHelper = typeof MetadataOverrides !== 'undefined' ? MetadataOverrides : (typeof require === 'function' ? require('../shared/metadataOverrides.js') : null);
    const sanitizedOverrides = overridesHelper ? overridesHelper.readBookOverrideMap(book) : {};
    const isMetadataEdited = Boolean(book.isMetadataEdited || book.metadata?.isMetadataEdited || Object.keys(sanitizedOverrides).length > 0);
    if (isMetadataEdited) {
      metadata.isMetadataEdited = true;
      metadata.metadataOverrides = sanitizedOverrides;
    }
    return {
      id: book.id,
      title: book.title || 'Untitled',
      author: book.author || '',
      description: book.description || '',
      format: book.format || 'epub',
      originalName: book.originalName || '',
      fileSize: Number.isFinite(Number(book.fileSize)) ? Number(book.fileSize) : null,
      fingerprint: book.fingerprint || null,
      storageId: book.storageId || null,
      schemaVersion: book.schemaVersion || null,
      chapterCount: Number.isFinite(Number(book.chapterCount)) ? Number(book.chapterCount) : null,
      coverDataUrl: book.coverDataUrl || null,
      favorite: Boolean(book.favorite),
      collectionIds: Array.isArray(book.collectionIds) ? [...book.collectionIds] : [],
      dateAdded: book.dateAdded || null,
      lastReadDate: book.lastReadDate || null,
      finishedAt: book.finishedAt || null,
      currentCfi: book.currentCfi || null,
      progressPercent: Number(book.progressPercent) || 0,
      currentChapter: book.currentChapter || '',
      series: book.series || metadata.series || '',
      seriesIndex: book.seriesIndex ?? metadata.seriesIndex ?? null,
      publisher: book.publisher || metadata.publisher || '',
      ...(isMetadataEdited ? { isMetadataEdited: true, metadataOverrides: sanitizedOverrides } : {}),
      metadata,
      availability: book.availability || 'available'
    };
  }

  function annotationForBackup(annotation) {
    return {
      id: annotation.id,
      bookId: annotation.bookId,
      type: annotation.type,
      text: annotation.text || '',
      note: annotation.note || '',
      chapter: annotation.chapter || '',
      cfi: annotation.cfi || null,
      page: annotation.page ?? null,
      dateAdded: annotation.dateAdded || null,
      color: annotation.color || null
    };
  }

  function collectionForBackup(collection) {
    return {
      id: collection.id,
      name: collection.name,
      description: collection.description || '',
      color: typeof collection.color === 'string' ? collection.color : null,
      dateCreated: collection.dateCreated || null
    };
  }

  /**
   * Builds the backup document without writing it anywhere.
   *
   * Returning the object as well as downloading it means the exact bytes that
   * leave the application can be inspected, and lets the caller report how much
   * data a backup contains.
   */
  async function createMetadataBackup() {
    const [books, annotations, collections] = await Promise.all([
      NoveraDB.getAllBooks(),
      NoveraDB.getAllAnnotations(),
      NoveraDB.getCollections()
    ]);

    const preferences = {};
    for (const key of BACKUP_PREFERENCE_KEYS) {
      if (BACKUP_FORBIDDEN_KEY_PATTERN.test(key)) continue;
      const value = await NoveraDB.getPref(key, undefined);
      if (value !== undefined) preferences[key] = value;
    }

    const document = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      generator: 'Lirune Reader',
      contents: ['books', 'annotations', 'collections', 'preferences'],
      books: books.map(bookForBackup),
      annotations: annotations.map(annotationForBackup),
      collections: collections.map(collectionForBackup),
      preferences,
      savedWords: Array.isArray(preferences.savedVocabulary) ? preferences.savedVocabulary : []
    };

    return { document, bytes: new Blob([JSON.stringify(document, null, 2)]).size };
  }

  async function backupMetadata() {
    try {
      const { document, bytes } = await createMetadataBackup();
      downloadText(
        `lirune-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(document, null, 2)
      );
      Utils.toast(`Backup exported — ${document.books.length} books, ${(bytes / 1024).toFixed(1)} KB`, 'success');
      return document;
    } catch (error) {
      console.error('Metadata backup failed:', error);
      Utils.toast('Could not create a metadata backup', 'error');
      return null;
    }
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function dataUrlToBase64(value) {
    const match = typeof value === 'string' && value.match(/^data:(font\/[a-z0-9.+-]+|application\/(?:octet-stream|x-font-[a-z0-9.+-]+));base64,([a-z0-9+/]+=*)$/i);
    return match ? match[2] : null;
  }

  function base64ByteLength(value) {
    const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor(value.length * 3 / 4) - padding);
  }

  async function backupArchive() {
    try {
      if (typeof JSZip === 'undefined') throw new Error('ZIP support is unavailable in this build.');
      const { document: metadata } = await createMetadataBackup();
      const zip = new JSZip();
      const bundle = { format: OFFLINE_BUNDLE_FORMAT, version: 1, createdAt: new Date().toISOString(), metadata, bookFiles: [], fontFiles: [] };
      let totalBytes = 0;
      const supportedExtensions = new Set(BookFormat.importExtensions());
      const desktop = window.noveraDesktop || window.liruneDesktop;
      for (let index = 0; index < metadata.books.length; index++) {
        const book = metadata.books[index];
        const ext = (String(book.originalName || '').match(/\.([a-z0-9]{1,12})$/i)?.[1] || book.format || '').toLowerCase();
        if (!desktop?.readManagedBook || !book.storageId || !supportedExtensions.has(ext)) {
          book.availability = 'needs-file';
          continue;
        }
        const data = await desktop.readManagedBook(book.storageId, book.fingerprint, book.fileSize);
        const bytes = data?.byteLength ?? 0;
        totalBytes += bytes;
        if (!bytes || totalBytes > OFFLINE_BUNDLE_MAX_BYTES) throw new Error('Available book files exceed the 512 MB portable backup limit.');
        const entry = `books/${String(index).padStart(6, '0')}.${ext}`;
        zip.file(entry, data, { compression: 'STORE' });
        book.originalName ||= `book.${ext}`;
        bundle.bookFiles.push({ bookId: book.id, entry, originalName: book.originalName, size: bytes, fingerprint: book.fingerprint || null });
        book.availability = 'available';
      }

      const fonts = await NoveraDB.getPref('customFonts', []);
      if (Array.isArray(fonts)) {
        for (const font of fonts.slice(0, 12)) {
          const base64 = dataUrlToBase64(font?.dataUrl);
          const ext = font?.format === 'woff2' ? 'woff2' : font?.format === 'opentype' ? 'otf' : 'ttf';
          if (!base64 || !/^LiruneFont_[a-f0-9]{32}$/.test(font.family || '') || base64ByteLength(base64) > 8 * 1024 * 1024) continue;
          const entry = `fonts/${String(bundle.fontFiles.length).padStart(2, '0')}.${ext}`;
          zip.file(entry, base64, { base64: true, compression: 'STORE' });
          const size = base64ByteLength(base64);
          totalBytes += size;
          if (totalBytes > OFFLINE_BUNDLE_MAX_BYTES) throw new Error('Books and custom fonts exceed the 512 MB portable backup limit.');
          bundle.fontFiles.push({ id: font.id, name: String(font.name || 'Imported font').slice(0, 60), family: font.family, format: font.format, entry, size });
        }
      }

      zip.file('manifest.json', JSON.stringify(bundle, null, 2));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true });
      downloadBlob(`lirune-full-backup-${new Date().toISOString().slice(0, 10)}.zip`, blob);
      Utils.toast(`Full backup exported — ${bundle.bookFiles.length} book files, ${bundle.fontFiles.length} fonts`, 'success');
      return bundle;
    } catch (error) {
      console.error('Portable backup failed:', error);
      Utils.toast(error?.message || 'Could not create a full portable backup', 'error', 6000);
      return null;
    }
  }

  async function exportAnnotations() {
    try {
      const [annotations, books] = await Promise.all([NoveraDB.getAllAnnotations(), NoveraDB.getAllBooks()]);
      const booksById = new Map(books.map(book => [book.id, book]));
      const markdown = annotations.map(annotation => {
        const book = booksById.get(annotation.bookId) || {};
        return `## ${book.title || 'Untitled'}\n\n- Author: ${book.author || 'Unknown'}\n- Type: ${annotation.type}\n- Chapter: ${annotation.chapter || 'Unknown'}\n- Date: ${new Date(annotation.dateAdded || Date.now()).toLocaleString()}\n\n> ${annotation.text || ''}\n\n${annotation.note ? `Note: ${annotation.note}\n` : ''}`;
      }).join('\n');
      downloadText(`lirune-annotations-${new Date().toISOString().slice(0, 10)}.md`, markdown, 'text/markdown');
      Utils.toast('Annotations exported as Markdown', 'success');
    } catch (error) {
      console.error('Annotation export failed:', error);
      Utils.toast('Could not export annotations', 'error');
    }
  }

  /**
   * Reads and validates a backup file without changing anything.
   *
   * Restoring is a two-step action on purpose: the user sees exactly what a
   * backup contains and how it would affect the current library before
   * anything is written. A file that is not a Lirune backup, or whose version
   * this build does not understand, is rejected here rather than being applied
   * and discovered to be wrong afterwards.
   */
  async function inspectBackupFile(file) {
    if (!file) return { ok: false, error: 'No file was selected.' };
    if (/\.zip$/i.test(file.name || '')) return inspectOfflineBundle(file);
    if (file.size > 15 * 1024 * 1024) {
      return { ok: false, error: 'Backup file exceeds maximum allowed size (15 MB).' };
    }

    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch (error) {
      return { ok: false, error: 'This file is not valid JSON and cannot be a Lirune backup.' };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'This file does not contain a Lirune backup.' };
    }
    if (parsed.format !== BACKUP_FORMAT) {
      if (parsed.format === 'NOVERA_METADATA_BACKUP') {
        return { ok: false, error: 'This is a backup from an older version of the app and cannot be restored safely.' };
      }
      return { ok: false, error: 'This file is not a Lirune backup.' };
    }
    if (parsed.version !== BACKUP_VERSION) {
      if (Number(parsed.version) > BACKUP_VERSION) {
        return { ok: false, error: `This backup was made by a newer version of the app (format ${parsed.version}). Update Lirune Reader before restoring it.` };
      }
      return { ok: false, error: `Unsupported backup format version ${parsed.version}.` };
    }

    if (!Array.isArray(parsed.books) || !Array.isArray(parsed.annotations)) {
      return { ok: false, error: 'This backup is missing its books or annotations and cannot be restored.' };
    }

    if (parsed.books.length > 10000 || parsed.annotations.length > 50000 || (parsed.collections || []).length > 1000) {
      return { ok: false, error: 'Backup exceeds maximum allowed record count.' };
    }

    const existing = await NoveraDB.getAllBooks();
    const existingByFingerprint = new Map();
    const existingIds = new Set();
    for (const book of existing) {
      existingIds.add(book.id);
      if (book.fingerprint) existingByFingerprint.set(String(book.fingerprint).toLowerCase(), book);
    }

    let newBooks = 0;
    let alreadyPresent = 0;
    let withProgress = 0;
    for (const book of parsed.books) {
      if (!book || typeof book !== 'object' || !book.id) {
        alreadyPresent += 1;
        continue;
      }
      if (book.fingerprint && existingByFingerprint.has(String(book.fingerprint).toLowerCase())) {
        alreadyPresent += 1;
        continue;
      }
      if (existingIds.has(book.id)) {
        alreadyPresent += 1;
        continue;
      }
      newBooks += 1;
      if (Number(book.progressPercent) > 0 || book.currentCfi) withProgress += 1;
    }

    const existingAnnotationIds = new Set((await NoveraDB.getAllAnnotations()).map(a => a.id));
    const newAnnotations = parsed.annotations.filter(a => a && a.id && !existingAnnotationIds.has(a.id)).length;
    const existingCollectionIds = new Set((await NoveraDB.getCollections()).map(c => c.id));
    const newCollections = (parsed.collections || []).filter(c => c && c.id && !existingCollectionIds.has(c.id)).length;

    return {
      ok: true,
      document: parsed,
      summary: {
        books: parsed.books.length,
        newBooks,
        alreadyPresent,
        withProgress,
        annotations: parsed.annotations.length,
        newAnnotations,
        collections: (parsed.collections || []).length,
        newCollections,
        preferences: Object.keys(parsed.preferences || {}).length
      }
    };
  }

  function sanitizeRestoredBookRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 128) : null;
    if (!id) return null;

    const title = typeof raw.title === 'string' ? raw.title.slice(0, 1000) : 'Untitled';
    const author = typeof raw.author === 'string' ? raw.author.slice(0, 500) : 'Unknown Author';
    const description = typeof raw.description === 'string' ? raw.description.slice(0, 5000) : '';
    const format = typeof raw.format === 'string' && BookFormat.FORMATS[raw.format.toLowerCase()] ? raw.format.toLowerCase() : 'epub';
    const originalName = typeof raw.originalName === 'string' ? raw.originalName.slice(0, 500) : '';
    const fileSize = Number.isFinite(Number(raw.fileSize)) && Number(raw.fileSize) >= 0 ? Number(raw.fileSize) : null;
    const fingerprint = typeof raw.fingerprint === 'string' && /^[a-f0-9]{64}$/i.test(raw.fingerprint) ? raw.fingerprint.toLowerCase() : null;
    const storageId = typeof raw.storageId === 'string' && /^[a-f0-9-]{16,80}\.[a-z0-9]+$/i.test(raw.storageId) ? raw.storageId : null;
    const chapterCount = Number.isInteger(Number(raw.chapterCount)) && Number(raw.chapterCount) > 0 ? Number(raw.chapterCount) : null;

    // Validate cover data URL strictly
    const coverDataUrl = Utils.sanitizeCoverUrl ? Utils.sanitizeCoverUrl(raw.coverDataUrl) : null;
    const favorite = Boolean(raw.favorite);
    const collectionIds = Array.isArray(raw.collectionIds) ? raw.collectionIds.filter(cid => typeof cid === 'string' && cid.length <= 128).slice(0, 100) : [];
    const dateAdded = Number.isFinite(Number(raw.dateAdded)) ? Number(raw.dateAdded) : Date.now();
    const lastReadDate = Number.isFinite(Number(raw.lastReadDate)) ? Number(raw.lastReadDate) : null;
    const currentCfi = typeof raw.currentCfi === 'string' ? raw.currentCfi.slice(0, 1000) : null;
    const rawProgress = Number(raw.progressPercent);
    const progressPercent = Number.isFinite(rawProgress) ? Math.max(0, Math.min(100, Math.round(rawProgress))) : 0;
    const currentChapter = typeof raw.currentChapter === 'string' ? raw.currentChapter.slice(0, 500) : '';
    const metadata = {};
    if (raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)) {
      for (const key of ['series', 'seriesIndex', 'publisher', 'language', 'isbn', 'tags']) {
        const value = raw.metadata[key];
        if (typeof value === 'string') metadata[key] = value.slice(0, 500);
        else if (key === 'seriesIndex' && value !== null && value !== '' && Number.isFinite(Number(value))) metadata[key] = Number(value);
        else if (key === 'tags' && Array.isArray(value)) metadata.tags = value.filter(tag => typeof tag === 'string').slice(0, 100).map(tag => tag.slice(0, 100));
      }
    }
    const overridesHelper = typeof MetadataOverrides !== 'undefined' ? MetadataOverrides : (typeof require === 'function' ? require('../shared/metadataOverrides.js') : null);
    const sanitizedOverrides = overridesHelper ? overridesHelper.readBookOverrideMap(raw) : {};
    const isMetadataEdited = Boolean(raw.isMetadataEdited || raw.metadata?.isMetadataEdited || Object.keys(sanitizedOverrides).length > 0);
    if (isMetadataEdited) {
      metadata.isMetadataEdited = true;
      metadata.metadataOverrides = sanitizedOverrides;
    }

    return {
      id,
      title,
      author,
      description,
      format,
      originalName,
      fileSize,
      fingerprint,
      storageId,
      chapterCount,
      coverDataUrl,
      favorite,
      collectionIds,
      dateAdded,
      lastReadDate,
      finishedAt: Number.isFinite(Number(raw.finishedAt)) ? Number(raw.finishedAt) : null,
      currentCfi,
      progressPercent,
      currentChapter,
      series: typeof raw.series === 'string' ? raw.series.slice(0, 500) : metadata.series || '',
      seriesIndex: raw.seriesIndex !== null && raw.seriesIndex !== '' && Number.isFinite(Number(raw.seriesIndex)) ? Number(raw.seriesIndex) : metadata.seriesIndex,
      publisher: typeof raw.publisher === 'string' ? raw.publisher.slice(0, 500) : metadata.publisher || '',
      ...(isMetadataEdited ? { isMetadataEdited: true, metadataOverrides: sanitizedOverrides } : {}),
      metadata,
      availability: raw._bundleFileRestored === true && storageId ? 'available' : (raw.availability === 'unavailable' ? 'unavailable' : 'needs-file')
    };
  }

  function sanitizeRestoredAnnotationRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 128) : null;
    const bookId = typeof raw.bookId === 'string' && raw.bookId.trim() ? raw.bookId.trim().slice(0, 128) : null;
    if (!id || !bookId) return null;

    const validTypes = ['highlight', 'note', 'bookmark'];
    const type = validTypes.includes(raw.type) ? raw.type : 'note';

    return {
      id,
      bookId,
      type,
      text: typeof raw.text === 'string' ? raw.text.slice(0, 10000) : '',
      note: typeof raw.note === 'string' ? raw.note.slice(0, 10000) : '',
      chapter: typeof raw.chapter === 'string' ? raw.chapter.slice(0, 500) : '',
      cfi: typeof raw.cfi === 'string' ? raw.cfi.slice(0, 1000) : null,
      page: Number.isFinite(Number(raw.page)) ? Number(raw.page) : null,
      dateAdded: Number.isFinite(Number(raw.dateAdded)) ? Number(raw.dateAdded) : Date.now(),
      color: typeof raw.color === 'string' ? raw.color.slice(0, 50) : null
    };
  }

  function sanitizeRestoredCollectionRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 128) : null;
    const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : null;
    if (!id || !name) return null;

    return {
      id,
      name,
      description: typeof raw.description === 'string' ? raw.description.slice(0, 500) : '',
      color: typeof raw.color === 'string' && /^#[\da-f]{6}$/i.test(raw.color) ? raw.color : '#7B88A8',
      dateCreated: Number.isFinite(Number(raw.dateCreated)) ? Number(raw.dateCreated) : Date.now()
    };
  }

  async function applyBackup(inspection, { includePreferences = false } = {}) {
    if (!inspection?.ok) return { ok: false, error: 'The backup was not validated.' };
    const document = inspection.document;

    const existing = await NoveraDB.getAllBooks();
    const existingFingerprints = new Set(
      existing.map(book => book.fingerprint).filter(Boolean).map(value => String(value).toLowerCase())
    );
    const existingIds = new Set(existing.map(book => book.id));

    let booksAdded = 0;
    let booksSkipped = 0;
    const importedIds = new Set();

    for (const rawBook of document.books) {
      const sanitized = sanitizeRestoredBookRecord(rawBook);
      if (!sanitized) {
        booksSkipped += 1;
        continue;
      }
      const fingerprint = sanitized.fingerprint ? String(sanitized.fingerprint).toLowerCase() : null;
      if (existingIds.has(sanitized.id) || (fingerprint && existingFingerprints.has(fingerprint))) {
        booksSkipped += 1;
        continue;
      }

      await NoveraDB.saveBook(sanitized);
      importedIds.add(sanitized.id);
      if (fingerprint) existingFingerprints.add(fingerprint);
      existingIds.add(sanitized.id);
      booksAdded += 1;
    }

    let annotationsAdded = 0;
    for (const rawAnnotation of document.annotations || []) {
      const sanitized = sanitizeRestoredAnnotationRecord(rawAnnotation);
      if (!sanitized) continue;
      if (!importedIds.has(sanitized.bookId) && !existingIds.has(sanitized.bookId)) continue;
      await NoveraDB.saveAnnotation(sanitized);
      annotationsAdded += 1;
    }

    let collectionsAdded = 0;
    for (const rawCollection of document.collections || []) {
      const sanitized = sanitizeRestoredCollectionRecord(rawCollection);
      if (!sanitized) continue;
      await NoveraDB.saveCollection(sanitized);
      collectionsAdded += 1;
    }

    let preferencesApplied = 0;
    if (Array.isArray(document.savedWords)) {
      const savedVocabulary = document.savedWords.filter(item => item && typeof item.word === 'string' && typeof item.definition === 'string')
        .slice(0, 2000)
        .map(item => ({
          id: typeof item.id === 'string' ? item.id.slice(0, 128) : Utils.generateId(),
          word: item.word.slice(0, 200),
          definition: item.definition.slice(0, 10000),
          context: typeof item.context === 'string' ? item.context.slice(0, 2000) : '',
          bookId: typeof item.bookId === 'string' ? item.bookId.slice(0, 128) : null,
          bookTitle: typeof item.bookTitle === 'string' ? item.bookTitle.slice(0, 1000) : '',
          dateCreated: Number.isFinite(Number(item.dateCreated)) ? Number(item.dateCreated) : Date.now()
        }));
      await NoveraDB.setPref('savedVocabulary', savedVocabulary);
    }
    if (includePreferences) {
      for (const [key, value] of Object.entries(document.preferences || {})) {
        if (!BACKUP_PREFERENCE_KEYS.includes(key)) continue;
        if (BACKUP_FORBIDDEN_KEY_PATTERN.test(key)) continue;
        await NoveraDB.setPref(key, value);
        preferencesApplied += 1;
      }
    }

    await loadAndRenderBooks();
    return { ok: true, booksAdded, booksSkipped, annotationsAdded, collectionsAdded, preferencesApplied };
  }

  function getZipSafetyHelper() {
    if (typeof ZipSafety !== 'undefined') return ZipSafety;
    if (typeof require === 'function') return require('../shared/zipSafety');
    return null;
  }

  function inspectOfflineBundleZip(zip, bundle, entrySizes) {
    const entries = Object.entries(zip.files).filter(([, entry]) => !entry.dir);
    if (entries.length > 10002) throw new Error('Portable backup contains too many ZIP entries.');
    let total = 0;
    for (const [name] of entries) {
      const normalized = name.replace(/\\/g, '/');
      const uncompressed = Number(entrySizes?.get(name)) || 0;
      if (normalized !== 'manifest.json' && !/^books\/\d{6}\.[a-z0-9]{1,12}$/i.test(normalized) && !/^fonts\/\d{2}\.(?:ttf|otf|woff2)$/i.test(normalized)) throw new Error('Portable backup contains an unexpected file path.');
      if (uncompressed > OFFLINE_BUNDLE_MAX_BYTES) throw new Error('Portable backup contains an unsafe compressed entry.');
      total += uncompressed;
      if (total > OFFLINE_BUNDLE_MAX_BYTES + 16 * 1024 * 1024) throw new Error('Portable backup exceeds the 512 MB expanded size limit.');
    }
    if (bundle === null) return true;
    if (!bundle || bundle.format !== OFFLINE_BUNDLE_FORMAT || bundle.version !== 1 || !bundle.metadata || !Array.isArray(bundle.bookFiles) || !Array.isArray(bundle.fontFiles)) {
      throw new Error('This ZIP is not a supported Lirune full backup.');
    }
    if (bundle.bookFiles.length > 10000 || bundle.fontFiles.length > 12) throw new Error('Portable backup contains too many files.');
    const bookIds = new Set();
    const referenced = new Set(['manifest.json']);
    const metadataBooks = new Map((Array.isArray(bundle.metadata.books) ? bundle.metadata.books : []).map(book => [book.id, book]));
    for (const item of bundle.bookFiles) {
      if (!item || typeof item.bookId !== 'string' || bookIds.has(item.bookId) || typeof item.entry !== 'string') throw new Error('Portable backup has an invalid book file entry.');
      const book = metadataBooks.get(item.bookId);
      const ext = String(item.originalName || '').match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toLowerCase();
      const expected = /^books\/(\d{6})\.([a-z0-9]{1,12})$/i.exec(item.entry);
      const metadataExt = String(book?.originalName || '').match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toLowerCase();
      if (!book || !expected || expected[2].toLowerCase() !== ext || metadataExt !== ext || !BookFormat.importExtensions().includes(ext) || referenced.has(item.entry)) throw new Error('Portable backup book entry does not match its metadata.');
      const file = zip.file(item.entry);
      const size = Number(entrySizes?.get(item.entry)) || 0;
      if (!file || !Number.isFinite(item.size) || item.size !== size || (book.fileSize && item.size !== book.fileSize) || (book.fingerprint && item.fingerprint !== book.fingerprint)) throw new Error(`Portable backup file failed metadata validation: ${item.originalName}`);
      bookIds.add(item.bookId);
      referenced.add(item.entry);
    }
    const fontIds = new Set();
    for (const item of bundle.fontFiles) {
      if (!item || typeof item.id !== 'string' || fontIds.has(item.id) || !/^LiruneFont_[a-f0-9]{32}$/.test(item.family || '') || !['truetype', 'opentype', 'woff2'].includes(item.format)) throw new Error('Portable backup has an invalid custom font entry.');
      const expected = /^fonts\/\d{2}\.(ttf|otf|woff2)$/i.exec(item.entry || '');
      const expectedExt = item.format === 'woff2' ? 'woff2' : item.format === 'opentype' ? 'otf' : 'ttf';
      const file = zip.file(item.entry);
      const size = Number(entrySizes?.get(item.entry)) || 0;
      if (!expected || expected[1].toLowerCase() !== expectedExt || !file || size > 8 * 1024 * 1024 || item.size !== size || referenced.has(item.entry)) throw new Error('Portable backup custom font failed validation.');
      fontIds.add(item.id);
      referenced.add(item.entry);
    }
    if (entries.some(([name]) => !referenced.has(name))) throw new Error('Portable backup contains unreferenced ZIP files.');
    return true;
  }

  async function inspectOfflineBundle(file) {
    try {
      if (!file || file.size > OFFLINE_BUNDLE_MAX_BYTES) throw new Error('Portable backup exceeds the 512 MB limit.');
      if (typeof JSZip === 'undefined') throw new Error('ZIP support is unavailable in this build.');
      const safety = getZipSafetyHelper();
      if (!safety) throw new Error('Archive safety helper is unavailable.');
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const { entrySizes } = await safety.validateZipEntriesBounded(zip, {
        maxEntries: 10002,
        maxEntryBytes: OFFLINE_BUNDLE_MAX_BYTES,
        maxAggregateBytes: OFFLINE_BUNDLE_MAX_BYTES + 16 * 1024 * 1024,
        allowTraversalSkip: true,
        entryCountMessage: 'Portable backup contains too many ZIP entries.',
      });
      inspectOfflineBundleZip(zip, null, entrySizes);
      const manifestFile = zip.file('manifest.json');
      const manifestSize = Number(entrySizes.get('manifest.json'));
      if (!manifestFile || !Number.isFinite(manifestSize) || manifestSize > 16 * 1024 * 1024) throw new Error('Portable backup manifest is missing or too large.');
      const manifestText = await safety.readZipEntryBounded(manifestFile, {
        type: 'text',
        maxEntryBytes: 16 * 1024 * 1024,
        maxAggregateBytes: 16 * 1024 * 1024,
      });
      const bundle = JSON.parse(manifestText);
      inspectOfflineBundleZip(zip, bundle, entrySizes);
      const json = JSON.stringify(bundle.metadata);
      const jsonFile = { name: 'manifest-metadata.json', size: new Blob([json]).size, text: async () => json };
      const inspection = await inspectBackupFile(jsonFile);
      if (!inspection.ok) throw new Error(inspection.error);
      return { ...inspection, offlineBundle: { zip, bundle } };
    } catch (error) {
      return { ok: false, error: error?.message || 'Could not inspect this portable backup.' };
    }
  }

  async function restoreOfflineBundle(inspection) {
    const { zip, bundle } = inspection.offlineBundle;
    const desktop = window.noveraDesktop || window.liruneDesktop;
    if (!desktop?.saveBookToStorage) throw new Error('Managed book storage is unavailable in this app.');
    const existing = await NoveraDB.getAllBooks();
    const existingIds = new Set(existing.map(book => book.id));
    const existingFingerprints = new Set(existing.map(book => String(book.fingerprint || '').toLowerCase()).filter(Boolean));
    const createdStorageIds = [];
    let applied = false;
    try {
      for (const book of inspection.document.books) {
        book.storageId = null;
        book.availability = 'needs-file';
      }
      const safety = getZipSafetyHelper();
      for (const item of bundle.bookFiles) {
        const book = inspection.document.books.find(value => value.id === item.bookId);
        if (!book || existingIds.has(book.id) || (book.fingerprint && existingFingerprints.has(String(book.fingerprint).toLowerCase()))) continue;
        const entry = zip.file(item.entry);
        const data = safety
          ? await safety.readZipEntryBounded(entry, { type: 'arraybuffer', maxEntryBytes: OFFLINE_BUNDLE_MAX_BYTES, maxAggregateBytes: OFFLINE_BUNDLE_MAX_BYTES })
          : await entry.async('arraybuffer');
        const fileName = String(item.originalName || '').split(/[\\/]/).pop() || 'restored-book';
        const saved = await desktop.saveBookToStorage(fileName, data);
        if (!saved?.success || !saved.storageId || (item.fingerprint && saved.fingerprint !== item.fingerprint)) {
          throw new Error(`Could not restore book file: ${fileName}`);
        }
        book.storageId = saved.storageId;
        book.fingerprint = saved.fingerprint;
        book.fileSize = saved.fileSize;
        book.availability = 'available';
        book._bundleFileRestored = true;
        createdStorageIds.push(saved.storageId);
      }

      const result = await applyBackup(inspection, { includePreferences: true });
      if (!result.ok) throw new Error(result.error || 'Could not restore library metadata.');
      applied = true;

      const importedFonts = [];
      for (const item of bundle.fontFiles) {
        const entry = zip.file(item.entry);
        const base64 = safety
          ? await safety.readZipEntryBounded(entry, { type: 'base64', maxEntryBytes: 8 * 1024 * 1024, maxAggregateBytes: 16 * 1024 * 1024 })
          : await entry.async('base64');
        const mime = item.format === 'woff2' ? 'font/woff2' : item.format === 'opentype' ? 'font/otf' : 'font/ttf';
        importedFonts.push({ id: item.id, name: item.name, family: item.family, format: item.format, dataUrl: `data:${mime};base64,${base64}` });
      }
      if (importedFonts.length) {
        const existingFonts = await NoveraDB.getPref('customFonts', []);
        const combined = new Map((Array.isArray(existingFonts) ? existingFonts : []).map(font => [font.id, font]));
        importedFonts.forEach(font => combined.set(font.id, font));
        await NoveraDB.setPref('customFonts', [...combined.values()].slice(0, 12));
      }
      return result;
    } catch (error) {
      if (!applied) await Promise.all(createdStorageIds.map(id => desktop.deleteBookFromStorage?.(id)));
      throw error;
    }
  }

  async function restoreBackupInspection(inspection) {
    if (!inspection?.ok) return { ok: false, error: 'The backup was not validated.' };
    return inspection.offlineBundle
      ? restoreOfflineBundle(inspection)
      : applyBackup(inspection, { includePreferences: true });
  }

  /** Restores a backup end to end. Prefer inspectBackupFile then applyBackup. */
  async function restoreMetadata(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return null;

    const inspection = await inspectBackupFile(file);
    if (!inspection.ok) {
      Utils.toast(inspection.error, 'error', 6000);
      return null;
    }
    try {
      const result = await restoreBackupInspection(inspection);
      if (result.ok) Utils.toast(`Restored ${result.booksAdded} books and ${result.annotationsAdded} annotations`, 'success');
      return result;
    } catch (error) {
      Utils.toast(error?.message || 'Could not restore the backup', 'error', 6000);
      return null;
    }
  }

  // Context Menu & Book Details Modal
  function bindModals() {
    if (typeof Utils !== 'undefined' && typeof Utils.bindScrollShadow === 'function') {
      const libContent = document.getElementById('lib-content');
      const libView = document.getElementById('library-view');
      if (libContent && libView) Utils.bindScrollShadow(libContent, libView);
      document.querySelectorAll('.modal .modal-body').forEach(bodyEl => {
        const modalEl = bodyEl.closest('.modal');
        if (modalEl) Utils.bindScrollShadow(bodyEl, modalEl);
      });
    }
    const ctxMenu = document.getElementById('context-menu');
    const ctxRead = document.getElementById('ctx-read');
    const ctxDetails = document.getElementById('ctx-details');
    const ctxDelete = document.getElementById('ctx-delete');
    const ctxCollection = document.getElementById('ctx-collection');
    const deleteModal = document.getElementById('delete-book-modal');
    const cancelDeleteButton = document.getElementById('cancel-delete-book-btn');
    const confirmDeleteButton = document.getElementById('confirm-delete-book-btn');
    const resolveDeleteConfirmation = (confirmed) => {
      deleteModal?.classList.add('hidden');
      const resolve = deleteConfirmationResolver;
      deleteConfirmationResolver = null;
      resolve?.(confirmed);
    };
    cancelDeleteButton?.addEventListener('click', () => resolveDeleteConfirmation(false));
    confirmDeleteButton?.addEventListener('click', () => resolveDeleteConfirmation(true));
    deleteModal?.addEventListener('click', (event) => {
      if (event.target === deleteModal) resolveDeleteConfirmation(false);
    });

    // Close context menu on window click (but not when clicking inside context menu or submenu)
    window.addEventListener('click', (event) => {
      if (ctxMenu && !ctxMenu.contains(event.target)) {
        ctxMenu.classList.add('hidden');
      }
    });

    if (ctxRead) {
      ctxRead.addEventListener('click', () => {
        if (activeContextBook) App.openReader(activeContextBook.id);
      });
    }

    if (ctxDetails) {
      ctxDetails.addEventListener('click', () => {
        if (activeContextBook) openBookDetails(activeContextBook);
      });
    }

    const ctxReveal = document.getElementById('ctx-reveal');
    if (ctxReveal) {
      ctxReveal.addEventListener('click', () => {
        if (activeContextBook && activeContextBook.storageId && window.noveraDesktop) {
          window.noveraDesktop.showInExplorer(activeContextBook.storageId);
        } else {
          Utils.toast('File location on disk not available', 'info');
        }
      });
    }

    if (ctxDelete) {
      ctxDelete.addEventListener('click', async () => {
        if (activeContextBook) {
          await deleteBook(activeContextBook.id);
        }
      });
    }

    ctxCollection?.addEventListener('click', () => {
      if (!activeContextBook) return;
      openAddToCollectionModal();
    });

    const ctxToggleRead = document.getElementById('ctx-toggle-read');
    ctxToggleRead?.addEventListener('click', async () => {
      if (!activeContextBook) return;
      await toggleBookFinished(activeContextBook.id);
    });

    const detailsToggleReadBtn = document.getElementById('details-toggle-read-btn');
    detailsToggleReadBtn?.addEventListener('click', async () => {
      if (!activeContextBook) return;
      await toggleBookFinished(activeContextBook.id);
    });

    // Handle submenu item clicks
    const submenu = document.getElementById('ctx-collection-submenu');
    submenu?.addEventListener('click', async (event) => {
      event.stopPropagation();
      const item = event.target.closest('.ctx-item[data-collection]');
      if (!item || !activeContextBook) return;

      const collectionId = item.dataset.collection;
      submenu.classList.add('hidden');

      if (collectionId === '__new__') {
        openCollectionModal();
        return;
      }

      const collection = collections.find(c => c.id === collectionId);
      if (!collection) return;

      const included = !activeContextBook.collectionIds?.includes(collection.id);
      activeContextBook.collectionIds = await NoveraDB.setBookCollection(activeContextBook.id, collection.id, included);
    await loadAndRenderBooks();
    });

    // Close submenu on outside click (but not when clicking inside submenu)
    window.addEventListener('click', (event) => {
      const submenu = document.getElementById('ctx-collection-submenu');
      if (submenu && !submenu.contains(event.target) && event.target.id !== 'ctx-collection') {
        submenu.classList.add('hidden');
      }
    });

    // Book details modal buttons
    const closeDetailsBtn = document.getElementById('close-details-btn');
    const detailsReadBtn = document.getElementById('details-read-btn');
    const detailsDeleteBtn = document.getElementById('details-delete-btn');
    const detailsEditBtn = document.getElementById('details-edit-btn');
    const detailsCancelBtn = document.getElementById('details-cancel-btn');
    const detailsSaveBtn = document.getElementById('details-save-btn');
    const detailsCoverInput = document.getElementById('details-edit-cover');
    const detailsCoverBtn = document.getElementById('details-edit-cover-btn');
    const detailsResetCoverBtn = document.getElementById('details-reset-cover-btn');
    const detailsCoverName = document.getElementById('details-edit-cover-name');
    const detailsModal = document.getElementById('book-details-modal');

    if (closeDetailsBtn) {
      closeDetailsBtn.addEventListener('click', () => {
        detailsModal?.classList.add('hidden');
      });
    }

    if (detailsModal) {
      detailsModal.addEventListener('click', (e) => {
        if (e.target === detailsModal) detailsModal.classList.add('hidden');
      });
    }

    detailsEditBtn?.addEventListener('click', () => setBookDetailsEditing(true));
    detailsCancelBtn?.addEventListener('click', () => {
      if (activeContextBook) openBookDetails(activeContextBook);
      setBookDetailsEditing(false);
    });
    detailsCoverBtn?.addEventListener('click', () => detailsCoverInput?.click());
    detailsResetCoverBtn?.addEventListener('click', () => {
      detailsCoverDraft = '__REMOVE__';
      if (detailsCoverInput) detailsCoverInput.value = '';
      if (detailsCoverName) detailsCoverName.textContent = 'Cover will be removed';
    });
    detailsCoverInput?.addEventListener('change', () => {
      const file = detailsCoverInput.files?.[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
        Utils.toast('Choose a JPG, PNG, or WebP image smaller than 8 MB.', 'error');
        detailsCoverInput.value = '';
        if (detailsCoverName) detailsCoverName.textContent = 'Keep current cover';
        return;
      }
      if (detailsCoverName) detailsCoverName.textContent = file.name;
      const reader = new FileReader();
      reader.onload = () => { detailsCoverDraft = typeof reader.result === 'string' ? reader.result : null; };
      reader.onerror = () => Utils.toast('The cover image could not be read.', 'error');
      reader.readAsDataURL(file);
    });
    detailsSaveBtn?.addEventListener('click', async () => {
      if (!activeContextBook) return;
      const value = id => document.getElementById(id)?.value || '';
      const title = value('details-edit-title').trim();
      const author = value('details-edit-author').trim();
      const publisher = value('details-edit-publisher').trim();
      const series = value('details-edit-series').trim();
      const seriesIndexRaw = value('details-edit-series-index').trim();
      const parsedSeriesIndex = Number(seriesIndexRaw);
      const normalizedSeriesIndex = seriesIndexRaw && Number.isFinite(parsedSeriesIndex) ? parsedSeriesIndex : undefined;
      const tags = value('details-edit-tags').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 50);
      const description = value('details-edit-description').trim();
      const coverAction = detailsCoverDraft === '__REMOVE__' ? 'remove' : (detailsCoverDraft ? 'custom' : 'keep');
      const overridesHelper = typeof MetadataOverrides !== 'undefined' ? MetadataOverrides : (typeof require === 'function' ? require('../shared/metadataOverrides.js') : null);
      const overridePatch = overridesHelper
        ? overridesHelper.applyMetadataEdits(activeContextBook, {
          title: title || activeContextBook.title,
          author: author || activeContextBook.author,
          description,
          publisher,
          series,
          seriesIndex: normalizedSeriesIndex,
          tags,
          coverAction,
        })
        : {
          isMetadataEdited: true,
          metadataOverrides: { title: true, author: true, description: true, publisher: true, series: true, seriesIndex: true, tags: true },
          metadata: { ...(activeContextBook.metadata || {}), publisher, series, tags, ...(normalizedSeriesIndex !== undefined ? { seriesIndex: normalizedSeriesIndex } : {}) },
        };
      const fields = {
        title: title || activeContextBook.title,
        author: author || activeContextBook.author,
        description,
        publisher,
        series,
        seriesIndex: normalizedSeriesIndex,
        isMetadataEdited: overridePatch.isMetadataEdited,
        metadataOverrides: overridePatch.metadataOverrides,
        metadata: overridePatch.metadata,
        ...(coverAction === 'remove' ? { coverDataUrl: null } : (detailsCoverDraft ? { coverDataUrl: detailsCoverDraft } : {}))
      };
      try {
        const updated = await NoveraDB.updateBookMetadata(activeContextBook.id, fields);
        if (!updated) throw new Error('Book metadata was not updated');
        activeContextBook = updated;
        detailsCoverDraft = null;
    await loadAndRenderBooks();
        openBookDetails(updated);
        setBookDetailsEditing(false);
        Utils.toast('Book details saved', 'success');
      } catch (error) {
        Utils.toast('Book details could not be saved.', 'error');
        console.error('Failed to update book metadata:', error);
      }
    });

    if (detailsReadBtn) {
      detailsReadBtn.addEventListener('click', () => {
        if (activeContextBook) {
          detailsModal?.classList.add('hidden');
          App.openReader(activeContextBook.id);
        }
      });
    }

    if (detailsDeleteBtn) {
      detailsDeleteBtn.addEventListener('click', async () => {
        if (activeContextBook) {
          detailsModal?.classList.add('hidden');
          await deleteBook(activeContextBook.id);
        }
      });
    }
  }

  function openContextMenu(x, y, book) {
    activeContextBook = book;
    const ctxMenu = document.getElementById('context-menu');
    if (!ctxMenu) return;

    const toggleReadLabel = ctxMenu.querySelector('#ctx-toggle-read span');
    if (toggleReadLabel) {
      toggleReadLabel.textContent = isBookFinished(book) ? 'Mark as Unread' : 'Mark as Finished';
    }
    ctxMenu.style.left = `${Math.min(window.innerWidth - 180, x)}px`;
    ctxMenu.style.top = `${Math.min(window.innerHeight - 150, y)}px`;
    ctxMenu.classList.remove('hidden');
  }

  function openBookDetails(book) {
    activeContextBook = book;
    detailsCoverDraft = null;
    const modal = document.getElementById('book-details-modal');
    if (!modal) return;

    const coverImg = document.getElementById('details-cover-img');
    const fallback = document.getElementById('details-cover-fallback');
    const titleEl = document.getElementById('details-book-title');
    const authorEl = document.getElementById('details-book-author');
    const descEl = document.getElementById('details-book-desc');
    const progressEl = document.getElementById('details-meta-progress');
    const sizeEl = document.getElementById('details-meta-size');
    const addedEl = document.getElementById('details-meta-added');
    const extrasEl = document.getElementById('details-book-extras');
    const metadata = book.metadata || {};
    const setValue = (id, value) => {
      const input = document.getElementById(id);
      if (input) input.value = value ?? '';
    };

    if (book.coverDataUrl) {
      if (coverImg) {
        coverImg.src = book.coverDataUrl;
        coverImg.style.display = 'block';
      }
      if (fallback) fallback.classList.add('hidden');
    } else {
      if (coverImg) coverImg.style.display = 'none';
      if (fallback) fallback.classList.remove('hidden');
    }

    if (titleEl) titleEl.textContent = book.title;
    if (authorEl) authorEl.textContent = book.author ? `by ${book.author}` : '';
    if (descEl) descEl.textContent = book.description ? stripHTML(book.description) : 'No description available for this volume.';
    if (progressEl) progressEl.textContent = `${book.progressPercent || 0}%`;
    if (sizeEl) sizeEl.textContent = Utils.formatBytes(book.fileSize);
    if (addedEl) addedEl.textContent = Utils.formatDate(book.dateAdded);
    if (extrasEl) {
      extrasEl.innerHTML = '';
      const infoParts = [
        metadata.publisher && ('Publisher: ' + metadata.publisher),
        (book.series || metadata.series) && (
          'Series: ' + (book.series || metadata.series) +
          ((book.seriesIndex ?? metadata.seriesIndex) != null ? ` #${book.seriesIndex ?? metadata.seriesIndex}` : '')
        ),
      ].filter(Boolean);
      if (infoParts.length > 0) {
        const line = document.createElement('div');
        line.textContent = infoParts.join(' · ');
        extrasEl.appendChild(line);
      }
      const tags = Array.isArray(metadata.tags) ? metadata.tags : [];
      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'details-tag-chips';
      const applyTagsChange = async (nextTags) => {
        const overridesHelper = typeof MetadataOverrides !== 'undefined' ? MetadataOverrides : (typeof require === 'function' ? require('../shared/metadataOverrides.js') : null);
        const patch = overridesHelper
          ? overridesHelper.applyMetadataEdits(book, { tags: nextTags })
          : {
            isMetadataEdited: true,
            metadataOverrides: { ...(book.metadataOverrides || {}), tags: true },
            metadata: { ...(book.metadata || {}), tags: nextTags },
          };
        const updated = await NoveraDB.updateBookMetadata(book.id, {
          isMetadataEdited: patch.isMetadataEdited,
          metadataOverrides: patch.metadataOverrides,
          metadata: patch.metadata,
        });
        if (updated) {
          activeContextBook = updated;
          await loadAndRenderBooks();
          openBookDetails(updated);
        }
      };
      for (const tag of tags) {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.textContent = tag;
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'tag-chip-remove';
        removeBtn.setAttribute('aria-label', `Remove tag ${tag}`);
        removeBtn.textContent = '×';
        removeBtn.addEventListener('click', () => {
          void applyTagsChange(tags.filter(t => t !== tag));
        });
        chip.appendChild(removeBtn);
        chipsWrap.appendChild(chip);
      }
      extrasEl.appendChild(chipsWrap);

      const quickRow = document.createElement('div');
      quickRow.className = 'details-quick-tag-row';
      const tagInput = document.createElement('input');
      tagInput.type = 'text';
      tagInput.id = 'details-quick-tag-input';
      tagInput.placeholder = 'Add tag…';
      tagInput.setAttribute('aria-label', 'Add tag');
      const addTagBtn = document.createElement('button');
      addTagBtn.type = 'button';
      addTagBtn.className = 'btn btn-secondary btn-sm';
      addTagBtn.id = 'details-quick-tag-btn';
      addTagBtn.textContent = '+ Add tag';
      const submitQuickTag = () => {
        const cleaned = tagInput.value.trim();
        if (!cleaned) return;
        const nextTags = [...new Set([...tags, cleaned])].slice(0, 50);
        void applyTagsChange(nextTags);
      };
      addTagBtn.addEventListener('click', submitQuickTag);
      tagInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitQuickTag();
        }
      });
      quickRow.appendChild(tagInput);
      quickRow.appendChild(addTagBtn);
      extrasEl.appendChild(quickRow);
    }
    setValue('details-edit-title', book.title);
    setValue('details-edit-author', book.author);
    setValue('details-edit-publisher', metadata.publisher || '');
    setValue('details-edit-series', book.series || metadata.series || '');
    setValue('details-edit-series-index', book.seriesIndex ?? metadata.seriesIndex ?? '');
    setValue('details-edit-tags', Array.isArray(metadata.tags) ? metadata.tags.join(', ') : '');
    setValue('details-edit-description', book.description || '');
    setValue('details-edit-cover', '');
    const resetCoverBtn = document.getElementById('details-reset-cover-btn');
    if (resetCoverBtn) resetCoverBtn.disabled = !book.coverDataUrl;
    const coverNameEl = document.getElementById('details-edit-cover-name');
    if (coverNameEl) coverNameEl.textContent = 'Keep current cover';
    const detailsToggleReadBtn = document.getElementById('details-toggle-read-btn');
    if (detailsToggleReadBtn) {
      detailsToggleReadBtn.textContent = isBookFinished(book) ? 'Mark as Unread' : 'Mark as Finished';
    }
    setBookDetailsEditing(false);

    modal.classList.remove('hidden');
  }

  function setBookDetailsEditing(editing) {
    const editPanel = document.getElementById('details-metadata-edit');
    const editButton = document.getElementById('details-edit-btn');
    const cancelButton = document.getElementById('details-cancel-btn');
    const saveButton = document.getElementById('details-save-btn');
    const toggleReadButton = document.getElementById('details-toggle-read-btn');
    const deleteButton = document.getElementById('details-delete-btn');
    const readButton = document.getElementById('details-read-btn');
    for (const id of ['details-book-title', 'details-book-author', 'details-book-desc', 'details-book-extras']) {
      document.getElementById(id)?.classList.toggle('hidden', editing);
    }
    editPanel?.classList.toggle('hidden', !editing);
    editButton?.classList.toggle('hidden', editing);
    cancelButton?.classList.toggle('hidden', !editing);
    saveButton?.classList.toggle('hidden', !editing);
    toggleReadButton?.classList.toggle('hidden', editing);
    deleteButton?.classList.toggle('hidden', editing);
    readButton?.classList.toggle('hidden', editing);
  }

  async function deleteBook(id, options = {}) {
    const { confirmed = false, refresh = true } = options;
    if (!confirmed && !await confirmBookRemoval()) return false;
    const book = await NoveraDB.getBook(id);
    try {
      await NoveraDB.deleteBook(id);
    } catch (error) {
      Utils.toast('The book could not be removed from the library.', 'error');
      console.error('Failed to delete book metadata:', error);
      return false;
    }
    if (book?.storageId && window.noveraDesktop?.deleteBookFromStorage) {
      const deleted = await window.noveraDesktop.deleteBookFromStorage(book.storageId);
      if (!deleted) {
        Utils.toast('Book removed from the library. Its managed file remains and can be recovered from the data folder.', 'info', 5000);
        if (refresh) await loadAndRenderBooks();
        return true;
      }
    }
    if (refresh) {
      Utils.toast('Book removed from library', 'info');
    await loadAndRenderBooks();
    }
    return true;
  }

  function confirmBookRemoval() {
    if (typeof AppPrefs !== 'undefined' && !AppPrefs.getAll().confirmDelete) {
      return Promise.resolve(true);
    }
    const modal = document.getElementById('delete-book-modal');
    if (!modal) return Promise.resolve(false);
    modal.classList.remove('hidden');
    document.getElementById('cancel-delete-book-btn')?.focus();
    return new Promise(resolve => { deleteConfirmationResolver = resolve; });
  }

  function stripHTML(html) {
    if (typeof html !== 'string' || !html) return '';
    if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return doc.body?.textContent || '';
    }
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Built-in Sample Guide EPUB Generator (Welcome to Lirune)
  async function generateSampleBook() {
    Utils.toast('Generating sample book: "Welcome to Lirune"...');

    try {
      const zip = new JSZip();

      // mimetype (must be first, uncompressed)
      zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

      // META-INF/container.xml
      zip.file('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`);

      // OEBPS/content.opf
      zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Welcome to Lirune</dc:title>
    <dc:creator>Lirune Reader</dc:creator>
    <dc:language>en</dc:language>
    <dc:identifier id="BookId">urn:uuid:lirune-welcome-guide-4-0</dc:identifier>
    <dc:description>A short built-in guide to help you explore Lirune Reader's library, reading tools, customization, annotations, keyboard shortcuts, and local-first features.</dc:description>
    <dc:publisher>Lirune Reader</dc:publisher>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="style" href="styles.css" media-type="text/css"/>
    <item id="ch1" href="chapter1.html" media-type="application/xhtml+xml"/>
    <item id="ch2" href="chapter2.html" media-type="application/xhtml+xml"/>
    <item id="ch3" href="chapter3.html" media-type="application/xhtml+xml"/>
    <item id="ch4" href="chapter4.html" media-type="application/xhtml+xml"/>
    <item id="ch5" href="chapter5.html" media-type="application/xhtml+xml"/>
    <item id="ch6" href="chapter6.html" media-type="application/xhtml+xml"/>
    <item id="ch7" href="chapter7.html" media-type="application/xhtml+xml"/>
    <item id="ch8" href="chapter8.html" media-type="application/xhtml+xml"/>
    <item id="ch9" href="chapter9.html" media-type="application/xhtml+xml"/>
    <item id="ch10" href="chapter10.html" media-type="application/xhtml+xml"/>
    <item id="ch11" href="chapter11.html" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
    <itemref idref="ch3"/>
    <itemref idref="ch4"/>
    <itemref idref="ch5"/>
    <itemref idref="ch6"/>
    <itemref idref="ch7"/>
    <itemref idref="ch8"/>
    <itemref idref="ch9"/>
    <itemref idref="ch10"/>
    <itemref idref="ch11"/>
  </spine>
</package>`);

      // OEBPS/toc.ncx
      zip.file('OEBPS/toc.ncx', `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:lirune-welcome-guide-4-0"/>
  </head>
  <docTitle><text>Welcome to Lirune</text></docTitle>
  <navMap>
    <navPoint id="np-1" playOrder="1">
      <navLabel><text>1. Welcome to Lirune</text></navLabel>
      <content src="chapter1.html"/>
    </navPoint>
    <navPoint id="np-2" playOrder="2">
      <navLabel><text>2. Your Library</text></navLabel>
      <content src="chapter2.html"/>
    </navPoint>
    <navPoint id="np-3" playOrder="3">
      <navLabel><text>3. Opening and Importing Books</text></navLabel>
      <content src="chapter3.html"/>
    </navPoint>
    <navPoint id="np-4" playOrder="4">
      <navLabel><text>4. Reading Comfortably</text></navLabel>
      <content src="chapter4.html"/>
    </navPoint>
    <navPoint id="np-5" playOrder="5">
      <navLabel><text>5. Finding Your Place</text></navLabel>
      <content src="chapter5.html"/>
    </navPoint>
    <navPoint id="np-6" playOrder="6">
      <navLabel><text>6. Highlights, Notes and Bookmarks</text></navLabel>
      <content src="chapter6.html"/>
    </navPoint>
    <navPoint id="np-7" playOrder="7">
      <navLabel><text>7. Organizing Your Library</text></navLabel>
      <content src="chapter7.html"/>
    </navPoint>
    <navPoint id="np-8" playOrder="8">
      <navLabel><text>8. Backups, Storage and Privacy</text></navLabel>
      <content src="chapter8.html"/>
    </navPoint>
    <navPoint id="np-9" playOrder="9">
      <navLabel><text>9. Keyboard Shortcuts</text></navLabel>
      <content src="chapter9.html"/>
    </navPoint>
    <navPoint id="np-10" playOrder="10">
      <navLabel><text>10. Troubleshooting</text></navLabel>
      <content src="chapter10.html"/>
    </navPoint>
    <navPoint id="np-11" playOrder="11">
      <navLabel><text>11. Support Lirune Reader</text></navLabel>
      <content src="chapter11.html"/>
    </navPoint>
  </navMap>
</ncx>`);

      // OEBPS/styles.css
      zip.file('OEBPS/styles.css', `
body { font-family: serif; line-height: 1.6; margin: 5%; color: inherit; }
h1 { text-align: center; margin-top: 1.6em; margin-bottom: 0.3em; font-size: 1.7em; }
h2 { text-align: center; margin-bottom: 1.5em; font-weight: normal; font-style: italic; opacity: 0.85; font-size: 1.05em; }
h3 { margin-top: 1.4em; margin-bottom: 0.4em; font-size: 1.15em; font-weight: bold; }
p { margin-bottom: 1.15em; text-indent: 0; line-height: 1.65; }
p.lead { font-size: 1.1em; line-height: 1.7; font-weight: 500; }
ul, ol { margin: 0.8em 0 1.2em 1.5em; padding: 0; }
li { margin-bottom: 0.45em; line-height: 1.6; }
table { width: 100%; border-collapse: collapse; margin: 1.2em 0 1.5em 0; }
th, td { padding: 8px 10px; text-align: left; border-bottom: 1px solid rgba(128, 128, 128, 0.25); }
th { font-weight: bold; }
kbd { display: inline-block; padding: 2px 6px; font-family: monospace; font-size: 0.9em; background: rgba(128, 128, 128, 0.15); border-radius: 4px; border: 1px solid rgba(128, 128, 128, 0.3); }
blockquote { margin: 1.2em 1.5em; padding-left: 1em; border-left: 3px solid rgba(128, 128, 128, 0.35); font-style: italic; }
a { color: inherit; text-decoration: underline; }
.support-card { margin: 2em 0; padding: 1.5em; border: 1px solid rgba(128, 128, 128, 0.25); border-radius: 8px; text-align: center; }
`);

      // OEBPS/chapter1.html
      zip.file('OEBPS/chapter1.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 1: Welcome to Lirune</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 1</h1>
  <h2>Welcome to Lirune</h2>
  <p class="lead">Welcome to Lirune Reader.</p>
  <p>Lirune is a calm, local-first EPUB reader for Windows. It is designed to keep your personal reading experience focused and your library safely on your computer.</p>
  <p>This introductory guide is built directly into Lirune so that you can explore the application's reading tools, navigation, and customization right away—without needing to search for an external EPUB file first.</p>
  <h3>Core Philosophy</h3>
  <p>Lirune is built upon five foundational principles:</p>
  <ul>
    <li><strong>Local:</strong> Your books, reading progress, and annotations reside directly on your device.</li>
    <li><strong>Private:</strong> There are no tracking scripts, analytics, or mandatory cloud logins monitoring what you read.</li>
    <li><strong>Focused:</strong> A clean, quiet reading surface free from clutter, popups, and unnecessary interruptions.</li>
    <li><strong>Customizable:</strong> Thoughtful typography, comfortable reading palettes, flexible layout flows, and personalized window accents.</li>
    <li><strong>Windows-Friendly:</strong> Deep integration with Windows windowing, keyboard shortcuts, and file associations.</li>
  </ul>
  <p>Whether you are reading technical documentation, classic literature, or personal research notes, Lirune aims to give your books the calm digital environment they deserve.</p>
</body>
</html>`);

      // OEBPS/chapter2.html
      zip.file('OEBPS/chapter2.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 2: Your Library</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 2</h1>
  <h2>Your Library</h2>
  <p class="lead">The Library is your personal reading headquarters, displaying your book collection with elegance and clarity.</p>
  <p>When you add books, Lirune automatically extracts their embedded cover artwork and metadata, presenting them in a responsive, beautifully spaced gallery.</p>
  <h3>Views and Navigation</h3>
  <ul>
    <li><strong>Grid View and List View:</strong> Toggle between a rich visual cover grid and a structured, compact list view depending on your screen size and organizational preference.</li>
    <li><strong>Library Search:</strong> Quickly locate any title using the search bar (or by pressing <kbd>Ctrl + K</kbd>). Library search searches through book metadata, including titles and author names.</li>
    <li><strong>Sorting:</strong> Sort your library by recently read, date added, title alphabetically, or author.</li>
    <li><strong>Reading Progress:</strong> Every book card displays a subtle progress indicator showing your completion percentage and current chapter.</li>
    <li><strong>Continue Reading:</strong> At the top of your library, the Continue Reading banner highlights your most recently active book for seamless one-click resumption.</li>
  </ul>
  <h3>Status Filters</h3>
  <p>Keep your collection tidy by switching between status tabs:</p>
  <ul>
    <li><strong>All:</strong> Displays every book present in your local library.</li>
    <li><strong>Unread:</strong> Shows books you have imported but have not yet begun reading.</li>
    <li><strong>In Progress:</strong> Focuses on the books you are actively reading right now.</li>
    <li><strong>Finished:</strong> Holds completed works once you turn the final page.</li>
    <li><strong>Favorites:</strong> Instantly narrows your bookshelf to the volumes you have starred for quick reference.</li>
  </ul>
  <p>You can also create custom <strong>Collections</strong> to group titles by topic, project, or genre without altering the files on your disk.</p>
</body>
</html>`);

      // OEBPS/chapter3.html
      zip.file('OEBPS/chapter3.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 3: Opening and Importing Books</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 3</h1>
  <h2>Opening and Importing Books</h2>
  <p class="lead">Adding books to your Lirune library is fast, versatile, and non-destructive.</p>
  <h3>Supported Import Methods</h3>
  <p>Lirune supports several intuitive ways to import your EPUB collection:</p>
  <ul>
    <li><strong>Single EPUB Import:</strong> Use the "Browse EPUB Files" button to select and open an individual book.</li>
    <li><strong>Multiple EPUB Import:</strong> Select multiple files simultaneously in the Windows file picker to add an entire batch in one step.</li>
    <li><strong>Folder Import:</strong> Choose "Open Folder" from the library menu to scan an entire directory.</li>
    <li><strong>Recursive Folder Import:</strong> Lirune searches nested subfolders within a selected directory, discovering all valid EPUB files.</li>
    <li><strong>Drag and Drop:</strong> Simply drag one or more <code>.epub</code> files from Windows Explorer directly into the Lirune window.</li>
    <li><strong>Windows Explorer Integration:</strong> Once installed, Lirune registers the <code>.epub</code> file type with Windows, allowing you to double-click any EPUB on your PC to launch it in Lirune.</li>
  </ul>
  <h3>Resilient Package Validation</h3>
  <p>Lirune inspects each EPUB package upon import to ensure valid structure and metadata. If a file in a batch is malformed, damaged, or unsupported, Lirune reports the issue without halting or discarding the remaining valid books in the import queue.</p>
  <h3>DRM and Encryption</h3>
  <p>Lirune respects copyright and digital packaging standards. Encrypted or DRM-protected files (such as Adobe ADEPT or proprietary vendor locks) cannot be opened. Lirune does not bypass digital rights management.</p>
  <h3>Duplicate Handling</h3>
  <p>Lirune uses cryptographic content fingerprinting to identify books. If you import an EPUB that is already in your library, Lirune recognizes it and avoids creating redundant duplicate records. At the same time, different books that share identical or similar filenames can coexist without conflict.</p>
</body>
</html>`);

      // OEBPS/chapter4.html
      zip.file('OEBPS/chapter4.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 4: Reading Comfortably</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 4</h1>
  <h2>Reading Comfortably</h2>
  <p class="lead">Reading should be an effortless visual experience. Lirune provides comprehensive controls to tailor page typography and layout to your comfort.</p>
  <h3>Reader Customization</h3>
  <p>Open Reading Settings (<kbd>S</kbd>) while inside any book to adjust:</p>
  <ul>
    <li><strong>Reader Themes:</strong> Choose between a crisp Light theme (the default for new readers), an immersive Dark/Night theme, a warm Sepia mode, a gentle Paper background, or contrast-oriented themes designed for high readability. You can also specify custom background and text colors.</li>
    <li><strong>Font Families:</strong> Switch between refined serif typefaces, modern sans-serif options, monospaced fonts, or the original EPUB publisher styling when supported.</li>
    <li><strong>Font Sizing:</strong> Scale text smoothly from compact print up to large, accessible sizes.</li>
    <li><strong>Text Alignment:</strong> Choose between natural left-aligned text or clean justified formatting.</li>
    <li><strong>Line Spacing and Margins:</strong> Adjust vertical line height and horizontal page margins to create the optimal line length for your display.</li>
    <li><strong>Reading Flow:</strong> Switch between paginated reading (flipping pages horizontally like a physical volume) and continuous scrolled reading for smooth vertical reading.</li>
    <li><strong>Layout Modes:</strong> Opt for a focused single-page layout or an automatic two-page spread on wide desktop monitors.</li>
  </ul>
  <h3>Application Accent vs. Reader Theme</h3>
  <p>It is important to distinguish between the two color customization systems in Lirune:</p>
  <ul>
    <li><strong>Application Accent Color:</strong> This governs the user interface elements of the Lirune desktop window—such as buttons, tab highlights, slider tracks, and keyboard focus outlines. The default Lirune accent is <code>#426F86</code> (RGB 66, 111, 134). You can pick a custom accent in Settings or reset it to the default at any time.</li>
    <li><strong>Reader Themes:</strong> These control the reading canvas itself—including the book page background, typography color, link styling, and text selection highlights.</li>
  </ul>
  <p>These two systems operate independently: adjusting your application accent keeps your reading page undisturbed, while changing your reading theme leaves your desktop application controls intact.</p>
</body>
</html>`);

      // OEBPS/chapter5.html
      zip.file('OEBPS/chapter5.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 5: Finding Your Place</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 5</h1>
  <h2>Finding Your Place</h2>
  <p class="lead">Navigating through long books and complex documents is seamless with Lirune's navigation tools.</p>
  <h3>Table of Contents and Chapter Filtering</h3>
  <p>Press <kbd>T</kbd> or click the table of contents icon to reveal the book's structural hierarchy. If a book has dozens of chapters, use the built-in search filter at the top of the TOC panel to locate a specific chapter name or section heading instantly.</p>
  <h3>Continuous Progress Tracking</h3>
  <p>Lirune continuously saves your exact reading location using EPUB Canonical Fragment Identifiers (CFI). When you close a book or shut down your PC, your exact spot is remembered. Reopening the title returns you precisely to where you paused.</p>
  <h3>Navigation History and Returning</h3>
  <p>If you jump across sections via the Table of Contents or a footnote link, Lirune tracks your navigation path, allowing you to return to your previous reading position without losing your place.</p>
  <h3>Page Navigation Modes</h3>
  <p>Turn pages using any method that feels natural:</p>
  <ul>
    <li>Keyboard arrow keys (<kbd>Left</kbd> / <kbd>Right</kbd>) or vim-style keys (<kbd>H</kbd> / <kbd>L</kbd> or <kbd>J</kbd> / <kbd>K</kbd>).</li>
    <li>Clicking the unobtrusive left and right edge navigation zones with your mouse.</li>
    <li>Using your mouse scroll wheel or laptop trackpad gestures.</li>
    <li>Onscreen navigation buttons in the reader controls.</li>
  </ul>
  <h3>Distraction-Free Fullscreen</h3>
  <p>Press <kbd>F</kbd> to toggle native fullscreen mode. Fullscreen hides desktop bars and window chrome, creating an uncluttered reading environment where only the words remain.</p>
</body>
</html>`);

      // OEBPS/chapter6.html
      zip.file('OEBPS/chapter6.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 6: Highlights, Notes and Bookmarks</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 6</h1>
  <h2>Highlights, Notes and Bookmarks</h2>
  <p class="lead">Engage actively with your reading material using Lirune's integrated annotation suite.</p>
  <h3>The Text-Selection Toolbar</h3>
  <p>Whenever you select text on a page, a floating selection toolbar appears immediately above the selected passage. From this toolbar, you can:</p>
  <ul>
    <li><strong>Highlight:</strong> Apply a colorful highlight with a single click.</li>
    <li><strong>Choose Colors:</strong> Select from six curated highlight shades: <em>Yellow</em>, <em>Blue</em>, <em>Green</em>, <em>Pink</em>, <em>Purple</em>, or <em>Orange</em>.</li>
    <li><strong>Add Notes:</strong> Attach your thoughts, comments, or summaries directly to the highlighted text.</li>
    <li><strong>Copy:</strong> Copy the excerpt directly to the clipboard.</li>
  </ul>
  <h3>Bookmarks</h3>
  <p>Press <kbd>B</kbd> or click the bookmark button in the top reader toolbar to bookmark your current location. Bookmarks act as visual placeholders for key moments or reference points in your books.</p>
  <h3>The Annotations Drawer</h3>
  <p>Press <kbd>N</kbd> or click the annotations button to slide open the side drawer. Here, all your highlights, notes, and bookmarks are gathered chronologically and by chapter. Clicking any entry jumps directly to that passage in the book.</p>
  <h3>Local Storage and Markdown Export</h3>
  <p>All annotations are stored locally in your private database. When you want to incorporate your reading notes into your knowledge base or study system, click "Export Annotations" to generate a clean, formatted Markdown file compatible with Obsidian, Notion, Logseq, or any plain text editor.</p>
</body>
</html>`);

      // OEBPS/chapter7.html
      zip.file('OEBPS/chapter7.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 7: Organizing Your Library</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 7</h1>
  <h2>Organizing Your Library</h2>
  <p class="lead">As your digital library expands, thoughtful organization tools ensure your books remain accessible and orderly.</p>
  <h3>Favorites</h3>
  <p>Click the heart icon on any book card or within the book details modal to mark it as a Favorite. Favorites are always easily accessible from the library filter bar, making them ideal for current projects, core reference books, or beloved novels.</p>
  <h3>Collections</h3>
  <p>Collections let you group titles by topic, genre, author study, research project, academic course, or reading challenge. You can create as many collections as you need from the Collections manager in the sidebar.</p>
  <p>A book can belong to multiple collections simultaneously. Because organization is handled at the database level, adding or reordering collections never moves, renames, or alters your original EPUB files.</p>
  <h3>Combining Search and Filters</h3>
  <p>You can combine text searches with status filters (such as searching for an author name while viewing only "In Progress" books) to quickly locate the exact volume you want, even in a library containing hundreds of titles.</p>
</body>
</html>`);

      // OEBPS/chapter8.html
      zip.file('OEBPS/chapter8.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 8: Backups, Storage and Privacy</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 8</h1>
  <h2>Backups, Storage and Privacy</h2>
  <p class="lead">Lirune is designed with a strict local-first philosophy: you own your data, your files remain on your PC, and no cloud service is ever required.</p>
  <h3>Local-First Architecture</h3>
  <p>Everything you do in Lirune happens on your machine:</p>
  <ul>
    <li>Imported EPUB books are stored in managed local application storage on your hard drive.</li>
    <li>Library metadata, reading progress, and exact CFI positions are saved in a local database.</li>
    <li>Highlights, notes, bookmarks, collections, and favorites remain entirely on your device.</li>
    <li>Your personal preferences and color schemes are saved locally.</li>
    <li>No user account or cloud registration is required, and core reading features operate fully offline.</li>
  </ul>
  <h3>Metadata Backup and Restore</h3>
  <p>Lirune includes a built-in backup and restore tool in Settings. This tool exports your library records, reading status, reading percentages, annotations, and collections into a portable backup file.</p>
  <blockquote>
    <p><strong>Note:</strong> The metadata backup tool backs up your library database and reading records. It does not package every full EPUB binary file into the backup archive. Always keep your original source EPUB files stored safely in your own personal documents or backup folders.</p>
  </blockquote>
  <h3>Library Integrity Check</h3>
  <p>The Library Integrity Check utility verifies that the EPUB files in your managed storage match their expected fingerprints. If an underlying file has been moved or becomes inaccessible, the integrity check identifies the missing book so you can restore or re-import it cleanly.</p>
  <h3>Removing Books vs. Deleting Source Files</h3>
  <p>When you choose "Remove Book" from Lirune, the application deletes the book entry and reading state from your Lirune library. Removing a book from Lirune does not delete the original EPUB file from the folder where you originally kept it on your computer.</p>
</body>
</html>`);

      // OEBPS/chapter9.html
      zip.file('OEBPS/chapter9.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 9: Keyboard Shortcuts</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 9</h1>
  <h2>Keyboard Shortcuts</h2>
  <p class="lead">Lirune offers an extensive set of keyboard shortcuts for fast, hands-on-the-keyboard reading and navigation.</p>
  <table>
    <thead>
      <tr>
        <th>Action</th>
        <th>Shortcut</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Next Page</td>
        <td><kbd>→</kbd> / <kbd>Page Down</kbd> / <kbd>Space</kbd> / <kbd>J</kbd></td>
      </tr>
      <tr>
        <td>Previous Page</td>
        <td><kbd>←</kbd> / <kbd>Page Up</kbd> / <kbd>Shift + Space</kbd> / <kbd>K</kbd></td>
      </tr>
      <tr>
        <td>Table of Contents</td>
        <td><kbd>T</kbd></td>
      </tr>
      <tr>
        <td>Reading Settings</td>
        <td><kbd>S</kbd></td>
      </tr>
      <tr>
        <td>Bookmark</td>
        <td><kbd>B</kbd></td>
      </tr>
      <tr>
        <td>Annotations &amp; Notes</td>
        <td><kbd>N</kbd></td>
      </tr>
      <tr>
        <td>Search in Book</td>
        <td><kbd>/</kbd></td>
      </tr>
      <tr>
        <td>Fullscreen</td>
        <td><kbd>F</kbd></td>
      </tr>
      <tr>
        <td>Library Search</td>
        <td><kbd>Ctrl + K</kbd></td>
      </tr>
      <tr>
        <td>Close Overlay / Back</td>
        <td><kbd>Esc</kbd></td>
      </tr>
    </tbody>
  </table>
  <p>These shortcuts function both in the main reader window and while focusing inside the reader page.</p>
</body>
</html>`);

      // OEBPS/chapter10.html
      zip.file('OEBPS/chapter10.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 10: Troubleshooting</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 10</h1>
  <h2>Troubleshooting</h2>
  <p class="lead">Here are quick solutions for common questions and situations you might encounter.</p>
  <h3>Book will not import</h3>
  <p>Ensure that the file is a standard, uncorrupted EPUB package. Files that were incompletely downloaded, saved in an incompatible archive format, or protected by commercial DRM encryption cannot be read. Lirune does not strip or bypass DRM.</p>
  <h3>Book will not open from Explorer</h3>
  <p>The standard Windows installer automatically configures the <code>.epub</code> file association. If another program has taken over this file type, right-click any EPUB file in Windows Explorer, select <em>Open with</em>, choose <em>Lirune Reader</em>, and check the option to always use this application.</p>
  <h3>Need to start from source</h3>
  <p>If you are running Lirune from its open-source repository, ensure you have Node.js 20 or higher installed. Run <code>npm ci</code> to install dependencies cleanly, followed by <code>npm start</code> to launch the desktop application.</p>
  <h3>Need to reset the library</h3>
  <p>Use the Settings screen to adjust reading preferences, appearance, and local library maintenance. Export annotations or create a metadata backup before making changes you may want to undo.</p>
</body>
</html>`);

      // OEBPS/chapter11.html
      zip.file('OEBPS/chapter11.html', `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 11: Support Lirune Reader</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Chapter 11</h1>
  <h2>Support Lirune Reader</h2>
  <div class="support-card">
    <p class="lead">Thanks for giving Lirune Reader a place on your desktop.</p>
    <p>Lirune is free and open-source software. If you find it useful and would like to support continued development, you can optionally buy the developer a coffee.</p>
    <p>Support Lirune Reader on Buy Me a Coffee:</p>
    <p><a href="https://buymeacoffee.com/vasanthgajavelly" target="_blank" rel="noopener noreferrer">https://buymeacoffee.com/vasanthgajavelly</a></p>
    <p style="font-size: 0.9em; opacity: 0.85; margin-top: 1.5em;">Support is completely optional and does not unlock features or change how the application works.</p>
  </div>
</body>
</html>`);

      const epubBlob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
      const arrayBuffer = await epubBlob.arrayBuffer();

      // Sample book cover (SVG rendered to canvas data URL)
      const coverDataUrl = generateWelcomeCoverDataUrl();

      const sampleBook = {
        id: 'sample_welcome_' + Date.now(),
        title: 'Welcome to Lirune',
        author: 'Lirune Reader',
        description: "A short built-in guide to help you explore Lirune Reader's library, reading tools, customization, annotations, keyboard shortcuts, and local-first features.",
        coverDataUrl,
        format: 'epub',
        ...(window.noveraDesktop ? {} : { fileData: arrayBuffer }),
        schemaVersion: 3,
        fileSize: arrayBuffer.byteLength,
        dateAdded: Date.now(),
        lastReadDate: 0,
        currentCfi: null,
        progressPercent: 0,
        currentChapter: '1. Welcome to Lirune'
      };

      if (window.noveraDesktop?.saveBookToStorage) {
        const fingerprint = await getFingerprint(arrayBuffer, arrayBuffer.byteLength, 'sample');
        const storageId = `${fingerprint}.epub`;
        const result = await window.noveraDesktop.saveBookToStorage('welcome-to-lirune.epub', arrayBuffer, storageId);
        if (!result?.success) throw new Error(result?.error || 'Could not save sample book');
        sampleBook.storageId = result.storageId;
        sampleBook.fingerprint = fingerprint;
      }
      await NoveraDB.saveBook(sampleBook);
      Utils.toast('Sample book added! Opening now...', 'success');
    await loadAndRenderBooks();
      App.openReader(sampleBook.id);

    } catch (err) {
      console.error('Failed to generate sample book:', err);
      Utils.toast(`Could not create the sample book. ${Utils.friendlyError(err, 'Please try again.')}`, 'error');
    }
  }

  function generateWelcomeCoverDataUrl() {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');

    // Dark charcoal / deep cool background
    const grad = ctx.createLinearGradient(0, 0, 400, 600);
    grad.addColorStop(0, '#151621');
    grad.addColorStop(0.4, '#1C1E2B');
    grad.addColorStop(1, '#0E0F16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 400, 600);

    // Subtle soft glass surface card
    ctx.fillStyle = 'rgba(238, 236, 248, 0.035)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(24, 24, 352, 552, 12);
    } else {
      ctx.rect(24, 24, 352, 552);
    }
    ctx.fill();

    // Subtle borders
    ctx.strokeStyle = 'rgba(238, 236, 248, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(238, 236, 248, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(32, 32, 336, 536, 8);
    } else {
      ctx.rect(32, 32, 336, 536);
    }
    ctx.stroke();

    // Subtle ambient accent glow behind symbol
    const glow = ctx.createRadialGradient(200, 210, 10, 200, 210, 120);
    glow.addColorStop(0, 'rgba(238, 236, 248, 0.12)');
    glow.addColorStop(1, 'rgba(238, 236, 248, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(200, 210, 120, 0, Math.PI * 2);
    ctx.fill();

    // Minimalist open book symbol
    ctx.save();
    ctx.strokeStyle = '#426F86';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Left page
    ctx.beginPath();
    ctx.moveTo(196, 222);
    ctx.quadraticCurveTo(170, 212, 148, 215);
    ctx.lineTo(148, 245);
    ctx.quadraticCurveTo(170, 242, 196, 252);
    ctx.closePath();
    ctx.stroke();

    // Right page
    ctx.beginPath();
    ctx.moveTo(204, 222);
    ctx.quadraticCurveTo(230, 212, 252, 215);
    ctx.lineTo(252, 245);
    ctx.quadraticCurveTo(230, 242, 204, 252);
    ctx.closePath();
    ctx.stroke();

    // Spine mark
    ctx.beginPath();
    ctx.moveTo(200, 224);
    ctx.lineTo(200, 252);
    ctx.stroke();
    ctx.restore();

    // Category / Tag
    ctx.fillStyle = 'rgba(238, 236, 248, 0.7)';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.letterSpacing = '3px';
    ctx.fillText('BUILT-IN GUIDE', 200, 120);

    // Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 32px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.letterSpacing = '1px';
    ctx.fillText('WELCOME TO', 200, 315);
    ctx.font = 'bold 36px "Playfair Display", Georgia, serif';
    ctx.fillStyle = '#426F86';
    ctx.fillText('LIRUNE', 200, 360);

    // Divider line
    ctx.strokeStyle = 'rgba(238, 236, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(160, 390);
    ctx.lineTo(240, 390);
    ctx.stroke();

    // Subtitle
    ctx.fillStyle = 'rgba(238, 236, 248, 0.85)';
    ctx.font = 'italic 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('A quick guide to your reading space', 200, 420);

    // Author
    ctx.fillStyle = 'rgba(238, 236, 248, 0.75)';
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.letterSpacing = '2px';
    ctx.fillText('LIRUNE READER', 200, 500);

    // Version / tag
    ctx.fillStyle = 'rgba(238, 236, 248, 0.4)';
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.letterSpacing = '1px';
    ctx.fillText('LOCAL-FIRST READING', 200, 526);

    return canvas.toDataURL('image/jpeg', 0.9);
  }

  return {
    init,
    loadAndRenderBooks,
    openBookDetails,
    deleteBook,
    generateSampleBook,
    getViewState,
    setView,
    resetView,
    runIntegrityCheck,
    applyIntegrityReport,
    repairLibrary,
    cleanupOrphans,
    exportAnnotations,
    createMetadataBackup,
    backupMetadata,
    backupArchive,
    inspectBackupFile,
    applyBackup,
    restoreBackupInspection,
    restoreMetadata,
    getBookStats,
    deleteAllBooks,
    processFiles,
    parseFb2Metadata,
    importArchiveContainers,
    openVirtualArchiveFolder,
    deleteArchiveFolder,
    isBookFinished,
    toggleBookFinished,
    mergeMetadataRespectingOverrides: (existing, extracted) => {
      const helper = typeof MetadataOverrides !== 'undefined' ? MetadataOverrides : require('../shared/metadataOverrides.js');
      return helper.mergeExtractedMetadata(existing, extracted);
    }
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Library;
}
