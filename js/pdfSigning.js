const PdfSigning = (() => {
  let strokes = [];
  let currentStroke = null;
  let imageBytes = null;
  let imageMime = null;
  let imagePreview = null;
  let drawing = false;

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
    const end = () => { drawing = false; currentStroke = null; };
    if (canvas.dataset.bound) return;
    canvas.dataset.bound = '1';
    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function open() {
    const modal = document.getElementById('pdf-sign-modal');
    if (!modal) return;
    strokes = [];
    imageBytes = null;
    imageMime = null;
    imagePreview = null;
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
  }

  function close() {
    document.getElementById('pdf-sign-modal')?.classList.add('hidden');
  }

  function setMethod(method) {
    const drawing = method === 'draw';
    document.getElementById('pdf-sign-draw-pane')?.classList.toggle('hidden', !drawing);
    document.getElementById('pdf-sign-image-pane')?.classList.toggle('hidden', drawing);
    document.getElementById('pdf-sign-draw-tab')?.classList.toggle('active', drawing);
    document.getElementById('pdf-sign-image-tab')?.classList.toggle('active', !drawing);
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
  }

  async function confirm() {
    const method = document.getElementById('pdf-sign-image-pane')?.classList.contains('hidden') ? 'draw' : 'image';
    const canvas = document.getElementById(method === 'draw' ? 'pdf-sign-canvas' : 'pdf-sign-image-preview');
    if (method === 'draw' && !strokes.some(stroke => stroke.length > 1)) {
      Utils.toast('Draw a signature before saving', 'error');
      return;
    }
    if (method === 'image' && !imageBytes) {
      Utils.toast('Choose a signature image before saving', 'error');
      return;
    }
    if (!window.PDFLib) {
      Utils.toast('PDF signing library could not be loaded', 'error');
      return;
    }
    const book = await App.getCurrentBook();
    if (!book || book.format !== 'pdf') {
      Utils.toast('Open a PDF before signing', 'error');
      return;
    }
    let sourceBytes;
    if (book.fileData) sourceBytes = new Uint8Array(book.fileData);
    else if (book.storageId && window.noveraDesktop?.readManagedBook) {
      sourceBytes = new Uint8Array(await window.noveraDesktop.readManagedBook(book.storageId, book.fingerprint, book.fileSize));
    } else {
      Utils.toast('The PDF file is unavailable', 'error');
      return;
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
      return;
    }
    const saveResult = await window.noveraDesktop.saveSignedPdfDialog(defaultSignedName(book.title || book.name));
    if (saveResult.canceled) return;
    const writeResult = await window.noveraDesktop.writeSignedPdf(saveResult.filePath, saved, book.sourcePath || '');
    if (!writeResult.success) {
      Utils.toast(writeResult.error || 'Could not save the signed PDF', 'error');
      return;
    }
    close();
    Utils.toast('Signed PDF saved. The original PDF was preserved.', 'success');
  }

  function bind() {
    document.getElementById('sign-pdf-btn')?.addEventListener('click', open);
    document.getElementById('pdf-sign-close-btn')?.addEventListener('click', close);
    document.getElementById('pdf-sign-cancel-btn')?.addEventListener('click', close);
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
    });
    document.getElementById('pdf-sign-clear-btn')?.addEventListener('click', () => {
      strokes = [];
      const canvas = document.getElementById('pdf-sign-canvas');
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    });
    document.getElementById('pdf-sign-confirm-btn')?.addEventListener('click', () => {
      document.getElementById('pdf-sign-confirm-btn').disabled = true;
      void confirm().finally(() => { document.getElementById('pdf-sign-confirm-btn').disabled = false; });
    });
    ['pdf-sign-width', 'pdf-sign-x', 'pdf-sign-y'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', syncStagePreview);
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
