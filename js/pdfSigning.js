const PdfSigning = (() => {
  let strokes = [];
  let currentStroke = null;
  let imageBytes = null;
  let imageMime = null;
  let imagePreview = null;
  let drawing = false;
  let pendingSignedBytes = null;
  let activePdfDoc = null;
  let drawStageUrl = null;
  let imageStageUrl = null;

  function defaultSignedName(name) {
    const base = String(name || 'document').replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').trim() || 'document';
    return `${base}-signed.pdf`;
  }

  function hasValidImageSignature(bytes, mime) {
    if (!bytes || bytes.length < 4) return false;
    if (mime === 'image/png') {
      return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    }
    if (mime === 'image/jpeg') {
      return bytes[0] === 0xff && bytes[1] === 0xd8;
    }
    return false;
  }

  function placement(pageWidth, pageHeight, pageRotation, xRatio, yRatio, signatureWidth, signatureHeight) {
    const rotation = ((Number(pageRotation) || 0) % 360 + 360) % 360;
    const swapped = rotation === 90 || rotation === 270;
    const width = swapped ? pageHeight : pageWidth;
    const height = swapped ? pageWidth : pageHeight;
    return {
      x: Math.max(0, Math.min(width - signatureWidth, Number(xRatio) * width - signatureWidth / 2)),
      y: Math.max(0, Math.min(height - signatureHeight, height - Number(yRatio) * height - signatureHeight / 2))
    };
  }

  function invalidateReview() {
    pendingSignedBytes = null;
    setStep('edit');
  }

  function setStep(step) {
    const isReview = step === 'review';
    document.getElementById('pdf-sign-edit-step')?.classList.toggle('hidden', isReview);
    document.getElementById('pdf-sign-review-step')?.classList.toggle('hidden', !isReview);
    document.getElementById('pdf-sign-back-btn')?.classList.toggle('hidden', !isReview);
    document.getElementById('pdf-sign-confirm-btn')?.classList.toggle('hidden', !isReview);
    document.getElementById('pdf-sign-apply-btn')?.classList.toggle('hidden', isReview);
  }

  function updateStageSignatureGraphic() {
    const imgEl = document.getElementById('pdf-sign-stage-img');
    const labelEl = document.getElementById('pdf-sign-stage-label');
    if (!imgEl || !labelEl) return;
    const method = document.getElementById('pdf-sign-image-pane')?.classList.contains('hidden') ? 'draw' : 'image';
    if (method === 'draw' && strokes.some(s => s.length > 1)) {
      const drawCanvas = document.getElementById('pdf-sign-canvas');
      if (drawCanvas) {
        drawStageUrl = drawCanvas.toDataURL('image/png');
        imgEl.src = drawStageUrl;
        imgEl.classList.remove('hidden');
        labelEl.classList.add('hidden');
        return;
      }
    }
    if (method === 'image' && imageStageUrl) {
      imgEl.src = imageStageUrl;
      imgEl.classList.remove('hidden');
      labelEl.classList.add('hidden');
      return;
    }
    imgEl.removeAttribute('src');
    imgEl.classList.add('hidden');
    labelEl.classList.remove('hidden');
  }

  function syncStagePreview() {
    const box = document.getElementById('pdf-sign-stage-box');
    const stage = document.getElementById('pdf-sign-stage');
    if (!box || !stage) return;
    const xPct = Math.max(5, Math.min(95, Number(document.getElementById('pdf-sign-x')?.value ?? 50)));
    const yPct = Math.max(5, Math.min(95, Number(document.getElementById('pdf-sign-y')?.value ?? 80)));
    const widthVal = Math.max(60, Math.min(360, Number(document.getElementById('pdf-sign-width')?.value ?? 180)));
    box.style.left = `${xPct}%`;
    box.style.top = `${yPct}%`;
    box.style.width = `${Math.max(18, Math.min(82, Math.round((widthVal / 595) * 100)))}%`;
    box.style.height = `${Math.max(10, Math.min(34, Math.round((widthVal / 595) * 38)))}%`;
    const widthOut = document.getElementById('pdf-sign-width-val');
    const xOut = document.getElementById('pdf-sign-x-val');
    const yOut = document.getElementById('pdf-sign-y-val');
    if (widthOut) widthOut.textContent = `${widthVal}px`;
    if (xOut) xOut.textContent = `${xPct}%`;
    if (yOut) yOut.textContent = `${yPct}%`;
    if (typeof Utils !== 'undefined') Utils.syncAllRangeProgress?.(document.getElementById('pdf-sign-modal'));
    updateStageSignatureGraphic();
  }

  async function renderPdfPageToCanvas(pdfDoc, pageNumber, canvas) {
    if (!pdfDoc || !canvas) return;
    const clamped = Math.max(1, Math.min(pdfDoc.numPages || 1, Number(pageNumber) || 1));
    const page = await pdfDoc.getPage(clamped);
    const base = page.getViewport({ scale: 1 });
    const targetW = canvas.width || 210;
    const targetH = canvas.height || 270;
    const scale = Math.min(targetW / base.width, targetH / base.height);
    const viewport = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return { pageNumber: clamped, numPages: pdfDoc.numPages || 1, width: canvas.width, height: canvas.height };
  }

  async function loadCurrentBookBytes() {
    const book = await App.getCurrentBook();
    if (!book || book.format !== 'pdf') return null;
    if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.loadRecordBytes) {
      const bytes = await DocumentAdapter.loadRecordBytes(book, 'PDF');
      return { book, bytes };
    }
    if (book.fileData) return { book, bytes: new Uint8Array(book.fileData) };
    if (book.tempPath && window.noveraDesktop?.readArchiveTempFile) {
      return { book, bytes: new Uint8Array(await window.noveraDesktop.readArchiveTempFile(book.tempPath)) };
    }
    if (book.storageId && window.noveraDesktop?.readManagedBook) {
      return { book, bytes: new Uint8Array(await window.noveraDesktop.readManagedBook(book.storageId, book.fingerprint, book.fileSize)) };
    }
    return { book, bytes: null };
  }

  async function refreshStagePdfPage() {
    const previewCanvas = document.getElementById('pdf-sign-page-preview');
    const stage = document.getElementById('pdf-sign-stage');
    const status = document.getElementById('pdf-sign-page-status');
    const pageInput = document.getElementById('pdf-sign-page');
    if (!previewCanvas || !stage || !activePdfDoc) return;
    const pageNum = Number(pageInput?.value) || 1;
    try {
      const info = await renderPdfPageToCanvas(activePdfDoc, pageNum, previewCanvas);
      if (info) {
        const aspect = info.height / Math.max(1, info.width);
        stage.style.height = `${Math.round(stage.clientWidth * aspect)}px`;
        if (status) status.textContent = `Page ${info.pageNumber} of ${info.numPages}`;
      }
    } catch {
      if (status) status.textContent = `Page ${pageNum}`;
    }
  }

  function initCanvas() {
    const canvas = document.getElementById('pdf-sign-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#10131a';

    const point = (event) => {
      const rect = canvas.getBoundingRect?.() || canvas.getBoundingClientRect();
      const source = event.touches?.[0] || event.changedTouches?.[0] || event;
      return {
        x: (source.clientX - rect.left) * (canvas.width / rect.width),
        y: (source.clientY - rect.top) * (canvas.height / rect.height)
      };
    };
    const start = (event) => {
      event.preventPreventDefault?.();
      event.preventDefault();
      drawing = true;
      currentStroke = [point(event)];
      strokes.push(currentStroke);
    };
    const move = (event) => {
      if (!drawing || !currentStroke) return;
      event.preventDefault();
      const next = point(event);
      const previous = currentStroke[currentStroke.length - 1];
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      currentStroke.push(next);
    };
    const end = () => {
      drawing = false;
      currentStroke = null;
      pendingSignedBytes = null;
      updateStageSignatureGraphic();
    };
    if (canvas.dataset.bound) return;
    canvas.dataset.bound = '1';
    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  async function open() {
    const modal = document.getElementById('pdf-sign-modal');
    if (!modal) return;
    strokes = [];
    imageBytes = null;
    imageMime = null;
    imagePreview = null;
    pendingSignedBytes = null;
    drawStageUrl = null;
    if (imageStageUrl) {
      URL.revokeObjectURL(imageStageUrl);
      imageStageUrl = null;
    }
    const imgPreviewCanvas = document.getElementById('pdf-sign-image-preview');
    imgPreviewCanvas?.classList.add('hidden');
    setStep('edit');
    const progress = typeof Reader !== 'undefined' ? Reader.getProgress?.() : null;
    const pageInput = document.getElementById('pdf-sign-page');
    if (pageInput) {
      const pageCount = Number(progress?.pageCount) || 0;
      const curPage = Number(progress?.page) || 1;
      pageInput.value = String(Math.max(1, pageCount ? Math.min(pageCount, curPage) : curPage));
      if (pageCount > 0) pageInput.max = String(pageCount);
      else pageInput.removeAttribute('max');
    }
    setMethod('draw');
    modal.classList.remove('hidden');
    initCanvas();
    syncStagePreview();
    if (activePdfDoc?.destroy) {
      void activePdfDoc.destroy().catch(() => {});
      activePdfDoc = null;
    }
    try {
      const loaded = await loadCurrentBookBytes();
      if (loaded?.bytes && typeof PdfAdapter !== 'undefined' && PdfAdapter.loadPdfJs) {
        const pdfjsLib = await PdfAdapter.loadPdfJs();
        activePdfDoc = await pdfjsLib.getDocument({ data: loaded.bytes.slice() }).promise;
        if (pageInput && activePdfDoc.numPages > 0) {
          pageInput.max = String(activePdfDoc.numPages);
          const clamped = Math.max(1, Math.min(activePdfDoc.numPages, Number(pageInput.value) || 1));
          pageInput.value = String(clamped);
        }
        await refreshStagePdfPage();
      }
    } catch {
      // Fallback stage box remains usable even if PDF page rasterizer is busy.
    }
  }

  function close() {
    pendingSignedBytes = null;
    if (activePdfDoc?.destroy) {
      void activePdfDoc.destroy().catch(() => {});
      activePdfDoc = null;
    }
    document.getElementById('pdf-sign-modal')?.classList.add('hidden');
  }

  function setMethod(method) {
    const drawingMode = method === 'draw';
    document.getElementById('pdf-sign-draw-pane')?.classList.toggle('hidden', !drawingMode);
    document.getElementById('pdf-sign-image-pane')?.classList.toggle('hidden', drawingMode);
    document.getElementById('pdf-sign-draw-tab')?.classList.toggle('active', drawingMode);
    document.getElementById('pdf-sign-image-tab')?.classList.toggle('active', !drawingMode);
    updateStageSignatureGraphic();
  }

  async function readImage(file) {
    if (!file || !['image/png', 'image/jpeg'].includes(file.type)) {
      Utils.toast('Choose a PNG or JPG/JPEG signature image', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      Utils.toast('Signature image must be 10 MB or smaller', 'error');
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasValidImageSignature(bytes, file.type)) {
      imageBytes = null;
      imageMime = null;
      imagePreview = null;
      Utils.toast('The selected image appears malformed or corrupted', 'error');
      return;
    }
    const blob = new Blob([bytes], { type: file.type });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    try {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
    const canvas = document.getElementById('pdf-sign-image-preview');
    canvas.classList.remove('hidden');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    ctx.drawImage(img, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    imageBytes = bytes;
    imageMime = file.type;
    imagePreview = { width: img.naturalWidth, height: img.naturalHeight };
    if (imageStageUrl) URL.revokeObjectURL(imageStageUrl);
    imageStageUrl = URL.createObjectURL(new Blob([bytes], { type: file.type }));
    invalidateReview();
    updateStageSignatureGraphic();
  }

  async function buildSignedPdf() {
    const method = document.getElementById('pdf-sign-image-pane')?.classList.contains('hidden') ? 'draw' : 'image';
    const canvas = document.getElementById(method === 'draw' ? 'pdf-sign-canvas' : 'pdf-sign-image-preview');
    if (method === 'draw' && !strokes.some(stroke => stroke.length > 1)) {
      Utils.toast('Draw a signature before applying', 'error');
      return null;
    }
    if (method === 'image' && !imageBytes) {
      Utils.toast('Choose a signature image before applying', 'error');
      return null;
    }
    if (!window.PDFLib) {
      Utils.toast('PDF signing library could not be loaded', 'error');
      return null;
    }
    const loaded = await loadCurrentBookBytes();
    const book = loaded?.book;
    const sourceBytes = loaded?.bytes;
    if (!book || book.format !== 'pdf') {
      Utils.toast('Open a PDF before signing', 'error');
      return null;
    }
    if (!sourceBytes) {
      Utils.toast('The PDF file is unavailable', 'error');
      return null;
    }

    const { PDFDocument } = PDFLib;
    const pdf = await PDFDocument.load(sourceBytes, { updateMetadata: false });
    let signatureBytes;
    let signatureWidth;
    let signatureHeight;
    if (method === 'draw') {
      signatureBytes = await new Promise(resolve => canvas.toBlob(blob => blob.arrayBuffer().then(resolve), 'image/png'));
      signatureBytes = new Uint8Array(signatureBytes);
      signatureWidth = canvas.width;
      signatureHeight = canvas.height;
    } else {
      signatureBytes = imageBytes;
      signatureWidth = imagePreview.width;
      signatureHeight = imagePreview.height;
    }

    const pageNumber = Math.max(1, Math.min(pdf.getPageCount(), Number(document.getElementById('pdf-sign-page').value) || 1));
    const page = pdf.getPage(pageNumber - 1);
    const size = page.getSize();
    const image = method === 'image' && imageMime === 'image/jpeg'
      ? await pdf.embedJpg(signatureBytes)
      : await pdf.embedPng(signatureBytes);
    const requestedWidth = Math.max(60, Math.min(360, Number(document.getElementById('pdf-sign-width').value) || 180));
    const naturalRatio = signatureHeight ? signatureWidth / signatureHeight : 1;
    const width = requestedWidth;
    const height = width / naturalRatio;
    const xRatio = (Number(document.getElementById('pdf-sign-x').value) || 50) / 100;
    const yRatio = (Number(document.getElementById('pdf-sign-y').value) || 80) / 100;
    const point = placement(size.width, size.height, page.getRotation().angle, xRatio, yRatio, width, height);
    page.drawImage(image, { x: point.x, y: point.y, width, height });

    const saved = await pdf.save({ useObjectStreams: true });
    const verified = await PDFDocument.load(saved, { updateMetadata: false });
    if (!verified || verified.getPageCount() !== pdf.getPageCount()) {
      Utils.toast('Signed PDF verification failed', 'error');
      return null;
    }
    return { book, saved, pageNumber, pageCount: pdf.getPageCount() };
  }

  async function applyAndPreview() {
    const result = await buildSignedPdf();
    if (!result) return;
    pendingSignedBytes = result;
    const reviewCanvas = document.getElementById('pdf-sign-review-canvas');
    const reviewMeta = document.getElementById('pdf-sign-review-meta');
    if (reviewMeta) {
      reviewMeta.textContent = `Signed page ${result.pageNumber} of ${result.pageCount} verified (${Math.round(result.saved.byteLength / 1024)} KB).`;
    }
    if (reviewCanvas && typeof PdfAdapter !== 'undefined' && PdfAdapter.loadPdfJs) {
      try {
        const pdfjsLib = await PdfAdapter.loadPdfJs();
        const reviewDoc = await pdfjsLib.getDocument({ data: result.saved.slice() }).promise;
        reviewCanvas.width = 420;
        reviewCanvas.height = 540;
        await renderPdfPageToCanvas(reviewDoc, result.pageNumber, reviewCanvas);
        await reviewDoc.destroy();
      } catch {
        // Metadata verdict remains displayed even if review canvas rasterizer fails.
      }
    }
    setStep('review');
  }

  async function confirm() {
    const built = pendingSignedBytes || await buildSignedPdf();
    if (!built) return;
    const saveResult = await window.noveraDesktop.saveSignedPdfDialog(defaultSignedName(built.book.title || built.book.name));
    if (saveResult.canceled) return;
    const writeResult = await window.noveraDesktop.writeSignedPdf(saveResult.filePath, built.saved, built.book.sourcePath || '');
    if (!writeResult.success) {
      Utils.toast(writeResult.error || 'Could not save the signed PDF', 'error');
      return;
    }
    close();
    Utils.toast('Signed PDF saved. The original PDF was preserved.', 'success');
  }

  function bind() {
    document.getElementById('sign-pdf-btn')?.addEventListener('click', () => { void open(); });
    document.getElementById('pdf-sign-close-btn')?.addEventListener('click', close);
    document.getElementById('pdf-sign-cancel-btn')?.addEventListener('click', close);
    document.getElementById('pdf-sign-back-btn')?.addEventListener('click', () => setStep('edit'));
    document.getElementById('pdf-sign-draw-tab')?.addEventListener('click', () => setMethod('draw'));
    document.getElementById('pdf-sign-image-tab')?.addEventListener('click', () => setMethod('image'));
    document.getElementById('pdf-sign-image-btn')?.addEventListener('click', () => document.getElementById('pdf-sign-image-input')?.click());
    document.getElementById('pdf-sign-image-input')?.addEventListener('change', event => {
      void readImage(event.target.files?.[0]).catch(() => Utils.toast('The selected image could not be read', 'error'));
    });
    document.getElementById('pdf-sign-undo-btn')?.addEventListener('click', () => {
      strokes.pop();
      const canvas = document.getElementById('pdf-sign-canvas');
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#10131a';
      strokes.forEach(stroke => {
        for (let i = 1; i < stroke.length; i++) {
          ctx.beginPath();
          ctx.moveTo(stroke[i - 1].x, stroke[i - 1].y);
          ctx.lineTo(stroke[i].x, stroke[i].y);
          ctx.stroke();
        }
      });
      invalidateReview();
      updateStageSignatureGraphic();
    });
    document.getElementById('pdf-sign-clear-btn')?.addEventListener('click', () => {
      strokes = [];
      const canvas = document.getElementById('pdf-sign-canvas');
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      invalidateReview();
      updateStageSignatureGraphic();
    });
    document.getElementById('pdf-sign-apply-btn')?.addEventListener('click', () => {
      const btn = document.getElementById('pdf-sign-apply-btn');
      btn.disabled = true;
      void applyAndPreview().finally(() => { btn.disabled = false; });
    });
    document.getElementById('pdf-sign-confirm-btn')?.addEventListener('click', () => {
      const btn = document.getElementById('pdf-sign-confirm-btn');
      btn.disabled = true;
      void confirm().finally(() => { btn.disabled = false; });
    });
    document.getElementById('pdf-sign-page')?.addEventListener('change', () => {
      invalidateReview();
      void refreshStagePdfPage();
    });
    ['pdf-sign-width', 'pdf-sign-x', 'pdf-sign-y'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', () => {
        invalidateReview();
        syncStagePreview();
      });
    });
    const stage = document.getElementById('pdf-sign-stage');
    if (stage) {
      let dragging = false;
      const moveBox = (event) => {
        if (!dragging) return;
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.max(5, Math.min(95, Math.round(((event.clientX - rect.left) / rect.width) * 100)));
        const y = Math.max(5, Math.min(95, Math.round(((event.clientY - rect.top) / rect.height) * 100)));
        const xInput = document.getElementById('pdf-sign-x');
        const yInput = document.getElementById('pdf-sign-y');
        if (xInput) xInput.value = String(x);
        if (yInput) yInput.value = String(y);
        syncStagePreview();
      };
      stage.addEventListener('pointerdown', (event) => { dragging = true; moveBox(event); });
      window.addEventListener('pointermove', moveBox);
      window.addEventListener('pointerup', () => { dragging = false; });
    }
  }

  return { init: bind, open, close, placement, defaultSignedName, hasValidImageSignature };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PdfSigning;
