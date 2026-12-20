const { contextBridge, ipcRenderer } = require('electron');

const desktopApi = {
  isDesktop: true,
  platform: process.platform,

  // Native Windows File Dialogs
  openFileDialog: () => ipcRenderer.invoke('dialog:open-files'),
  openDirectFileDialog: () => ipcRenderer.invoke('dialog:open-direct-file'),
  saveSignedPdfDialog: (defaultName) => ipcRenderer.invoke('dialog:save-signed-pdf', defaultName),
  writeSignedPdf: (filePath, buffer, sourcePath) => ipcRenderer.invoke('fs:write-signed-pdf', { filePath, buffer, sourcePath }),
  openFolderDialog: () => ipcRenderer.invoke('dialog:open-folder'),

  // Windows Explorer / Shell Integration
  showInExplorer: (filePath) => ipcRenderer.invoke('shell:show-in-folder', filePath),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

  // Storage Management
  saveBookToStorage: (fileName, arrayBuffer, storageId) => ipcRenderer.invoke('fs:save-book', { fileName, storageId, buffer: arrayBuffer }),
  deleteBookFromStorage: (storageId) => ipcRenderer.invoke('fs:delete-book', storageId),
  getStoragePath: () => ipcRenderer.invoke('fs:get-storage-path'),
  readBookFile: (filePath) => ipcRenderer.invoke('fs:read-book', filePath),
  readManagedBook: (storageId, fingerprint, fileSize) => ipcRenderer.invoke('fs:read-managed-book', { storageId, fingerprint, fileSize }),
  listManagedBooks: () => ipcRenderer.invoke('fs:list-managed-books'),
  inspectManagedBook: (storageId) => ipcRenderer.invoke('fs:inspect-managed-book', { storageId }),
  deleteOrphanFiles: (storageIds, referencedIds) => ipcRenderer.invoke('fs:delete-orphan-files', { storageIds, referencedIds }),

  // Native Electron fullscreen & print
  toggleNativeFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  renderPrintPreview: (options) => ipcRenderer.invoke('reader:render-print-preview', options),
  savePrintPdf: (options) => ipcRenderer.invoke('reader:save-print-pdf', options),
  printDocument: (options) => ipcRenderer.invoke('reader:print', options),
  isNativeFullscreen: () => ipcRenderer.invoke('window:is-fullscreen'),

  // Window Controls
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  maximizeWindow: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onWindowMaximizedChanged: (callback) => {
    ipcRenderer.on('window-maximized-changed', (_event, isMax) => callback(Boolean(isMax)));
  },

  // Metadata
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  writeClipboardText: (text) => ipcRenderer.invoke('clipboard:write-text', text),
  lookupWord: (word) => ipcRenderer.invoke('dictionary:lookup', word),
  listDictionaryPacks: () => ipcRenderer.invoke('dictionary:list-packs'),
  importDictionaryPack: () => ipcRenderer.invoke('dictionary:import-pack'),
  removeDictionaryPack: (id) => ipcRenderer.invoke('dictionary:remove-pack', id),

  // Listen for file opened by Windows Explorer / CLI / Drag to app
  onOpenFile: (callback) => {
    ipcRenderer.on('open-file-from-os', (_event, filePath) => callback(filePath));
  },
  onOpenFiles: (callback) => {
    ipcRenderer.on('open-files-from-os', (_event, filePaths) => callback(filePaths));
  },
  openDefaultAppsSettings: () => ipcRenderer.invoke('system:open-default-apps'),
  signalRendererReady: () => ipcRenderer.invoke('app:signal-renderer-ready'),
  getPendingOpenFile: () => ipcRenderer.invoke('app:get-pending-file'),
  getPendingOpenFiles: () => ipcRenderer.invoke('app:get-pending-files'),
  hasPendingOpenFile: () => ipcRenderer.invoke('app:has-pending-file'),
  revokePendingBookFile: (filePath) => ipcRenderer.invoke('fs:revoke-pending-book', filePath),
  extractRarArchive: (buffer) => ipcRenderer.invoke('archive:extract-rar', buffer),
  parseXlsb: (buffer) => ipcRenderer.invoke('xlsb:parse', buffer),
  decodeHeif: (buffer) => ipcRenderer.invoke('heif:decode', buffer),
  openArchiveDialog: () => ipcRenderer.invoke('dialog:open-archive'),
  inspectArchive: (filePathOrDescriptor) => ipcRenderer.invoke('archive:inspect', filePathOrDescriptor),
  extractArchiveFiles: (options) => ipcRenderer.invoke('archive:extract', options),
  importManagedArchive: (options) => ipcRenderer.invoke('archive:import-managed', options),
  listManagedArchiveEntries: (options) => ipcRenderer.invoke('archive:list-entries', options),
  extractArchiveEntryTemp: (options) => ipcRenderer.invoke('archive:extract-entry-temp', options),
  readArchiveTempFile: (tempPath) => ipcRenderer.invoke('archive:read-temp-file', tempPath),
  cleanupArchiveTemp: (tempPath) => ipcRenderer.invoke('archive:cleanup-temp', tempPath),
  deleteManagedArchive: (storageId) => ipcRenderer.invoke('archive:delete-managed', storageId),
  onNativeFullscreenChanged: (callback) => {
    ipcRenderer.on('native-fullscreen-changed', (_event, isFullscreen) => callback(Boolean(isFullscreen)));
  }
};

// Expose under official Lirune branding and maintain noveraDesktop alias for compatibility
contextBridge.exposeInMainWorld('liruneDesktop', desktopApi);
contextBridge.exposeInMainWorld('noveraDesktop', desktopApi);
