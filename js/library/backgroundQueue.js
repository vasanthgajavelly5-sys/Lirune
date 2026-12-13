/**
 * Lirune Reader — Background Import Queue Controller
 * Extracted from Library to keep batch queue UI and state modular.
 */

const LibraryBackgroundQueue = (() => {
  let queue = [];
  let autoHideTimer = null;
  let cancelHandler = null;
  let cancelChoicesOpen = false;
  let filterMode = 'all';

  function syncFilterButtons() {
    document.getElementById('queue-filter-all')?.classList.toggle('active', filterMode === 'all');
    document.getElementById('queue-filter-imported')?.classList.toggle('active', filterMode === 'imported');
  }

  function renderQueueModal() {
    const listEl = document.getElementById('import-queue-list');
    if (!listEl) return;
    syncFilterButtons();
    const visible = filterMode === 'imported'
      ? queue.filter(i => i.status === 'completed' || i.status === 'done')
      : queue;
    if (visible.length === 0) {
      const msg = filterMode === 'imported' ? 'No successfully imported files in this queue.' : 'No files in import queue.';
      listEl.innerHTML = `<div style="text-align:center;padding:24px;color:var(--text-tertiary);">${msg}</div>`;
      syncCancelControls(queue.some(i => i.status === 'pending' || i.status === 'importing'));
      return;
    }
    listEl.innerHTML = visible.map(item => {
      let badgeHtml = '';
      if (item.status === 'pending') {
        badgeHtml = '<span class="import-queue-badge pending">Queued</span>';
      } else if (item.status === 'importing') {
        badgeHtml = '<span class="import-queue-badge importing"><span class="import-queue-spinner" style="width:10px;height:10px;"></span> Importing</span>';
      } else if (item.status === 'completed' || item.status === 'done') {
        badgeHtml = '<span class="import-queue-badge completed">✓ Successfully Imported</span>';
      } else if (item.status === 'cancelled') {
        badgeHtml = '<span class="import-queue-badge cancelled">Cancelled</span>';
      } else {
        badgeHtml = `<span class="import-queue-badge error" title="${Utils.escapeAttr(item.error || 'Failed')}">✗ Failed</span>`;
      }
      return `
        <div class="import-queue-item">
          <div class="import-queue-item-info">
            <span class="import-queue-item-name" title="${Utils.escapeAttr(item.name)}">${Utils.escapeHTML(item.name)}</span>
            <span class="import-queue-item-meta">${item.size ? Utils.formatBytes(item.size) : ''}${item.error ? ` • ${Utils.escapeHTML(item.error)}` : ''}</span>
          </div>
          ${badgeHtml}
        </div>
      `;
    }).join('');
    const hasActive = queue.some(i => i.status === 'pending' || i.status === 'importing');
    syncCancelControls(hasActive);
  }

  function syncCancelControls(hasActive) {
    const cancelBtn = document.getElementById('cancel-import-queue-btn');
    const choices = document.getElementById('import-queue-cancel-choices');
    if (!hasActive) {
      cancelChoicesOpen = false;
      cancelBtn?.classList.add('hidden');
      choices?.classList.add('hidden');
      return;
    }
    cancelBtn?.classList.toggle('hidden', cancelChoicesOpen);
    choices?.classList.toggle('hidden', !cancelChoicesOpen);
  }

  function updatePill() {
    const pill = document.getElementById('import-queue-pill');
    const textEl = document.getElementById('import-queue-text');
    if (!pill || !textEl) return;
    const activeOrPending = queue.filter(i => i.status === 'pending' || i.status === 'importing');
    const completed = queue.filter(i => i.status === 'completed' || i.status === 'done').length;
    const cancelled = queue.filter(i => i.status === 'cancelled').length;
    const total = queue.length;

    if (activeOrPending.length > 0) {
      clearTimeout(autoHideTimer);
      pill.classList.remove('hidden');
      textEl.textContent = `Importing ${completed + 1}/${total}`;
    } else if (total > 0) {
      textEl.textContent = cancelled > 0 ? `Stopped ${completed}/${total}` : `Imported ${completed}/${total}`;
      clearTimeout(autoHideTimer);
      autoHideTimer = setTimeout(() => {
        pill.classList.add('hidden');
        queue = [];
      }, 5000);
    } else {
      pill.classList.add('hidden');
    }
    renderQueueModal();
  }

  function enqueue(files) {
    clearTimeout(autoHideTimer);
    cancelChoicesOpen = false;
    const newItems = Array.from(files).map((f, i) => ({
      id: `q_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      name: f.name || 'Book',
      size: f.size || 0,
      status: 'pending'
    }));
    queue.push(...newItems);
    updatePill();
    return newItems;
  }

  function setStatus(id, status, error) {
    const item = queue.find(i => i.id === id);
    if (item) {
      item.status = status;
      if (error) item.error = error;
    }
    updatePill();
  }

  function setCancelHandler(handler) {
    cancelHandler = typeof handler === 'function' ? handler : null;
  }

  function markCancelled(ids, includeAllBatch = false) {
    const idSet = new Set(ids || []);
    for (const item of queue) {
      if (!idSet.has(item.id)) continue;
      if (includeAllBatch || item.status === 'pending' || item.status === 'importing') {
        item.status = 'cancelled';
      }
    }
    cancelChoicesOpen = false;
    updatePill();
  }

  async function triggerCancel(mode) {
    cancelChoicesOpen = false;
    syncCancelControls(false);
    const handler = cancelHandler;
    if (handler) await handler(mode);
  }

  function openModal() {
    const modal = document.getElementById('import-queue-modal');
    if (!modal) return;
    cancelChoicesOpen = false;
    renderQueueModal();
    modal.classList.remove('hidden');
  }

  function closeModal() {
    const modal = document.getElementById('import-queue-modal');
    if (!modal) return;
    cancelChoicesOpen = false;
    modal.classList.add('hidden');
  }

  function clear() {
    queue = queue.filter(i => i.status === 'pending' || i.status === 'importing');
    updatePill();
    closeModal();
  }

  function init() {
    const pill = document.getElementById('import-queue-pill');
    pill?.addEventListener('click', openModal);
    document.getElementById('close-import-queue-btn')?.addEventListener('click', closeModal);
    document.getElementById('dismiss-import-queue-btn')?.addEventListener('click', clear);
    document.getElementById('cancel-import-queue-btn')?.addEventListener('click', () => {
      cancelChoicesOpen = true;
      renderQueueModal();
    });
    document.getElementById('import-continue-btn')?.addEventListener('click', () => {
      cancelChoicesOpen = false;
      renderQueueModal();
    });
    document.getElementById('import-stop-keep-btn')?.addEventListener('click', () => {
      void triggerCancel('stop-keep');
    });
    document.getElementById('import-cancel-all-btn')?.addEventListener('click', () => {
      void triggerCancel('cancel-all');
    });
    document.getElementById('queue-filter-all')?.addEventListener('click', () => {
      filterMode = 'all';
      renderQueueModal();
    });
    document.getElementById('queue-filter-imported')?.addEventListener('click', () => {
      filterMode = 'imported';
      renderQueueModal();
    });
    document.getElementById('import-queue-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'import-queue-modal') closeModal();
    });
  }

  return { enqueue, setStatus, setCancelHandler, markCancelled, updatePill, openModal, closeModal, init };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LibraryBackgroundQueue;
}
