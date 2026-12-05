/**
 * Lirune Reader — CBZ Comic Archive Reader Adapter
 *
 * A CBZ is a ZIP of images. It has no chapter structure, so navigation is a
 * page list derived from the archive itself, sorted naturally so `page2` comes
 * before `page10`. Only images are read out of the archive; nothing else in the
 * ZIP is executed or interpreted.
 */

const CbzAdapter = (() => {
  class Adapter {
    constructor(host, record) {
      this.host = host;
      this.record = record || {};
      this.format = 'cbz';
      this.formatLabel = 'Comic archive';
      this.capabilities = {
        typography: false,
        search: false,
        toc: true,
        annotations: false,
        zoom: true,
        paginate: true
      };
      this.viewportEl = null;
      this.stage = null;
      this.image = null;
      this.pages = [];
      this.pageIndex = 0;
      this.zoom = 100;
      this.fitMode = 'width';
      this.rtl = false;
      this.webtoon = false;
      this.comicInfo = null;
      this.destroyed = false;
      this._pending = null;
    }

    async open(hooks) {
      this.hooks = hooks || {};
      if (typeof JSZip === 'undefined') throw new Error('Archive support is unavailable.');
      const bytes = await this.loadBytes();
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        DocumentAdapter.validateZipBudget(zip);
      }
      const infoFile = Object.values(zip.files).find(entry => !entry.dir && /(?:^|\/)ComicInfo\.xml$/i.test(entry.name));
      if (infoFile) {
        const xml = await infoFile.async('text').catch(() => '');
        const readTag = tag => xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'))?.[1]?.trim() || '';
        const mangaVal = readTag('Manga').toLowerCase();
        if (mangaVal.startsWith('yes')) this.rtl = true;
        this.comicInfo = { series: readTag('Series'), title: readTag('Title'), number: readTag('Number'), writer: readTag('Writer') };
      }
      this.pages = Object.values(zip.files)
        .filter(entry => !entry.dir && BookFormat.IMAGE_EXT.includes(BookFormat.extensionOf(entry.name)))
        .sort((a, b) => naturalCompare(a.name, b.name))
        .map(entry => ({ name: entry.name, entry }));
      if (!this.pages.length) throw new Error('This comic archive contains no readable images.');
      this._mount();
      this._attachResize();
      await this.renderPage(this._savedPage());
      return true;
    }

    /**
     * The page the reader last stopped on, clamped to the real page count.
     *
     * A comic's page list comes from the archive itself, so unlike a paginated
     * text document the page index is stable across reopens as long as the
     * archive is the same one.
     */
    _savedPage() {
      const match = /^page:(\d+)/.exec(String(this.record.currentCfi || ''));
      if (!match) return 0;
      const index = Number(match[1]) - 1;
      if (!Number.isFinite(index) || index < 0) return 0;
      return Math.min(this.pages.length - 1, index);
    }

    destroy() {
      this.destroyed = true;
      this._resizeObserver?.disconnect();
      if (this.host) this.host.innerHTML = '';
      this.pages = [];
      this.image = null;
      this.stage = null;
      this.viewportEl = null;
      this.zip = null;
    }

    _mount() {
      this.host.innerHTML = '';
      this.host.classList.remove('hidden');
      this.host.classList.add('cbz-host');

      const bar = document.createElement('div');
      bar.className = 'comic-mode-bar';
      const metaLabel = this.comicInfo?.series
        ? `${this.comicInfo.series}${this.comicInfo.number ? ` #${this.comicInfo.number}` : ''}`
        : '';
      bar.innerHTML = `${metaLabel ? `<span class="comic-meta">${Utils.escapeHTML(metaLabel)}</span>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-comic-rtl>${this.rtl ? 'RTL (Manga)' : 'LTR'}</button><button type="button" class="btn btn-ghost btn-sm" data-comic-webtoon>${this.webtoon ? 'Single page' : 'Webtoon strip'}</button>`;
      bar.querySelector('[data-comic-rtl]')?.addEventListener('click', () => {
        this.rtl = !this.rtl;
        const btn = bar.querySelector('[data-comic-rtl]');
        if (btn) btn.textContent = this.rtl ? 'RTL (Manga)' : 'LTR';
      });
      bar.querySelector('[data-comic-webtoon]')?.addEventListener('click', () => {
        this.webtoon = !this.webtoon;
        const btn = bar.querySelector('[data-comic-webtoon]');
        if (btn) btn.textContent = this.webtoon ? 'Single page' : 'Webtoon strip';
        void this._renderComicLayout().then(() => {
          if (typeof AutoScroll !== 'undefined') AutoScroll.syncAvailability?.();
        });
      });

      this.viewportEl = document.createElement('div');
      this.viewportEl.className = 'cbz-viewport';
      this.viewportEl.setAttribute('role', 'document');
      this.viewportEl.tabIndex = 0;

      this.stage = document.createElement('div');
      this.stage.className = 'cbz-stage';

      this.image = document.createElement('img');
      this.image.className = 'cbz-page';
      this.image.alt = 'Comic page';
      this.image.decoding = 'async';

      this.stage.appendChild(this.image);
      this.viewportEl.appendChild(this.stage);
      this.host.append(bar, this.viewportEl);
    }

    async _renderComicLayout() {
      if (!this.stage || !this.pages.length) return;
      if (!this.webtoon) {
        this.stage.replaceChildren(this.image);
        await this.renderPage(this.pageIndex);
        return;
      }
      this.stage.replaceChildren();
      for (let i = 0; i < Math.min(this.pages.length, 250); i++) {
        if (this.destroyed) break;
        const page = this.pages[i];
        const blob = page.blob || (page.entry ? await page.entry.async('blob') : new Blob([page.buffer]));
        if (this.destroyed) break;
        const img = document.createElement('img');
        img.className = 'cbz-page cbz-webtoon-page';
        img.loading = 'lazy';
        img.alt = `Page ${i + 1}: ${page.name}`;
        img.src = URL.createObjectURL(blob);
        img.style.width = `${Math.max(200, Math.floor((this.viewportEl.clientWidth - 48) * (this.zoom / 100)))}px`;
        img.style.display = 'block';
        this.stage.appendChild(img);
      }
    }

    _attachResize() {
      if (typeof ResizeObserver === 'undefined' || !this.viewportEl) return;
      this._resizeObserver = new ResizeObserver(() => {
        clearTimeout(this._pending);
        this._pending = setTimeout(() => this.applyFit(), 120);
      });
      this._resizeObserver.observe(this.viewportEl);
    }

    async renderPage(index) {
      if (!this.pages.length || this.destroyed) return false;
      const target = Math.min(this.pages.length - 1, Math.max(0, Number(index) || 0));
      const page = this.pages[target];
      const blob = page.blob || (page.entry ? await page.entry.async('blob') : new Blob([page.buffer]));
      if (this.destroyed) return false;
      const url = URL.createObjectURL(blob);
      const previous = this.image.dataset.objectUrl;
      this.image.dataset.objectUrl = url;
      this.image.src = url;
      if (previous) URL.revokeObjectURL(previous);
      this.image.alt = `Page ${target + 1}: ${page.name}`;
      await this.image.decode?.().catch(() => {});
      this.pageIndex = target;
      this.applyFit();
      this.hooks.onPageChange?.(target + 1, this.pages.length);
      this.hooks.onLocationChange?.();
      return true;
    }

    applyFit() {
      if (!this.image || !this.stage) return;
      const rect = this.viewportEl.getBoundingClientRect();
      const naturalWidth = this.image.naturalWidth || rect.width || 1;
      const naturalHeight = this.image.naturalHeight || rect.height || 1;
      const available = { width: Math.max(80, rect.width - 48), height: Math.max(80, rect.height - 48) };
      const scale = this.zoom / 100;
      let width;
      if (this.fitMode === 'page') {
        width = Math.min(available.width, (available.height * naturalWidth) / naturalHeight) * scale;
      } else {
        width = available.width * scale;
      }
      this.image.style.width = `${Math.max(1, Math.floor(width))}px`;
      this.image.style.height = 'auto';
      this.stage.style.width = `${Math.max(1, Math.floor(width))}px`;
    }

    async next() {
      return this.renderPage(this.pageIndex + (this.rtl ? -1 : 1));
    }

    async prev() {
      return this.renderPage(this.pageIndex + (this.rtl ? 1 : -1));
    }

    getActiveNavId() {
      return `cbz-${this.pageIndex + 1}`;
    }

    async goTo(target) {
      const index = Number(target);
      if (!Number.isFinite(index)) return false;
      return this.renderPage(index - 1);
    }

    async scroll(delta) {
      if (!this.viewportEl) return false;
      this.viewportEl.scrollBy({ top: delta, behavior: 'auto' });
      return true;
    }

    supportsAutoScroll() {
      return this.webtoon
        ? { supported: true }
        : { supported: false, reason: 'Enable Webtoon strip mode for comic Auto-Scroll.' };
    }

    getScrollContainer() {
      return this.webtoon ? this.viewportEl : null;
    }

    setZoom(zoom) {
      const next = Math.min(200, Math.max(50, Number(zoom) || 100));
      if (next === this.zoom) return false;
      this.zoom = next;
      this.applyFit();
      return true;
    }

    getZoom() {
      return this.zoom;
    }

    setFit(mode) {
      this.fitMode = mode === 'page' ? 'page' : 'width';
      this.applyFit();
      return true;
    }

    getFit() {
      return this.fitMode;
    }

    applySettings() {
      this.applyFit();
      return true;
    }

    getLocation() {
      return `page:${this.pageIndex + 1}`;
    }

    getProgress() {
      const total = this.pages.length;
      const percent = total > 1 ? Math.round((this.pageIndex / (total - 1)) * 100) : (total === 1 ? 100 : 0);
      return {
        percent: Math.min(100, Math.max(0, percent)),
        chapter: `Page ${this.pageIndex + 1} of ${total}`,
        page: this.pageIndex + 1,
        pageCount: total,
        locationLabel: `Page ${this.pageIndex + 1} / ${total}`
      };
    }

    getNavigation() {
      return this.pages.map((page, index) => ({
        id: `cbz-${index + 1}`,
        label: page.name,
        target: String(index + 1),
        depth: 0
      }));
    }

    async search() {
      // Comic pages are raster images: there is no text layer to search.
      return [];
    }

    nextSearchResult() { return null; }
    prevSearchResult() { return null; }
    getSearchResultCount() { return 0; }

    async loadBytes() {
      if (this.record.fileData) return new Uint8Array(this.record.fileData);
      if (this.record.storageId && window.noveraDesktop?.readManagedBook) {
        const buffer = await window.noveraDesktop.readManagedBook(this.record.storageId, this.record.fingerprint, this.record.fileSize);
        return new Uint8Array(buffer);
      }
      throw new Error('This comic archive is unavailable.');
    }
  }

  function naturalCompare(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  }

  return { Adapter, naturalCompare };
})();

const CbrAdapter = (() => {
  class Adapter extends CbzAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.format = 'cbr';
      this.formatLabel = 'Comic archive (RAR)';
    }

    async open(hooks) {
      this.hooks = hooks || {};
      const bytes = await this.loadBytes();
      const desktopApi = window.noveraDesktop || window.liruneDesktop;
      if (!desktopApi?.extractRarArchive) {
        throw new Error('RAR archive support is unavailable in this environment.');
      }
      const res = await desktopApi.extractRarArchive(bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes);
      if (!res || !res.success || !res.entries) {
        throw new Error(res?.error || 'Failed to extract images from RAR archive.');
      }
      this.pages = res.entries
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
        .map(e => ({
          name: e.name,
          blob: new Blob([e.buffer])
        }));
      if (!this.pages.length) throw new Error('This comic archive contains no readable images.');
      this._mount();
      this._attachResize();
      await this.renderPage(this._savedPage());
      return true;
    }
  }

  async function parseMetadata(arrayBuffer, record) {
    const desktopApi = window.noveraDesktop || window.liruneDesktop;
    if (!desktopApi?.extractRarArchive) return record;
    try {
      const res = await desktopApi.extractRarArchive(arrayBuffer);
      if (!res?.success || !Array.isArray(res.entries)) return record;
      const images = res.entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      record.pageCount = images.length;
      record.chapterCount = images.length || null;
      if (images.length > 0 && typeof createImageBitmap !== 'undefined') {
        try {
          const blob = new Blob([images[0].buffer]);
          const bitmap = await createImageBitmap(blob);
          const scale = Math.min(1, 420 / Math.max(bitmap.width, 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
          canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
          canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close?.();
          record.coverDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        } catch (e) {
          console.warn('CBR cover render failed:', e);
        }
      }
    } catch (e) {
      console.warn('CBR metadata extraction failed:', e);
    }
    return record;
  }

  return { Adapter, parseMetadata };
})();
