/**
 * Lirune Reader - safe Apple iWork package reader.
 * iWork packages expose QuickLook previews rather than a stable public
 * document model; show that embedded preview and never execute package data.
 */
const IWorkAdapter = (() => {
  const escape = value => Utils.escapeHTML(String(value ?? ''));

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.flow = 'scrolled';
      this.previewPdf = null;
      this.pdfRenderCancelled = false;
    }

    async destroy() {
      this.pdfRenderCancelled = true;
      try { await this.previewPdf?.destroy?.(); } catch {}
      this.previewPdf = null;
      await super.destroy?.();
    }

    _mount() {
      super._mount();
      if (!this.previewPdf || !this.element) return;
      const canvasHost = this.element.querySelector('[data-iwork-pdf]');
      if (!canvasHost) return;
      void (async () => {
        for (let pageNum = 1; pageNum <= Math.min(this.previewPdf.numPages, 200); pageNum++) {
          if (this.pdfRenderCancelled) break;
          const page = await this.previewPdf.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.className = 'pdf-canvas';
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvasHost.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        }
      })();
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (bytes.length > 64 * 1024 * 1024) throw new Error('This iWork package exceeds the safe 64 MB limit.');
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const ext = this.record.format || 'pages';
      const title = (this.record.title || this.record.originalName || 'Apple iWork Document').replace(/\.[^/.]+$/, '');
      const pdfFile = zip.file('QuickLook/Preview.pdf');
      if (pdfFile && typeof loadPdfJs === 'function') {
        try {
          const pdfBytes = await pdfFile.async('uint8array');
          const pdfjs = await loadPdfJs();
          this.previewPdf = await pdfjs.getDocument({ data: pdfBytes, isEvalSupported: false }).promise;
          return [{
            id: 'iwork-pdf',
            label: title,
            depth: 0,
            html: `<article class="iwork-document"><h2>${escape(title)}</h2><p>Apple ${escape(ext.toUpperCase())} preview (${this.previewPdf.numPages} pages)</p><div class="iwork-pdf-pages" data-iwork-pdf="true"></div></article>`
          }];
        } catch {
          this.previewPdf = null;
        }
      }
      const candidates = ['QuickLook/Preview.jpg', 'QuickLook/Thumbnail.jpg', 'preview.jpg', 'QuickLook/Preview.png', 'preview.png'];
      let preview = '';
      for (const name of candidates) {
        const file = zip.file(name);
        if (!file) continue;
        const mime = name.endsWith('.png') ? 'image/png' : 'image/jpeg';
        preview = `data:${mime};base64,${await file.async('base64')}`;
        break;
      }
      const html = `<article class="iwork-document"><h2>${escape(title)}</h2><p>Apple ${escape(ext.toUpperCase())} document</p>${preview ? `<img src="${preview}" alt="Document preview" style="max-width:100%;height:auto">` : '<p>No embedded QuickLook preview is available.</p>'}</article>`;
      return [{ id: 'iwork-1', label: title, depth: 0, html }];
    }
  }

  return { Adapter };
})();
