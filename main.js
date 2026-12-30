const electron = require('electron');
const { app, BrowserWindow, dialog, shell, ipcMain, session } = electron;

// If invoked as the primary script while ELECTRON_RUN_AS_NODE is active in the environment,
// strip the flag and re-spawn cleanly into standard Electron runtime.
if (require.main === module && (!app || typeof app.whenReady !== 'function')) {
  const { execFile, spawn } = require('child_process');
  const electronExe = typeof electron === 'string' ? electron : process.execPath;
  const cleanEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  delete cleanEnv.ELECTRON_NO_ASAR;
  const child = spawn(electronExe, [__dirname, ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: cleanEnv
  });
  child.on('exit', (code) => process.exit(code || 0));
  return;
}
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const { pathToFileURL } = require('url');
const JSZip = require('jszip');
const crypto = require('crypto');
const zlib = require('zlib');
const { fingerprintBuffer, storageIdForFingerprint, isStorageId } = require('./scripts/storage-contract');
const ArchiveIndex = require('./shared/archiveIndex');
const ZipSafety = require('./shared/zipSafety');
const { ZipLimitError } = ZipSafety;

if (process.platform === 'win32' && app?.setAppUserModelId) {
  app.setAppUserModelId('com.novera.reader');
}

// Formats the application can open. Kept in sync with js/formats.js; the
// renderer performs the authoritative content-based detection.
let SUPPORTED_EXTENSIONS = ['epub', 'pdf', 'txt', 'html', 'htm', 'fb2', 'cbz', 'docx', 'odt', 'rtf', 'md', 'markdown', 'fbz', 'mobi', 'azw', 'azw3', 'cbr', 'doc', 'chm', 'djvu', 'djv'];
try {
  const BookFormat = require('./js/formats.js');
  if (BookFormat && typeof BookFormat.importExtensions === 'function') {
    SUPPORTED_EXTENSIONS = [...new Set([...SUPPORTED_EXTENSIONS, ...BookFormat.importExtensions(), 'cbt', 'cb7', 'zip', 'ppt', 'png', 'jpg', 'jpeg', 'tiff', 'tif', 'prc', 'kf8'])];
  }
} catch (e) {
  console.warn('Could not load formats from js/formats.js:', e.message);
}
const OPENABLE_EXTENSIONS = [...SUPPORTED_EXTENSIONS];
const ARCHIVE_EXTENSIONS = ['zip', '7z', 'rar'];
const ARCHIVE_INSPECT_EXCLUDED_EXTS = new Set(['xhtml']);

const MAX_BOOK_FILE_SIZE = 512 * 1024 * 1024; // 512MB
const MAX_ZIP_ENTRIES = 10000;
const MAX_ZIP_SINGLE_ENTRY_SIZE = 64 * 1024 * 1024; // 64MB
const MAX_ZIP_AGGREGATE_BYTES = 512 * 1024 * 1024; // 512MB
const MAX_FOLDER_IMPORT_FILES = 2000;
const MAX_HEIF_PIXELS = 100_000_000; // 100 megapixels

let mainWindow = null;
let dictionaryPromise = null;
let userDictionariesCache = null;
let pendingOpenFile = null;
let isRendererReady = false;
let nowFn = () => Date.now();
const pendingBookReadPaths = new Map();
const pendingSignedPdfSaves = new Map();
const PENDING_PATH_TTL_MS = 5 * 60 * 1000;
const SIGNED_PDF_SAVE_TTL_MS = 5 * 60 * 1000;
const MAX_AUTHORIZED_PATHS = 4096;

function normalizePath(p) {
  if (typeof p !== 'string' || !p) return '';
  return path.resolve(p).toLowerCase();
}

function getAuthEntryTimestamp(entry) {
  if (typeof entry === 'number') return entry;
  return entry && typeof entry.timestamp === 'number' ? entry.timestamp : 0;
}

function pruneExpiredAuthorizations(now = nowFn()) {
  for (const [k, entry] of pendingBookReadPaths) {
    if (entry && entry.session) continue;
    if (now - getAuthEntryTimestamp(entry) > PENDING_PATH_TTL_MS) {
      pendingBookReadPaths.delete(k);
    }
  }
}

function authorizeBookPath(p, options = {}) {
  const canonical = normalizePath(p);
  if (!canonical) return;
  const now = nowFn();
  pruneExpiredAuthorizations(now);
  const existing = pendingBookReadPaths.get(canonical);
  const sessionScoped = Boolean(options?.session ?? (existing && typeof existing === 'object' && existing.session));
  if (pendingBookReadPaths.has(canonical)) {
    pendingBookReadPaths.delete(canonical);
  }
  while (pendingBookReadPaths.size >= MAX_AUTHORIZED_PATHS) {
    const oldestKey = pendingBookReadPaths.keys().next().value;
    if (oldestKey === undefined) break;
    pendingBookReadPaths.delete(oldestKey);
  }
  pendingBookReadPaths.set(canonical, { timestamp: now, session: sessionScoped });
}

function isBookPathAuthorized(p) {
  const canonical = normalizePath(p);
  if (!canonical || !pendingBookReadPaths.has(canonical)) return false;
  const entry = pendingBookReadPaths.get(canonical);
  const now = nowFn();
  if (!entry?.session && now - getAuthEntryTimestamp(entry) > PENDING_PATH_TTL_MS) {
    pendingBookReadPaths.delete(canonical);
    return false;
  }
  return true;
}

function touchAuthorizedBookPath(p) {
  const canonical = normalizePath(p);
  if (!canonical || !pendingBookReadPaths.has(canonical)) return false;
  const entry = pendingBookReadPaths.get(canonical);
  const now = nowFn();
  if (!entry?.session && now - getAuthEntryTimestamp(entry) > PENDING_PATH_TTL_MS) {
    pendingBookReadPaths.delete(canonical);
    return false;
  }
  pendingBookReadPaths.delete(canonical);
  pendingBookReadPaths.set(canonical, { timestamp: now, session: Boolean(entry?.session) });
  return true;
}

function finalizeAuthorizedBookRead(p) {
  const canonical = normalizePath(p);
  if (!canonical || !pendingBookReadPaths.has(canonical)) return false;
  const entry = pendingBookReadPaths.get(canonical);
  if (entry?.session) {
    return touchAuthorizedBookPath(canonical);
  }
  return consumeAuthorizedBookPath(canonical);
}

function consumeAuthorizedBookPath(p) {
  const canonical = normalizePath(p);
  if (!canonical || !pendingBookReadPaths.has(canonical)) return false;
  const entry = pendingBookReadPaths.get(canonical);
  pendingBookReadPaths.delete(canonical);
  if (!entry?.session && nowFn() - getAuthEntryTimestamp(entry) > PENDING_PATH_TTL_MS) {
    return false;
  }
  return true;
}

function revokeAuthorizedBookPath(p) {
  const canonical = normalizePath(p);
  if (canonical) pendingBookReadPaths.delete(canonical);
}

function authorizeSignedPdfSave(senderId, filePath) {
  const key = senderId ?? 0;
  const resolved = path.resolve(filePath);
  const now = nowFn();
  for (const [k, entry] of pendingSignedPdfSaves) {
    if (now - entry.timestamp > SIGNED_PDF_SAVE_TTL_MS) pendingSignedPdfSaves.delete(k);
  }
  while (pendingSignedPdfSaves.size >= 64) {
    const oldest = pendingSignedPdfSaves.keys().next().value;
    if (oldest === undefined) break;
    pendingSignedPdfSaves.delete(oldest);
  }
  pendingSignedPdfSaves.set(key, { filePath: resolved, timestamp: now });
  return resolved;
}

function consumeSignedPdfSave(senderId, targetPath) {
  const key = senderId ?? 0;
  const entry = pendingSignedPdfSaves.get(key);
  pendingSignedPdfSaves.delete(key);
  if (!entry) return false;
  if (nowFn() - entry.timestamp > SIGNED_PDF_SAVE_TTL_MS) return false;
  return normalizePath(targetPath) === normalizePath(entry.filePath);
}

function toValidPdfBuffer(input) {
  if (!input) return null;
  if (Buffer.isBuffer(input)) return input;
  if (input instanceof ArrayBuffer) return Buffer.from(input);
  if (ArrayBuffer.isView(input)) return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

// Single instance lock — checked at startup, side effects run only when lock is acquired.
const gotTheLock = app?.requestSingleInstanceLock ? app.requestSingleInstanceLock() : true;
const ipcRegistrations = [];

function registerHandle(channel, fn) {
  ipcRegistrations.push(['handle', channel, fn]);
}

function registerOn(channel, fn) {
  ipcRegistrations.push(['on', channel, fn]);
}

function registerIpcHandlers() {
  for (const [kind, channel, fn] of ipcRegistrations) {
    ipcMain[kind](channel, fn);
  }
}

let pendingOpenFiles = [];
let coldLaunchCaptured = false;

function extractBookArgs(args) {
  if (!Array.isArray(args)) return [];
  const files = [];
  for (const rawArg of args) {
    if (typeof rawArg !== 'string') continue;
    let arg = rawArg.trim();
    if ((arg.startsWith('"') && arg.endsWith('"')) || (arg.startsWith("'") && arg.endsWith("'"))) {
      arg = arg.slice(1, -1).trim();
    }
    if (!arg || arg.startsWith('--') || arg.startsWith('-')) continue;
    const ext = path.extname(arg).slice(1).toLowerCase();
    if (!OPENABLE_EXTENSIONS.includes(ext)) continue;
    try {
      if (fs.existsSync(arg) && fs.statSync(arg).isFile()) {
        const resolved = path.resolve(arg);
        if (!files.includes(resolved)) {
          files.push(resolved);
        }
      }
    } catch (_) { }
  }
  return files;
}

function extractBookArg(args) {
  const files = extractBookArgs(args);
  return files.length > 0 ? files[0] : null;
}

// Extract initial book argument only when this instance owns the lock (done in registerPrimaryLifecycle).
function captureColdLaunchFiles(argv = process.argv) {
  coldLaunchCaptured = true;
  const coldLaunchFiles = extractBookArgs(argv);
  if (coldLaunchFiles.length > 0) {
    for (const f of coldLaunchFiles) {
      authorizeBookPath(f);
    }
    pendingOpenFile = coldLaunchFiles[0];
    pendingOpenFiles = [...coldLaunchFiles];
  }
}

function dispatchOpenFiles(filePaths) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) return;
  for (const f of filePaths) {
    authorizeBookPath(f);
  }
  if (!mainWindow || !isRendererReady) {
    pendingOpenFiles = [...new Set([...pendingOpenFiles, ...filePaths])];
    pendingOpenFile = pendingOpenFiles[0];
    return;
  }
  mainWindow.webContents.send('open-files-from-os', filePaths);
  mainWindow.webContents.send('open-file-from-os', filePaths[0]);
}

function dispatchOpenFile(filePath) {
  if (!filePath) return;
  dispatchOpenFiles([filePath]);
}

function isManagedBookPath(filePath) {
  if (typeof filePath !== 'string') return false;
  const storageDir = path.resolve(getBooksStorageDir());
  const resolvedPath = path.resolve(filePath);
  const relativePath = path.relative(storageDir, resolvedPath);
  return Boolean(relativePath) && relativePath !== '..' && !relativePath.startsWith(`..${path.sep}`) && !path.isAbsolute(relativePath);
}

// Ensure AppData storage directory exists
function getBooksStorageDir() {
  const booksDir = path.join(app.getPath('userData'), 'books');
  if (!fs.existsSync(booksDir)) {
    fs.mkdirSync(booksDir, { recursive: true });
  }
  return booksDir;
}

function getArchivesStorageDir() {
  const dir = path.join(app.getPath('userData'), 'archives');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getArchiveTempDir() {
  const dir = path.join(app.getPath('userData'), 'archive-temp');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

const activeArchiveTempFiles = new Set();

function safeRemovePath(targetPath) {
  try {
    if (targetPath && fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    }
  } catch (e) {
    console.warn('Archive temp cleanup skipped:', e?.message);
  }
}

function cleanupArchiveTempPath(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath) return false;
  const root = path.resolve(getArchiveTempDir());
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(root + path.sep)) return false;
  activeArchiveTempFiles.delete(resolved);
  safeRemovePath(resolved);
  const parentDir = path.dirname(resolved);
  if (parentDir !== root && parentDir.startsWith(root + path.sep)) {
    safeRemovePath(parentDir);
  }
  return true;
}

function cleanupAllArchiveTemps() {
  activeArchiveTempFiles.clear();
  try {
    const dir = path.join(app.getPath('userData'), 'archive-temp');
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir)) {
        safeRemovePath(path.join(dir, entry));
      }
    }
  } catch (e) {
    console.warn('Cleanup archive temp directory failed:', e?.message);
  }
}

function getManagedArchivePath(storageId) {
  if (typeof storageId !== 'string' || !/^[a-f0-9]{64}\.(zip|7z|rar)$/i.test(storageId)) {
    throw new Error('Invalid managed archive identity');
  }
  return path.join(getArchivesStorageDir(), storageId);
}

function getStoragePath(storageId) {
  if (!isStorageId(storageId)) {
    throw new Error('Invalid managed book identity');
  }
  return path.join(getBooksStorageDir(), storageId);
}

const EXPECTED_SHELL_PATH = path.resolve(__dirname, 'index.html');
const EXPECTED_SHELL_URL = pathToFileURL(EXPECTED_SHELL_PATH).href;

function isExpectedShellUrl(targetUrl) {
  if (typeof targetUrl !== 'string' || !targetUrl) return false;
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'file:') return false;
    let targetPath = decodeURIComponent(parsed.pathname);
    targetPath = targetPath.replace(/^\/([A-Za-z]:)/, '$1');
    return path.resolve(targetPath).toLowerCase() === EXPECTED_SHELL_PATH.toLowerCase();
  } catch {
    return false;
  }
}

function isValidExternalHttpUrl(parsed) {
  if (!parsed || !(parsed instanceof URL)) return false;
  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') return false;
  // Disallow userinfo (credential injection / spoofing)
  if (parsed.username || parsed.password) return false;
  if (!parsed.hostname || parsed.hostname.trim() === '') return false;
  return true;
}

function classifyNavigation(targetUrl) {
  if (typeof targetUrl !== 'string' || !targetUrl) return 'deny';
  try {
    const parsed = new URL(targetUrl);
    if (isValidExternalHttpUrl(parsed)) {
      return 'external';
    }
    if (isExpectedShellUrl(targetUrl)) {
      return 'allow';
    }
    return 'deny';
  } catch {
    return 'deny';
  }
}

function isTrustedSender(event) {
  const frame = event?.senderFrame;
  if (!frame || !frame.url || !frame.url.startsWith('file://')) return false;
  return isExpectedShellUrl(frame.url);
}

function requireTrustedSender(event) {
  if (!isTrustedSender(event)) throw new Error('Untrusted IPC sender');
}

function writeManagedBook(storageId, buffer) {
  const destination = getStoragePath(storageId);
  if (fs.existsSync(destination)) {
    const existing = fs.readFileSync(destination);
    if (fingerprintBuffer(existing) === fingerprintBuffer(buffer)) return destination;
    throw new Error('Managed storage identity already belongs to different content');
  }
  const temporary = `${destination}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temporary, buffer, { flag: 'wx' });
    fs.renameSync(temporary, destination);
  } catch (error) {
    if (fs.existsSync(temporary)) {
      try { fs.unlinkSync(temporary); } catch (_) { }
    }
    if (fs.existsSync(destination)) {
      const existing = fs.readFileSync(destination);
      if (fingerprintBuffer(existing) === fingerprintBuffer(buffer)) return destination;
    }
    throw error;
  }
  return destination;
}

// Window state storage
function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function normalizeWindowState(state, displays) {
  const defaults = { width: 1280, height: 850, isMaximized: false };
  if (!state || typeof state !== 'object') return defaults;
  const width = Math.max(960, Number(state.width) || 1280);
  const height = Math.max(640, Number(state.height) || 850);
  const isMaximized = Boolean(state.isMaximized);
  const hasPos = Number.isFinite(state.x) && Number.isFinite(state.y);
  if (!hasPos) {
    return { width, height, isMaximized };
  }
  const displayList = Array.isArray(displays) ? displays : [];
  if (displayList.length > 0) {
    const winLeft = state.x;
    const winTop = state.y;
    const winRight = winLeft + width;
    const winBottom = winTop + height;
    const onScreen = displayList.some((d) => {
      const area = d?.workArea || d?.bounds;
      if (!area) return false;
      const overlapX = Math.min(winRight, area.x + area.width) - Math.max(winLeft, area.x);
      const overlapY = Math.min(winBottom, area.y + area.height) - Math.max(winTop, area.y);
      return overlapX >= 100 && overlapY >= 50;
    });
    if (!onScreen) {
      return { ...defaults };
    }
  }
  return { x: state.x, y: state.y, width, height, isMaximized };
}

function loadWindowState() {
  let raw = null;
  try {
    const file = getWindowStatePath();
    if (fs.existsSync(file)) {
      raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
    }
  } catch (e) {
    console.warn('Could not load window state:', e.message);
  }
  let displays = [];
  try {
    displays = typeof electron.screen?.getAllDisplays === 'function' ? electron.screen.getAllDisplays() : [];
  } catch (_) { }
  return normalizeWindowState(raw, displays);
}

function saveWindowState(win) {
  try {
    if (!win) return;
    const isMaximized = win.isMaximized();
    const bounds = win.getNormalBounds();
    const state = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized
    };
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save window state:', e.message);
  }
}

function openValidatedExternalUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return Promise.resolve({ success: false, error: 'Invalid URL' });
  }
  if (/[\u0000-\u001f\u007f\\]/.test(rawUrl)) {
    return Promise.resolve({ success: false, error: 'Disallowed characters in URL' });
  }
  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return Promise.resolve({ success: false, error: 'Malformed URL' });
  }
  if (!isValidExternalHttpUrl(parsed)) {
    return Promise.resolve({ success: false, error: 'Disallowed URL scheme or format' });
  }
  const runOpen = async () => {
    await shell.openExternal(parsed.href);
    return { success: true, href: parsed.href };
  };
  if (options.confirm === false) {
    return runOpen();
  }
  return dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Cancel', 'Open in browser'],
    defaultId: 0,
    cancelId: 0,
    title: 'Open external link?',
    message: 'Lirune is offline-only. Open this link in your system browser?',
    detail: parsed.href
  }).then(({ response }) => {
    if (response === 1) return runOpen();
    return { success: false, cancelled: true, error: 'User cancelled opening external link' };
  }).catch(() => ({ success: false, error: 'Confirmation dialog failed' }));
}

function createWindow() {
  const state = loadWindowState();

  const iconPath = path.join(__dirname, 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width || 1280,
    height: state.height || 850,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: '#EEECF8',
    icon: iconPath,
    show: false,
    title: 'Lirune Reader — A calm home for your books',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true
    }
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  // Load the application
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Safety fallback: ensure window becomes visible even if ready-to-show is delayed by GPU/system
  const showFallbackTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  }, 3000);

  mainWindow.once('ready-to-show', () => {
    clearTimeout(showFallbackTimer);
    mainWindow.show();

    // If a book was passed at launch before createWindow, dispatch only if not already drained by signalRendererReady.
    const initialFile = pendingOpenFile || (coldLaunchCaptured ? null : extractBookArg(process.argv));
    if (initialFile) {
      pendingOpenFile = path.resolve(initialFile);
      authorizeBookPath(pendingOpenFile);
      if (isRendererReady) {
        dispatchOpenFile(pendingOpenFile);
        pendingOpenFile = null;
      }
    }
  });

  // Save window dimensions on close
  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('native-fullscreen-changed', true);
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('native-fullscreen-changed', false);
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window-maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window-maximized-changed', false);
  });

  // Disallow automatic external navigation on top-level will-navigate (prevents hostile auto-redirects)
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const action = classifyNavigation(url);
    if (action === 'allow') {
      return;
    }
    event.preventDefault();
  });

  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (typeof url === 'string') {
      void openValidatedExternalUrl(url, { confirm: true });
    }
    return { action: 'deny' };
  });
}

// -------------------------------------------------------------
// IPC Handlers
// -------------------------------------------------------------

// Native Windows File Dialog
registerHandle('dialog:open-files', async (event) => {
  requireTrustedSender(event);
  if (!mainWindow) return { canceled: true, files: [] };

  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select a book',
    buttonLabel: 'Import to Lirune Reader',
    filters: [
      { name: 'Supported books & archives', extensions: [...SUPPORTED_EXTENSIONS, ...ARCHIVE_EXTENSIONS] },
      { name: 'Supported books', extensions: SUPPORTED_EXTENSIONS },
      { name: 'Book archives (*.zip, *.7z, *.rar)', extensions: ARCHIVE_EXTENSIONS },
      { name: 'EPUB eBooks (*.epub)', extensions: ['epub'] },
      { name: 'PDF documents (*.pdf)', extensions: ['pdf'] },
      { name: 'Word documents (*.docx)', extensions: ['docx'] },
      { name: 'Comic archives (*.cbz, *.cbr)', extensions: ['cbz', 'cbr'] },
      { name: 'Text and HTML (*.txt, *.html, *.htm, *.md)', extensions: ['txt', 'html', 'htm', 'md', 'markdown'] },
      { name: 'FictionBook (*.fb2, *.fbz)', extensions: ['fb2', 'fbz'] },
      { name: 'All Files (*.*)', extensions: ['*'] }
    ],
    properties: ['openFile', 'multiSelections']
  });

  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true, files: [] };
  }

  const descriptors = [];
  const errors = [];
  for (const filePath of result.filePaths) {
    try {
      const resolved = path.resolve(filePath);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        authorizeBookPath(resolved, { session: true });
        descriptors.push({
          name: path.basename(resolved),
          path: resolved,
          size: fs.statSync(resolved).size
        });
      }
    } catch (e) {
      console.error('Error reading file info:', filePath, e);
      errors.push({ name: path.basename(filePath), error: e.message });
    }
  }

  return { canceled: false, files: descriptors, errors };
});

registerHandle('dialog:save-signed-pdf', async (event, defaultName) => {
  requireTrustedSender(event);
  const senderId = event.sender?.id ?? 0;
  if (!mainWindow) {
    pendingSignedPdfSaves.delete(senderId);
    return { canceled: true, filePath: null };
  }
  const safeName = typeof defaultName === 'string' && /^[^<>:"/\\|?*\x00-\x1F]+\.pdf$/i.test(defaultName)
    ? defaultName
    : 'document-signed.pdf';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save signed PDF copy',
    defaultPath: path.join(app.getPath('documents'), safeName),
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePath) {
    pendingSignedPdfSaves.delete(senderId);
    return { canceled: true, filePath: null };
  }
  const resolved = authorizeSignedPdfSave(senderId, result.filePath);
  return { canceled: false, filePath: resolved };
});

registerHandle('dialog:open-direct-file', async (event) => {
  requireTrustedSender(event);
  if (!mainWindow) return { canceled: true, file: null };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a book directly',
    buttonLabel: 'Open',
    filters: [
      { name: 'Supported books', extensions: SUPPORTED_EXTENSIONS },
      { name: 'EPUB eBooks (*.epub)', extensions: ['epub'] },
      { name: 'PDF documents (*.pdf)', extensions: ['pdf'] },
      { name: 'All Files (*.*)', extensions: ['*'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true, file: null };
  }
  const resolved = path.resolve(result.filePaths[0]);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return { canceled: true, file: null };
  }
  authorizeBookPath(resolved, { session: true });
  return {
    canceled: false,
    file: { name: path.basename(resolved), path: resolved, size: fs.statSync(resolved).size }
  };
});

registerHandle('fs:write-signed-pdf', async (event, payload) => {
  requireTrustedSender(event);
  const { filePath, buffer, sourcePath } = payload || {};
  const senderId = event.sender?.id ?? 0;
  const pdfBuf = toValidPdfBuffer(buffer);
  if (typeof filePath !== 'string' || !filePath || !pdfBuf || pdfBuf.length === 0 || pdfBuf.length > MAX_BOOK_FILE_SIZE) {
    pendingSignedPdfSaves.delete(senderId);
    return { success: false, error: 'Invalid signed PDF data' };
  }
  const resolved = path.resolve(filePath);
  if (!consumeSignedPdfSave(senderId, resolved)) {
    return { success: false, error: 'Destination path was not chosen in the save dialog' };
  }
  if (path.extname(resolved).toLowerCase() !== '.pdf') {
    return { success: false, error: 'The destination must be a PDF file' };
  }
  if (typeof sourcePath === 'string' && sourcePath && path.resolve(sourcePath).toLowerCase() === resolved.toLowerCase()) {
    return { success: false, error: 'Choose a new filename so the original PDF stays intact' };
  }
  try {
    await fs.promises.writeFile(resolved, pdfBuf);
    return { success: true, filePath: resolved };
  } catch (err) {
    return { success: false, error: err.message || 'Could not save the signed PDF' };
  }
});

// Native Windows Folder Dialog (batch import with controlled streaming memory)
registerHandle('dialog:open-folder', async (event) => {
  requireTrustedSender(event);
  if (!mainWindow) return { canceled: true, files: [] };

  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Folder Containing Books',
    buttonLabel: 'Import Folder',
    properties: ['openDirectory']
  });

  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true, files: [] };
  }

  const dirPath = result.filePaths[0];
  const descriptors = [];
  const errors = [];
  const queue = [dirPath];

  try {
    while (queue.length > 0) {
      const currentDir = queue.shift();
      let entries;
      try {
        entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
      } catch (e) {
        errors.push({ name: currentDir, error: e.message });
        continue;
      }
      for (const entry of entries) {
        if (descriptors.length >= MAX_FOLDER_IMPORT_FILES) {
          errors.push({ name: currentDir, error: `Folder import capped at ${MAX_FOLDER_IMPORT_FILES} books to prevent resource exhaustion.` });
          queue.length = 0;
          break;
        }
        const full = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name.startsWith('.')) continue;
          queue.push(full);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).slice(1).toLowerCase();
          if (SUPPORTED_EXTENSIONS.includes(ext) || ARCHIVE_EXTENSIONS.includes(ext)) {
            try {
              const resolved = path.resolve(full);
              authorizeBookPath(resolved, { session: true });
              const stats = await fs.promises.stat(resolved);
              descriptors.push({
                name: entry.name,
                path: resolved,
                size: stats.size
              });
            } catch (e) {
              errors.push({ name: full, error: e.message });
            }
          }
        }
      }
    }
  } catch (e) {
    console.error('Folder scan error:', e);
  }

  return { canceled: false, files: descriptors, errors };
});

async function validateZipSafety(zip, options = {}) {
  return ZipSafety.validateZipEntriesBounded(zip, {
    maxEntries: options.maxEntries ?? MAX_ZIP_ENTRIES,
    maxEntryBytes: options.maxEntryBytes ?? MAX_ZIP_SINGLE_ENTRY_SIZE,
    maxAggregateBytes: options.maxAggregateBytes ?? MAX_ZIP_AGGREGATE_BYTES,
    traversalCheck: ArchiveIndex.hasTraversalSegment,
    allowTraversalSkip: Boolean(options.allowTraversalSkip),
    entryCountMessage: `Archive exceeds maximum entry count limit (${options.maxEntries ?? MAX_ZIP_ENTRIES})`,
    traversalMessage: 'Archive contains potentially dangerous file path',
  });
}

/**
 * Validate an imported file.
 * EPUB gets the full OCF/DRM check; every other supported format is checked
 * against its file signature so a renamed file is rejected up front.
 */
async function validateBookBuffer(buffer, extension = '') {
  if (!buffer || buffer.length === 0) {
    throw new Error('The file is empty');
  }
  if (buffer.length > MAX_BOOK_FILE_SIZE) {
    throw new Error(`File exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB)`);
  }
  const isZip = buffer.length >= 4 && buffer.readUInt32BE(0) === 0x504b0304;
  const ext = String(extension || '').toLowerCase();

  // The declared extension is checked first: EPUB, CBZ, DOCX, and ODT are ZIP containers
  if (ext === 'cbz') {
    if (!isZip) throw new Error('Not a readable ZIP archive');
    const zip = await JSZip.loadAsync(buffer);
    await validateZipSafety(zip);
    const nonDirEntries = Object.values(zip.files).filter(name => !name.dir);
    if (nonDirEntries.length === 0) {
      throw new Error('The comic archive is empty');
    }
    const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.jxl'];
    const hasImage = nonDirEntries.some(e => IMAGE_EXTS.some(x => e.name.toLowerCase().endsWith(x)));
    if (!hasImage) {
      throw new Error('Not a valid comic archive: no image files found');
    }
    return true;
  }
  if (ext === 'docx') {
    if (!isZip) throw new Error('Not a readable Word (.docx) document');
    const zip = await JSZip.loadAsync(buffer);
    await validateZipSafety(zip);
    if (!zip.file('word/document.xml')) {
      throw new Error('Not a valid Word (.docx) document');
    }
    return true;
  }
  if (ext === 'odt') {
    if (!isZip) throw new Error('Not a readable OpenDocument (.odt) document');
    const zip = await JSZip.loadAsync(buffer);
    await validateZipSafety(zip);
    if (!zip.file('content.xml')) {
      throw new Error('Not a valid OpenDocument (.odt) document');
    }
    return true;
  }
  if (ext === 'epub' || (isZip && !ext)) {
    return validateEpubBuffer(buffer);
  }
  if (ext === 'pdf' || (!ext && buffer.slice(0, 5).toString('latin1') === '%PDF-')) {
    if (buffer.slice(0, 5).toString('latin1') !== '%PDF-') throw new Error('Not a readable PDF document');
    return true;
  }
  if (ext === 'rtf') {
    const head = buffer.slice(0, 16).toString('latin1').trimStart();
    if (!head.startsWith('{\\rtf')) {
      throw new Error('Not a valid Rich Text Format (.rtf) document');
    }
    return true;
  }
  if (ext === 'fb2') {
    const headText = buffer.slice(0, 1024).toString('utf-8');
    if (!headText.includes('<FictionBook') && !headText.includes('<fictionbook')) {
      throw new Error('Not a valid FictionBook (.fb2) document');
    }
    return true;
  }
  if (ext === 'fbz') {
    if (!isZip) throw new Error('Not a readable ZIP archive');
    const zip = await JSZip.loadAsync(buffer);
    await validateZipSafety(zip);
    const hasFb2 = Object.keys(zip.files).some(name => name.toLowerCase().endsWith('.fb2'));
    if (!hasFb2) {
      throw new Error('Not a valid FictionBook archive: no .fb2 file found inside');
    }
    return true;
  }
  if (['mobi', 'azw', 'azw3'].includes(ext)) {
    if (buffer.length < 68) throw new Error('Not a valid Kindle/MOBI file: header too short');
    const name = buffer.slice(60, 68).toString('latin1');
    const isPalm = name === 'BOOKMOBI' || name === 'TEXtREAd';
    if (!isPalm) throw new Error('Not a valid Kindle/MOBI document');
    return true;
  }
  if (ext === 'cbr') {
    if (buffer.length < 7) throw new Error('Not a valid RAR archive: header too short');
    const isRar = buffer[0] === 0x52 && buffer[1] === 0x61 && buffer[2] === 0x72 && buffer[3] === 0x21 && buffer[4] === 0x1A && buffer[5] === 0x07;
    if (!isRar) throw new Error('Not a valid RAR archive (.cbr)');
    return true;
  }
  if (ext === 'doc') {
    if (buffer.length < 128) throw new Error('Not a valid Word (.doc) document: file too small');
    const isOle = buffer.length >= 8 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0 &&
      buffer[4] === 0xa1 && buffer[5] === 0xb1 && buffer[6] === 0x1a && buffer[7] === 0xe1;
    const isWordBinary = buffer.length >= 2 && (
      (buffer[0] === 0xdb && buffer[1] === 0xa5) ||
      (buffer[0] === 0xdc && buffer[1] === 0xa5) ||
      (buffer[0] === 0xfe && buffer[1] === 0x37) ||
      (buffer[0] === 0x00 && buffer[1] === 0x05)
    );
    if (!isOle && !isWordBinary) throw new Error('Not a valid Word (.doc) document');
    return true;
  }
  if (ext === 'chm') {
    if (buffer.length < 100) throw new Error('Not a valid Compiled HTML Help (.chm) file: buffer too small');
    const isItsf = buffer[0] === 0x49 && buffer[1] === 0x54 && buffer[2] === 0x53 && buffer[3] === 0x46;
    if (!isItsf) throw new Error('Not a valid Compiled HTML Help (.chm) file');
    return true;
  }
  if (['djvu', 'djv'].includes(ext)) {
    if (buffer.length < 12) throw new Error('Not a valid DjVu file: buffer too small');
    const isDjvu = buffer[0] === 0x41 && buffer[1] === 0x54 && buffer[2] === 0x26 && buffer[3] === 0x54;
    if (!isDjvu) throw new Error('Not a valid DjVu document');
    return true;
  }
  if (['txt', 'html', 'htm', 'md', 'markdown'].includes(ext)) {
    return true;
  }
  if (ext === 'zip') {
    throw new Error(`Unsupported archive format (.zip). Only EPUB, CBZ, DOCX, ODT, and FBZ archives are supported.`);
  }
  if (SUPPORTED_EXTENSIONS.includes(ext)) {
    return true;
  }
  if (isZip) {
    throw new Error(`Unsupported archive format${ext ? ` (.${ext})` : ''}. Only EPUB, CBZ, DOCX, ODT, and FBZ archives are supported.`);
  }
  throw new Error(`Unsupported file type${ext ? ` (.${ext})` : ''}`);
}

async function validateEpubBuffer(buffer) {
  if (!buffer || buffer.length < 4 || buffer.readUInt32BE(0) !== 0x504b0304) {
    throw new Error('Not a readable ZIP archive');
  }
  const zip = await JSZip.loadAsync(buffer);
  await validateZipSafety(zip);
  if (zip.file('META-INF/rights.xml')) throw new Error('DRM-protected EPUBs are not supported');
  if (zip.file('META-INF/encryption.xml')) throw new Error('Encrypted EPUB resources are not supported');
  const container = zip.file('META-INF/container.xml');
  if (!container) throw new Error('Missing META-INF/container.xml');
  const containerXml = await ZipSafety.readZipEntryBounded(container, {
    type: 'text',
    maxEntryBytes: MAX_ZIP_SINGLE_ENTRY_SIZE,
    maxAggregateBytes: MAX_ZIP_AGGREGATE_BYTES,
  });
  const rootfile = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
  if (!rootfile || !zip.file(rootfile[1])) throw new Error('Missing EPUB package document (OPF)');
  return true;
}

// Reveal in Windows File Explorer
registerHandle('shell:show-in-folder', (event, targetPath) => {
  requireTrustedSender(event);
  let managedPath = targetPath;
  try {
    managedPath = getStoragePath(targetPath);
  } catch {
    if (!isManagedBookPath(targetPath)) return false;
  }
  if (fs.existsSync(managedPath)) {
    shell.showItemInFolder(managedPath);
    return true;
  }
  return false;
});

// Save copy of book in AppData storage
registerHandle('fs:save-book', async (event, { fileName, storageId, buffer }) => {
  requireTrustedSender(event);
  try {
    const extension = typeof fileName === 'string' ? path.extname(fileName).slice(1).toLowerCase() : '';
    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      throw new Error(`Unsupported file type${extension ? ` (.${extension})` : ''}`);
    }
    const bookBuffer = Buffer.from(buffer);
    await validateBookBuffer(bookBuffer, extension);
    const fingerprint = fingerprintBuffer(bookBuffer);
    const safeStorageId = storageId || storageIdForFingerprint(fingerprint, extension);
    if (safeStorageId !== storageIdForFingerprint(fingerprint, extension)) throw new Error('Storage identity does not match file content');
    const destPath = writeManagedBook(safeStorageId, bookBuffer);
    return { success: true, storageId: safeStorageId, fingerprint, fileSize: bookBuffer.length, originalName: path.basename(fileName) };
  } catch (e) {
    console.error('Failed to persist book to disk:', e);
    return { success: false, error: e.message };
  }
});

// Delete book from disk
registerHandle('fs:delete-book', (event, storageId) => {
  requireTrustedSender(event);
  try {
    const managedPath = getStoragePath(storageId);
    if (fs.existsSync(managedPath)) {
      fs.unlinkSync(managedPath);
      return true;
    }
  } catch (e) {
    console.error('Error deleting book file:', e);
  }
  return false;
});

// Extract image files from RAR (.cbr) archive
registerHandle('archive:extract-rar', async (event, arrayBuffer) => {
  requireTrustedSender(event);
  try {
    const { ArchiveReader, libarchiveWasm } = require('libarchive-wasm');
    const buf = Buffer.from(arrayBuffer);
    if (buf.length > MAX_BOOK_FILE_SIZE) throw new Error('CBR exceeds maximum file size');

    const mod = await libarchiveWasm();
    const i8 = new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const reader = new ArchiveReader(mod, i8);

    const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.jxl'];
    const entries = [];
    let totalBytes = 0;

    try {
      if (reader.hasEncryptedData?.() === true) {
        throw new Error('Encrypted or password-protected archives are not supported');
      }

      for (const entry of reader.entries()) {
        if (entry.isEncrypted?.()) {
          throw new Error('Encrypted or password-protected archives are not supported');
        }
        if (entry.getFiletype?.() === 'DIRECTORY') {
          entry.skipData?.();
          continue;
        }

        const rawName = entry.getPathname?.() || '';
        // Validate against path traversal
        if (ArchiveIndex.hasTraversalSegment(rawName)) {
          entry.skipData?.();
          continue;
        }
        const isImg = IMAGE_EXTS.some(ext => rawName.toLowerCase().endsWith(ext));
        if (!isImg) {
          entry.skipData?.();
          continue;
        }

        const size = entry.getSize?.() || 0;
        if (size > MAX_ZIP_SINGLE_ENTRY_SIZE) {
          throw new Error('CBR contains an oversized image file');
        }

        let data;
        try {
          data = entry.readData();
        } catch (e) {
          if (entry.isEncrypted?.() || /encrypted/i.test(e.message)) {
            throw new Error('Encrypted or password-protected archives are not supported');
          }
          throw e;
        }
        if (!data) continue;

        if (data.byteLength > MAX_ZIP_SINGLE_ENTRY_SIZE) {
          throw new Error('CBR contains an oversized image file');
        }
        totalBytes += data.byteLength;
        if (totalBytes > MAX_ZIP_AGGREGATE_BYTES) {
          throw new Error('CBR archive expansion limit exceeded');
        }

        entries.push({
          name: rawName,
          buffer: Buffer.from(data.buffer, data.byteOffset, data.byteLength)
        });
      }
    } finally {
      reader.free();
    }

    return { success: true, entries };
  } catch (err) {
    console.error('Failed to extract RAR archive:', err);
    return { success: false, error: err.message || 'Failed to read RAR archive' };
  }
});

// Parse binary Excel (.xlsb) workbook
registerHandle('xlsb:parse', async (event, arrayBuffer) => {
  requireTrustedSender(event);
  try {
    const { parseXlsb } = await import('xlsb-parser');
    const buf = Buffer.from(arrayBuffer);
    if (buf.length > MAX_BOOK_FILE_SIZE) throw new Error('XLSB exceeds maximum file size');
    return await parseXlsb(buf, { maxRowsPerSheet: 5000, maxZipBytes: 64 * 1024 * 1024 });
  } catch (err) {
    console.error('Failed to parse XLSB workbook:', err);
    throw err;
  }
});

// Decode HEIF / HEIC raster image
registerHandle('heif:decode', async (event, arrayBuffer) => {
  requireTrustedSender(event);
  try {
    const libheif = require('libheif-js');
    const buf = Buffer.from(arrayBuffer);
    if (buf.length > MAX_BOOK_FILE_SIZE) throw new Error('Image exceeds maximum file size');
    const decoder = new libheif.HeifDecoder();
    const images = decoder.decode(buf);
    if (!images?.length) throw new Error('This image contains no readable frames.');
    const image = images[0];
    const width = image.get_width();
    const height = image.get_height();
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width * height > MAX_HEIF_PIXELS) {
      throw new Error('This image is too large to decode safely (exceeds 100 megapixel limit).');
    }
    const imageData = { data: new Uint8ClampedArray(width * height * 4) };
    await new Promise((resolve, reject) => image.display(imageData, r => r ? resolve(r) : reject(new Error('Could not decode HEIF image.'))));
    return { width, height, rgba: imageData.data.buffer };
  } catch (err) {
    console.error('Failed to decode HEIF image:', err);
    throw err;
  }
});

// Parse Outlook compound (.msg) message safely in main process
registerHandle('msg:parse', async (event, arrayBuffer) => {
  requireTrustedSender(event);
  try {
    const { Msg } = require('msg-parser');
    const properties = require('msg-parser/dist/property/KnownProperties.js');
    const buf = Buffer.from(arrayBuffer);
    if (buf.length > MAX_BOOK_FILE_SIZE) throw new Error('MSG exceeds maximum file size');
    const message = Msg.fromUint8Array(buf);
    const read = (property) => {
      try { return message.getProperty(property) || ''; } catch { return ''; }
    };
    const subject = read(properties.PidTagSubject) || read(properties.PidTagNormalizedSubject) || '';
    const sender = read(properties.PidTagSenderSmtpAddress) || read(properties.PidTagSenderName) || '';
    const recipients = read(properties.PidTagDisplayTo) || '';
    const cc = read(properties.PidTagDisplayCc) || '';
    let html = read(properties.PidTagBodyHtml) || '';
    if (!html && properties.PidTagHtml) {
      const rawHtml = read(properties.PidTagHtml);
      if (rawHtml && typeof rawHtml !== 'string' && rawHtml.length > 0) {
        html = new TextDecoder('utf-8', { fatal: false }).decode(Uint8Array.from(rawHtml));
      } else if (typeof rawHtml === 'string') {
        html = rawHtml;
      }
    }
    const body = read(properties.PidTagBody) || '';
    let rawAttachments = [];
    try {
      rawAttachments = typeof message.attachments === 'function'
        ? (message.attachments() || [])
        : (message.getFileData?.attachments || []);
    } catch {}
    const attachments = Array.isArray(rawAttachments)
      ? rawAttachments.map((a) => ({
          fileName: a?.fileName || a?.name || (typeof a?.getProperty === 'function' ? a.getProperty(properties.PidTagAttachLongFilename) : '') || 'attachment'
        }))
      : [];
    return { subject, sender, recipients, cc, html, body, attachments };
  } catch (err) {
    console.error('Failed to parse MSG message:', err);
    throw err;
  }
});

/**
 * Inspect an archive buffer (ZIP, 7z, RAR) and return a list of contained book files.
 * Validates against path traversal and only returns files matching SUPPORTED_EXTENSIONS.
 */
async function inspectArchiveBuffer(buffer, archiveName = '', limits = {}) {
  if (!buffer || buffer.length === 0) {
    throw new Error('Archive buffer is empty');
  }
  const ext = (path.extname(archiveName) || '').slice(1).toLowerCase();
  const isZip = ext === 'zip' || (buffer[0] === 0x50 && buffer[1] === 0x4b);
  const maxEntries = limits.maxEntries ?? MAX_ZIP_ENTRIES;
  const maxEntryBytes = limits.maxEntryBytes ?? MAX_ZIP_SINGLE_ENTRY_SIZE;
  const maxAggregateBytes = limits.maxAggregateBytes ?? MAX_ZIP_AGGREGATE_BYTES;

  if (isZip) {
    try {
      const zip = await JSZip.loadAsync(buffer);
      ZipSafety.validateZipStructure(zip, { maxEntries, allowTraversalSkip: true });
      const aggregate = { totalBytes: 0 };
      const books = [];
      for (const [relPath, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        if (ArchiveIndex.hasTraversalSegment(relPath)) continue;
        const normalized = relPath.replace(/\\/g, '/');
        if (normalized.startsWith('__MACOSX/') || normalized.includes('/.') || normalized.startsWith('.')) continue;
        const entryExt = (path.extname(normalized) || '').slice(1).toLowerCase();
        if (SUPPORTED_EXTENSIONS.includes(entryExt) && !ARCHIVE_INSPECT_EXCLUDED_EXTS.has(entryExt)) {
          const { byteLength } = await ZipSafety.readZipEntryBounded(entry, {
            discardData: true,
            maxEntryBytes,
            maxAggregateBytes,
            aggregate,
          });
          books.push({
            path: relPath,
            name: path.basename(relPath),
            size: byteLength,
            ext: entryExt
          });
        }
      }
      return books;
    } catch (zipErr) {
      if (zipErr instanceof ZipLimitError || zipErr?.name === 'ZipLimitError') {
        throw zipErr;
      }
      console.warn('JSZip inspect failed, trying libarchive-wasm fallback:', zipErr?.message);
    }
  }

  // Libarchive-wasm reader (for 7z, rar, or non-standard zip)
  const { ArchiveReader, libarchiveWasm } = require('libarchive-wasm');
  const mod = await libarchiveWasm();
  const i8 = new Int8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const reader = new ArchiveReader(mod, i8);
  const books = [];

  try {
    if (reader.hasEncryptedData?.() === true) {
      throw new Error('Encrypted or password-protected archives are not supported');
    }
    for (const entry of reader.entries()) {
      if (entry.isEncrypted?.()) {
        throw new Error('Encrypted or password-protected archives are not supported');
      }
      const type = entry.getFiletype?.();
      if (type === 'DIRECTORY' || type === 'Directory') {
        entry.skipData?.();
        continue;
      }
      const relPath = entry.getPathname?.() || '';
      if (ArchiveIndex.hasTraversalSegment(relPath)) {
        entry.skipData?.();
        continue;
      }
      const normalized = relPath.replace(/\\/g, '/');
      if (!normalized || normalized.startsWith('__MACOSX/') || normalized.includes('/.') || normalized.startsWith('.')) {
        entry.skipData?.();
        continue;
      }
      const entryExt = (path.extname(normalized) || '').slice(1).toLowerCase();
      if (SUPPORTED_EXTENSIONS.includes(entryExt) && !ARCHIVE_INSPECT_EXCLUDED_EXTS.has(entryExt)) {
        books.push({
          path: relPath,
          name: path.basename(relPath),
          size: entry.getSize?.() || 0,
          ext: entryExt
        });
      }
      entry.skipData?.();
    }
  } finally {
    reader.free();
  }

  return books;
}

/**
 * Extract selected book files from an archive buffer (ZIP, 7z, RAR).
 * Validates each entry against path traversal, maximum size, and aggregate size limits.
 */
async function extractArchiveBuffer(buffer, selectedPaths = null, archiveName = '', limits = {}) {
  if (!buffer || buffer.length === 0) {
    throw new Error('Archive buffer is empty');
  }
  const ext = (path.extname(archiveName) || '').slice(1).toLowerCase();
  const isZip = ext === 'zip' || (buffer[0] === 0x50 && buffer[1] === 0x4b);
  const filterSet = Array.isArray(selectedPaths) && selectedPaths.length > 0 ? new Set(selectedPaths) : null;
  const maxEntries = limits.maxEntries ?? MAX_ZIP_ENTRIES;
  const maxEntryBytes = limits.maxEntryBytes ?? MAX_BOOK_FILE_SIZE;
  const maxAggregateBytes = limits.maxAggregateBytes ?? MAX_ZIP_AGGREGATE_BYTES;

  if (isZip) {
    try {
      const zip = await JSZip.loadAsync(buffer);
      ZipSafety.validateZipStructure(zip, { maxEntries, allowTraversalSkip: true });
      const extracted = [];
      const aggregate = { totalBytes: 0 };

      for (const [relPath, entry] of Object.entries(zip.files)) {
        if (filterSet && !filterSet.has(relPath)) continue;
        if (entry.dir) continue;
        if (ArchiveIndex.hasTraversalSegment(relPath)) continue;
        const normalized = relPath.replace(/\\/g, '/');
        if (normalized.startsWith('__MACOSX/') || normalized.includes('/.') || normalized.startsWith('.')) continue;
        const entryExt = (path.extname(normalized) || '').slice(1).toLowerCase();
        if (!SUPPORTED_EXTENSIONS.includes(entryExt) || ARCHIVE_INSPECT_EXCLUDED_EXTS.has(entryExt)) continue;

        const view = await ZipSafety.readZipEntryBounded(entry, {
          type: 'uint8array',
          maxEntryBytes,
          maxAggregateBytes,
          aggregate,
        });
        const buf = Buffer.from(view.buffer, view.byteOffset, view.byteLength);

        extracted.push({
          path: relPath,
          name: path.basename(relPath),
          size: buf.length,
          data: buf
        });
      }
      return extracted;
    } catch (zipErr) {
      if (zipErr instanceof ZipLimitError || zipErr?.name === 'ZipLimitError') {
        throw zipErr;
      }
      console.warn('JSZip extract failed, trying libarchive-wasm fallback:', zipErr?.message);
    }
  }

  // Libarchive-wasm reader
  const { ArchiveReader, libarchiveWasm } = require('libarchive-wasm');
  const mod = await libarchiveWasm();
  const i8 = new Int8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const reader = new ArchiveReader(mod, i8);
  const extracted = [];
  let totalExtractedBytes = 0;

  try {
    if (reader.hasEncryptedData?.() === true) {
      throw new Error('Encrypted or password-protected archives are not supported');
    }
    for (const entry of reader.entries()) {
      if (entry.isEncrypted?.()) {
        throw new Error('Encrypted or password-protected archives are not supported');
      }
      const relPath = entry.getPathname?.() || '';
      if (filterSet && !filterSet.has(relPath)) {
        entry.skipData?.();
        continue;
      }
      const type = entry.getFiletype?.();
      if (type === 'DIRECTORY' || type === 'Directory') {
        entry.skipData?.();
        continue;
      }
      if (ArchiveIndex.hasTraversalSegment(relPath)) {
        entry.skipData?.();
        continue;
      }
      const normalized = relPath.replace(/\\/g, '/');
      if (!normalized || normalized.startsWith('__MACOSX/') || normalized.includes('/.') || normalized.startsWith('.')) {
        entry.skipData?.();
        continue;
      }
      const entryExt = (path.extname(normalized) || '').slice(1).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.includes(entryExt) || ARCHIVE_INSPECT_EXCLUDED_EXTS.has(entryExt)) {
        entry.skipData?.();
        continue;
      }

      const data = entry.readData();
      if (!data) continue;
      if (data.byteLength > MAX_BOOK_FILE_SIZE) {
        throw new Error(`File "${path.basename(relPath)}" exceeds maximum allowed size`);
      }
      totalExtractedBytes += data.byteLength;
      if (totalExtractedBytes > MAX_ZIP_AGGREGATE_BYTES) {
        throw new Error('Archive total extracted size exceeds safety limit');
      }

      extracted.push({
        path: relPath,
        name: path.basename(relPath),
        size: data.byteLength,
        data: Buffer.from(data.buffer, data.byteOffset, data.byteLength)
      });
    }
  } finally {
    reader.free();
  }

  return extracted;
}

// Inspect archive contents for supported books (.zip, .7z, .rar)
registerHandle('archive:inspect', async (event, filePathOrDescriptor) => {
  requireTrustedSender(event);
  try {
    let filePath = typeof filePathOrDescriptor === 'string' ? filePathOrDescriptor : filePathOrDescriptor?.path;
    let fileBuffer = filePathOrDescriptor?.buffer;
    let archiveName = filePath ? path.basename(filePath) : (filePathOrDescriptor?.name || 'archive');

    if (filePath) {
      const resolved = path.resolve(filePath);
      if (!isBookPathAuthorized(resolved)) {
        return { success: false, error: 'Archive file was not authorized for access' };
      }
      let fd;
      try {
        fd = fs.openSync(resolved, 'r');
        const stats = fs.fstatSync(fd);
        if (!stats.isFile()) {
          return { success: false, error: 'Archive file does not exist' };
        }
        if (stats.size > MAX_BOOK_FILE_SIZE) {
          return { success: false, error: `Archive exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB)` };
        }
        fileBuffer = fs.readFileSync(fd);
        touchAuthorizedBookPath(resolved);
      } catch (err) {
        return { success: false, error: err.code === 'ENOENT' ? 'Archive file does not exist' : (err.message || 'Failed to read archive') };
      } finally {
        if (fd !== undefined) {
          try { fs.closeSync(fd); } catch { }
        }
      }
    } else if (fileBuffer) {
      if (fileBuffer.byteLength > MAX_BOOK_FILE_SIZE) {
        return { success: false, error: `Archive exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB)` };
      }
    } else {
      return { success: false, error: 'No archive file path or buffer provided' };
    }

    const books = await inspectArchiveBuffer(fileBuffer, archiveName);
    return {
      success: true,
      archiveName,
      archivePath: filePath ? path.resolve(filePath) : null,
      books,
      totalEntries: books.length
    };
  } catch (err) {
    console.error('Error inspecting archive:', err);
    return { success: false, error: err.message || 'Failed to inspect archive' };
  }
});

// Extract selected book files from an archive (.zip, .7z, .rar)
registerHandle('archive:extract', async (event, { filePath, buffer, selectedPaths, archiveName } = {}) => {
  requireTrustedSender(event);
  try {
    let fileBuffer = buffer;
    let resolvedName = archiveName;
    if (filePath) {
      const resolved = path.resolve(filePath);
      if (!isBookPathAuthorized(resolved)) {
        return { success: false, error: 'Archive file was not authorized for access' };
      }
      let fd;
      try {
        fd = fs.openSync(resolved, 'r');
        const stats = fs.fstatSync(fd);
        if (!stats.isFile()) {
          return { success: false, error: 'Archive file does not exist' };
        }
        if (stats.size > MAX_BOOK_FILE_SIZE) {
          return { success: false, error: 'Archive exceeds maximum supported size' };
        }
        fileBuffer = fs.readFileSync(fd);
        touchAuthorizedBookPath(resolved);
        if (!resolvedName) resolvedName = path.basename(resolved);
      } catch (err) {
        return { success: false, error: err.code === 'ENOENT' ? 'Archive file does not exist' : (err.message || 'Failed to read archive') };
      } finally {
        if (fd !== undefined) {
          try { fs.closeSync(fd); } catch { }
        }
      }
    }
    if (!fileBuffer) {
      return { success: false, error: 'No archive content provided' };
    }

    const files = await extractArchiveBuffer(fileBuffer, selectedPaths, resolvedName);
    return { success: true, files };
  } catch (err) {
    console.error('Error extracting archive:', err);
    return { success: false, error: err.message || 'Failed to extract archive' };
  }
});

// Dedicated archive file picker dialog
registerHandle('dialog:open-archive', async (event) => {
  requireTrustedSender(event);
  if (!mainWindow) return { canceled: true, file: null };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select a book archive',
    buttonLabel: 'Inspect Archive',
    filters: [
      { name: 'Book Archives (*.zip, *.7z, *.rar)', extensions: ARCHIVE_EXTENSIONS },
      { name: 'All Files (*.*)', extensions: ['*'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true, file: null };
  }
  const resolved = path.resolve(result.filePaths[0]);
  let resolvedStat;
  try {
    resolvedStat = fs.statSync(resolved);
  } catch {
    return { canceled: true, file: null };
  }
  if (!resolvedStat.isFile()) {
    return { canceled: true, file: null };
  }
  authorizeBookPath(resolved, { session: true });
  return {
    canceled: false,
    file: {
      name: path.basename(resolved),
      path: resolved,
      size: resolvedStat.size,
      isArchive: true
    }
  };
});

async function inspectManagedArchiveFile(managedPath, ext) {
  if (ext === 'zip') {
    const parsed = ArchiveIndex.parseZipCentralDirectory(managedPath, SUPPORTED_EXTENSIONS);
    return parsed;
  }
  // Open once and validate size via fstatSync on the handle to avoid path-based TOCTOU races.
  const fd = fs.openSync(managedPath, 'r');
  let buf;
  try {
    const stat = fs.fstatSync(fd);
    if (stat.size > MAX_BOOK_FILE_SIZE) {
      throw new Error(`Archive exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB)`);
    }
    buf = Buffer.allocUnsafe(stat.size);
    let offset = 0;
    while (offset < stat.size) {
      const read = fs.readSync(fd, buf, offset, stat.size - offset, offset);
      if (read === 0) break;
      offset += read;
    }
    if (offset !== stat.size) {
      buf = buf.subarray(0, offset);
    }
  } finally {
    fs.closeSync(fd);
  }
  const { ArchiveReader, libarchiveWasm } = require('libarchive-wasm');
  const mod = await libarchiveWasm();
  const i8 = new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  const reader = new ArchiveReader(mod, i8);
  const entries = [];
  let totalParsed = 0;
  let encryptedCount = 0;
  const rawNamesForPkgCheck = [];
  try {
    if (reader.hasEncryptedData?.() === true) {
      encryptedCount++;
    }
    for (const entry of reader.entries()) {
      totalParsed++;
      if (totalParsed > ArchiveIndex.MAX_ARCHIVE_LIST_ENTRIES) {
        throw new Error(`Archive exceeds maximum entry limit (${ArchiveIndex.MAX_ARCHIVE_LIST_ENTRIES}).`);
      }
      if (entry.isEncrypted?.()) encryptedCount++;
      const type = entry.getFiletype?.();
      if (type === 'DIRECTORY' || type === 'Directory') {
        entry.skipData?.();
        continue;
      }
      const normPath = ArchiveIndex.normalizeArchiveEntryPath(entry.getPathname?.() || '');
      if (!normPath) {
        entry.skipData?.();
        continue;
      }
      rawNamesForPkgCheck.push(normPath);
      if (ArchiveIndex.isNoiseArchivePath(normPath)) {
        entry.skipData?.();
        continue;
      }
      const baseName = normPath.includes('/') ? normPath.slice(normPath.lastIndexOf('/') + 1) : normPath;
      const dotIdx = baseName.lastIndexOf('.');
      const entryExt = dotIdx >= 0 ? baseName.slice(dotIdx + 1).toLowerCase() : '';
      const isNestedArchive = ARCHIVE_EXTENSIONS.includes(entryExt);
      const isBook = SUPPORTED_EXTENSIONS.includes(entryExt) && !ARCHIVE_EXTENSIONS.includes(entryExt);
      if (isBook || isNestedArchive) {
        entries.push({
          path: normPath,
          name: baseName,
          dir: normPath.includes('/') ? normPath.slice(0, normPath.lastIndexOf('/')) : '',
          size: entry.getSize?.() || 0,
          compressedSize: entry.getSize?.() || 0,
          method: 0,
          encrypted: Boolean(entry.isEncrypted?.()),
          unsupportedCompression: false,
          isNestedArchive,
          ext: entryExt
        });
      }
      entry.skipData?.();
    }
    ArchiveIndex.assertNotDisguisedPackage(rawNamesForPkgCheck, ext);
  } finally {
    reader.free();
  }
  return {
    format: ext,
    entries,
    totalEntriesParsed: totalParsed,
    supportedCount: entries.filter(e => !e.isNestedArchive).length,
    encryptedCount,
    unsupportedMethodCount: 0,
    rejectedTraversalCount: 0
  };
}

registerHandle('archive:import-managed', async (event, { filePath, fileName, buffer } = {}) => {
  requireTrustedSender(event);
  let tempStaging = null;
  let tempManagedCopy = null;
  try {
    const resolvedInput = filePath ? path.resolve(filePath) : null;
    const rawName = resolvedInput ? path.basename(resolvedInput) : path.basename(String(fileName || 'archive.zip'));
    const ext = (path.extname(rawName).slice(1) || 'zip').toLowerCase();
    if (!ARCHIVE_EXTENSIONS.includes(ext)) {
      throw new Error(`"${rawName}" is not a supported archive (.zip, .7z, .rar).`);
    }

    let fingerprint = '';
    let size = 0;
    let sourceForCopy = null;

    if (resolvedInput) {
      if (!isBookPathAuthorized(resolvedInput)) {
        throw new Error('Archive file was not authorized for access.');
      }
      const stat = fs.statSync(resolvedInput);
      size = stat.size;
      if (size === 0) throw new Error('Archive file is empty.');
      if (size > MAX_BOOK_FILE_SIZE) {
        throw new Error(`Archive exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB).`);
      }
      fingerprint = await streamFileFingerprint(resolvedInput);
      sourceForCopy = resolvedInput;
    } else if (buffer) {
      const buf = Buffer.from(buffer);
      size = buf.length;
      if (size === 0) throw new Error('Archive buffer is empty.');
      if (size > MAX_BOOK_FILE_SIZE) {
        throw new Error(`Archive exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB).`);
      }
      fingerprint = fingerprintBuffer(buf);
      tempStaging = path.join(getArchiveTempDir(), `stage_${Date.now()}_${fingerprint.slice(0, 8)}.${ext}`);
      fs.writeFileSync(tempStaging, buf);
      sourceForCopy = tempStaging;
    } else {
      throw new Error('No archive file provided.');
    }

    const storageId = `${fingerprint}.${ext}`;
    const managedPath = getManagedArchivePath(storageId);
    if (!fs.existsSync(managedPath)) {
      tempManagedCopy = `${managedPath}.${process.pid}.${Date.now()}.tmp`;
      fs.copyFileSync(sourceForCopy, tempManagedCopy);
      fs.renameSync(tempManagedCopy, managedPath);
      tempManagedCopy = null;
    }

    let summary;
    try {
      summary = await inspectManagedArchiveFile(managedPath, ext);
    } catch (inspectErr) {
      // Do not keep corrupted or executable-disguised archives in managed storage
      safeRemovePath(managedPath);
      throw inspectErr;
    }

    if (summary.encryptedCount > 0 && summary.supportedCount === 0) {
      safeRemovePath(managedPath);
      throw new Error('Encrypted or password-protected archives are not supported.');
    }

    return {
      success: true,
      archive: {
        id: `archive_${fingerprint.slice(0, 24)}`,
        storageId,
        originalName: rawName,
        title: rawName.replace(/\.(zip|7z|rar)$/i, ''),
        format: ext,
        size,
        fingerprint,
        sourcePath: resolvedInput || null,
        dateAdded: Date.now(),
        lastOpenedDate: Date.now(),
        availability: 'available',
        entryCount: summary.totalEntriesParsed,
        supportedBookCount: summary.supportedCount,
        encryptedCount: summary.encryptedCount,
        unsupportedMethodCount: summary.unsupportedMethodCount
      }
    };
  } catch (err) {
    return { success: false, error: err?.message || 'Failed to import archive.' };
  } finally {
    if (tempManagedCopy) safeRemovePath(tempManagedCopy);
    if (tempStaging) safeRemovePath(tempStaging);
  }
});

registerHandle('archive:list-entries', async (event, { storageId, folderPath = '', offset = 0, limit = 100 } = {}) => {
  requireTrustedSender(event);
  try {
    const managedPath = getManagedArchivePath(storageId);
    if (!fs.existsSync(managedPath)) {
      return { success: false, missing: true, error: 'Archive file is missing from storage.' };
    }
    const ext = path.extname(storageId).slice(1).toLowerCase();
    const summary = await inspectManagedArchiveFile(managedPath, ext);
    const page = ArchiveIndex.listArchiveFolderPage(summary.entries, folderPath, offset, limit);
    return {
      success: true,
      ...page,
      encryptedCount: summary.encryptedCount,
      unsupportedMethodCount: summary.unsupportedMethodCount
    };
  } catch (err) {
    return { success: false, error: err?.message || 'Could not list archive contents.' };
  }
});

registerHandle('archive:extract-entry-temp', async (event, { storageId, entryPath } = {}) => {
  requireTrustedSender(event);
  try {
    const managedPath = getManagedArchivePath(storageId);
    if (!fs.existsSync(managedPath)) {
      return { success: false, missing: true, error: 'Archive file is missing from storage.' };
    }
    const normEntry = ArchiveIndex.normalizeArchiveEntryPath(entryPath);
    if (!normEntry) {
      return { success: false, error: 'Invalid or unsafe archive entry path.' };
    }
    const ext = path.extname(storageId).slice(1).toLowerCase();
    const baseName = path.basename(normEntry).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
    const sessionDir = path.join(getArchiveTempDir(), crypto.randomBytes(8).toString('hex'));
    const tempPath = path.join(sessionDir, baseName);

    if (ext === 'zip') {
      await ArchiveIndex.extractZipEntryToFile(managedPath, normEntry, tempPath, {
        supportedExtensions: SUPPORTED_EXTENSIONS,
        maxEntryBytes: MAX_BOOK_FILE_SIZE
      });
    } else {
      const buf = fs.readFileSync(managedPath);
      const { ArchiveReader, libarchiveWasm } = require('libarchive-wasm');
      const mod = await libarchiveWasm();
      const i8 = new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      const reader = new ArchiveReader(mod, i8);
      let written = false;
      try {
        for (const entry of reader.entries()) {
          const itemPath = ArchiveIndex.normalizeArchiveEntryPath(entry.getPathname?.() || '');
          if (itemPath !== normEntry) {
            entry.skipData?.();
            continue;
          }
          if (entry.isEncrypted?.()) throw new Error('Encrypted archive entry requires a password.');
          const data = entry.readData();
          if (!data) throw new Error('Entry contains no readable bytes.');
          if (data.byteLength > MAX_BOOK_FILE_SIZE) throw new Error('Extracted entry exceeds maximum size.');
          fs.mkdirSync(sessionDir, { recursive: true });
          fs.writeFileSync(tempPath, Buffer.from(data.buffer, data.byteOffset, data.byteLength));
          written = true;
          break;
        }
      } finally {
        reader.free();
      }
      if (!written) throw new Error(`Entry not found inside archive: ${normEntry}`);
    }

    activeArchiveTempFiles.add(path.resolve(tempPath));
    authorizeBookPath(tempPath);
    const stat = fs.statSync(tempPath);
    return {
      success: true,
      tempPath: path.resolve(tempPath),
      name: baseName,
      size: stat.size
    };
  } catch (err) {
    return { success: false, error: err?.message || 'Could not extract archive entry.' };
  }
});

registerHandle('archive:read-temp-file', (event, tempPath) => {
  requireTrustedSender(event);
  const root = path.resolve(getArchiveTempDir());
  const resolved = path.resolve(String(tempPath || ''));
  if (!resolved.startsWith(root + path.sep) || !fs.existsSync(resolved)) {
    throw new Error('Archive temporary file is no longer available.');
  }
  const buf = fs.readFileSync(resolved);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
});

registerHandle('archive:cleanup-temp', (event, tempPath) => {
  requireTrustedSender(event);
  return cleanupArchiveTempPath(tempPath);
});

registerHandle('archive:delete-managed', (event, storageId) => {
  requireTrustedSender(event);
  try {
    const managedPath = getManagedArchivePath(storageId);
    safeRemovePath(managedPath);
    return true;
  } catch {
    return false;
  }
});

registerHandle('fs:get-storage-path', (event) => {
  requireTrustedSender(event);
  return getBooksStorageDir();
});
registerHandle('app:get-version', (event) => {
  requireTrustedSender(event);
  return app.getVersion();
});

function getUserDictionariesPath() {
  return path.join(app.getPath('userData'), 'user-dictionaries.json');
}

function normalizeDictKey(raw) {
  return String(raw || '').normalize('NFC').toLocaleLowerCase('en-US').replace(/[^\p{L}\p{M}0-9'-]/gu, '').trim();
}

async function loadUserDictionaries() {
  if (userDictionariesCache) return userDictionariesCache;
  try {
    const raw = await fs.promises.readFile(getUserDictionariesPath(), 'utf8');
    const parsed = JSON.parse(raw);
    userDictionariesCache = Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    userDictionariesCache = [];
  }
  return userDictionariesCache;
}

function normalizePackMap(raw) {
  const result = {};
  const add = (key, val) => {
    const clean = normalizeDictKey(key);
    if (!clean || Object.keys(result).length >= 50000) return;
    if (typeof val === 'string' && val.trim()) {
      result[clean] = { word: String(key).trim() || clean, partOfSpeech: '', definition: val.trim(), synonyms: [] };
    } else if (val && typeof val === 'object' && !Array.isArray(val) && typeof val.definition === 'string' && val.definition.trim()) {
      result[clean] = {
        word: typeof val.word === 'string' && val.word.trim() ? val.word.trim() : (String(key).trim() || clean),
        partOfSpeech: typeof val.partOfSpeech === 'string' ? val.partOfSpeech.trim() : '',
        definition: val.definition.trim(),
        synonyms: Array.isArray(val.synonyms) ? val.synonyms.filter((s) => typeof s === 'string').slice(0, 12) : []
      };
    }
  };
  if (Array.isArray(raw)) raw.forEach((item) => { if (item && typeof item.word === 'string') add(item.word, item); });
  else if (raw && typeof raw === 'object') Object.entries(raw).forEach(([k, v]) => add(k, v));
  return result;
}

async function parseDesktopDictionaryPack(fileName, bytes) {
  if (!bytes?.length || bytes.length > 32 * 1024 * 1024) throw new Error('Dictionary pack must be under 32 MB.');
  if (/\.json$/i.test(fileName)) {
    const entries = normalizePackMap(JSON.parse(bytes.toString('utf8')));
    const count = Object.keys(entries).length;
    if (!count) throw new Error('JSON dictionary pack contained no valid definitions.');
    return { id: `dict_${Date.now()}`, name: fileName.replace(/\.json$/i, ''), entryCount: count, entries };
  }
  const MAX_DICT_UNZIP_BYTES = 128 * 1024 * 1024;
  const zip = await JSZip.loadAsync(bytes);
  ZipSafety.validateZipStructure(zip, { maxEntries: MAX_ZIP_ENTRIES, traversalCheck: ArchiveIndex.hasTraversalSegment });
  const dictAggregate = { totalBytes: 0 };
  const files = Object.values(zip.files).filter((f) => !f.dir);
  const jsonEntry = files.find((f) => /\.json$/i.test(f.name));
  if (jsonEntry) {
    const jsonText = await ZipSafety.readZipEntryBounded(jsonEntry, {
      type: 'text',
      maxEntryBytes: MAX_DICT_UNZIP_BYTES,
      maxAggregateBytes: MAX_DICT_UNZIP_BYTES,
      aggregate: dictAggregate,
    });
    const entries = normalizePackMap(JSON.parse(jsonText));
    const count = Object.keys(entries).length;
    if (!count) throw new Error('Dictionary ZIP contained no valid JSON definitions.');
    return { id: `dict_${Date.now()}`, name: fileName.replace(/\.zip$/i, ''), entryCount: count, entries };
  }
  const ifoEntry = files.find((f) => /\.ifo$/i.test(f.name));
  const idxEntry = files.find((f) => /\.idx$/i.test(f.name));
  const dictEntry = files.find((f) => /\.(dict|dict\.dz)$/i.test(f.name));
  if (!ifoEntry || !idxEntry || !dictEntry) throw new Error('Select a .json file or a StarDict .zip (.ifo, .idx, .dict/.dict.dz).');
  const ifo = await ZipSafety.readZipEntryBounded(ifoEntry, {
    type: 'text',
    maxEntryBytes: 1024 * 1024,
    maxAggregateBytes: MAX_DICT_UNZIP_BYTES,
    aggregate: dictAggregate,
  });
  const bookName = ifo.match(/^bookname\s*=\s*(.+)$/im)?.[1]?.trim() || fileName.replace(/\.zip$/i, '');
  const offsetBytes = ifo.match(/^idxoffsetbits\s*=\s*64$/im) ? 8 : 4;
  const idxView = await ZipSafety.readZipEntryBounded(idxEntry, {
    type: 'uint8array',
    maxEntryBytes: MAX_DICT_UNZIP_BYTES,
    maxAggregateBytes: MAX_DICT_UNZIP_BYTES,
    aggregate: dictAggregate,
  });
  const dictView = await ZipSafety.readZipEntryBounded(dictEntry, {
    type: 'uint8array',
    maxEntryBytes: MAX_DICT_UNZIP_BYTES,
    maxAggregateBytes: MAX_DICT_UNZIP_BYTES,
    aggregate: dictAggregate,
  });
  const idxBytes = Buffer.from(idxView.buffer, idxView.byteOffset, idxView.byteLength);
  let dictBytes = Buffer.from(dictView.buffer, dictView.byteOffset, dictView.byteLength);
  if (dictBytes.length >= 2 && dictBytes[0] === 0x1f && dictBytes[1] === 0x8b) {
    dictBytes = zlib.gunzipSync(dictBytes, { maxOutputLength: MAX_DICT_UNZIP_BYTES });
  }
  const entries = {};
  let cursor = 0;
  while (cursor < idxBytes.length && Object.keys(entries).length < 50000) {
    const nul = idxBytes.indexOf(0, cursor);
    if (nul < 0 || nul + 1 + offsetBytes + 4 > idxBytes.length) break;
    const rawKey = idxBytes.subarray(cursor, nul).toString('utf8').trim();
    const offset = offsetBytes === 8 ? Number(idxBytes.readBigUInt64BE(nul + 1)) : idxBytes.readUInt32BE(nul + 1);
    const size = idxBytes.readUInt32BE(nul + 1 + offsetBytes);
    cursor = nul + 1 + offsetBytes + 4;
    if (size > 0 && offset + size <= dictBytes.length) {
      const def = dictBytes.subarray(offset, offset + size).toString('utf8').replace(/\0+/g, '\n').trim();
      const clean = normalizeDictKey(rawKey);
      if (clean && def) entries[clean] = { word: rawKey, partOfSpeech: '', definition: def, synonyms: [] };
    }
  }
  const count = Object.keys(entries).length;
  if (!count) throw new Error('No readable entries found in StarDict archive.');
  return { id: `dict_${Date.now()}`, name: bookName.slice(0, 80), entryCount: count, entries };
}

const MAX_CLIPBOARD_TEXT_LENGTH = 262144;

registerHandle('clipboard:write-text', (event, rawText) => {
  requireTrustedSender(event);
  if (typeof rawText !== 'string' || !rawText || rawText.length > MAX_CLIPBOARD_TEXT_LENGTH) {
    return { success: false, error: 'Invalid clipboard text' };
  }
  if (typeof electron.clipboard?.writeText !== 'function') {
    return { success: false, error: 'Clipboard service unavailable' };
  }
  electron.clipboard.writeText(rawText);
  return { success: true };
});

const MIN_DICT_STEM_LEN = 3;

function buildDictionaryCandidates(word) {
  const candidates = [];
  const push = (stem, label) => {
    if (stem && stem.length >= MIN_DICT_STEM_LEN) {
      candidates.push({ stem, label });
    }
  };
  if (word.endsWith('ies')) {
    push(`${word.slice(0, -3)}y`, 'Plural');
  }
  if (word.endsWith('es')) {
    push(word.slice(0, -2), 'Plural');
  }
  if (word.endsWith('s') && !(word.endsWith('ss') || word.endsWith('is') || word.endsWith('us'))) {
    push(word.slice(0, -1), 'Plural');
  }
  if (word.endsWith('ied')) {
    push(`${word.slice(0, -3)}y`, 'Past tense');
  }
  const doubledEd = /^(.+?)([bcdfghjklmnpqrstvwxyz])\2ed$/.exec(word);
  if (doubledEd) {
    push(`${doubledEd[1]}${doubledEd[2]}`, 'Past tense');
  }
  if (word.endsWith('ed')) {
    push(word.slice(0, -2), 'Past tense');
  }
  if (word.endsWith('d')) {
    push(word.slice(0, -1), 'Past tense');
  }
  const doubledIng = /^(.+?)([bcdfghjklmnpqrstvwxyz])\2ing$/.exec(word);
  if (doubledIng) {
    push(`${doubledIng[1]}${doubledIng[2]}`, 'Present participle');
  }
  if (word.endsWith('ing')) {
    push(word.slice(0, -3), 'Present participle');
    push(`${word.slice(0, -3)}e`, 'Present participle');
  }
  return candidates;
}

function lookupDictionaryWord(rawWord, findRaw) {
  if (typeof rawWord !== 'string' || rawWord.length > 120) return null;
  const word = normalizeDictKey(rawWord);
  if (!word || !/^[\p{L}\p{M}0-9][\p{L}\p{M}0-9'-]*$/u.test(word)) return null;

  let entry = findRaw(word);
  let matchedRule = '';
  if (!entry) {
    for (const { stem, label } of buildDictionaryCandidates(word)) {
      const candidate = findRaw(stem);
      if (candidate && typeof candidate.definition === 'string') {
        entry = candidate;
        matchedRule = label;
        break;
      }
    }
  }
  if (!entry || typeof entry.definition !== 'string') return null;
  return {
    word: matchedRule ? word : (typeof entry.word === 'string' ? entry.word : word),
    partOfSpeech: typeof entry.partOfSpeech === 'string' ? entry.partOfSpeech : '',
    definition: matchedRule ? `(${matchedRule}) ${entry.definition}` : entry.definition,
    matchedRule: matchedRule || 'Exact',
    synonyms: Array.isArray(entry.synonyms) ? entry.synonyms.filter((value) => typeof value === 'string').slice(0, 12) : [],
  };
}

registerHandle('dictionary:lookup', async (event, rawWord) => {
  requireTrustedSender(event);
  dictionaryPromise ||= fs.promises.readFile(path.join(__dirname, 'assets', 'dictionary.json'), 'utf8')
    .then((contents) => JSON.parse(contents));
  const [dictionary, userPacks] = await Promise.all([dictionaryPromise, loadUserDictionaries()]);
  const findRaw = (key) => {
    for (const pack of userPacks) {
      if (pack?.entries?.[key]) return pack.entries[key];
    }
    return dictionary[key];
  };
  return lookupDictionaryWord(rawWord, findRaw);
});

registerHandle('dictionary:list-packs', async (event) => {
  requireTrustedSender(event);
  const packs = await loadUserDictionaries();
  return packs.map(({ id, name, entryCount }) => ({ id, name, entryCount }));
});

registerHandle('dictionary:import-pack', async (event) => {
  requireTrustedSender(event);
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Offline Dictionary Pack (.json or StarDict .zip)',
    properties: ['openFile'],
    filters: [{ name: 'Offline Dictionaries', extensions: ['json', 'zip'] }],
  });
  if (picked.canceled || !picked.filePaths?.[0]) return null;
  const filePath = picked.filePaths[0];
  const bytes = await fs.promises.readFile(filePath);
  const pack = await parseDesktopDictionaryPack(path.basename(filePath), bytes);
  const existing = await loadUserDictionaries();
  userDictionariesCache = [pack, ...existing.filter((p) => p.name !== pack.name)].slice(0, 6);
  await fs.promises.writeFile(getUserDictionariesPath(), JSON.stringify(userDictionariesCache), 'utf8');
  return { id: pack.id, name: pack.name, entryCount: pack.entryCount };
});

registerHandle('dictionary:remove-pack', async (event, id) => {
  requireTrustedSender(event);
  const existing = await loadUserDictionaries();
  userDictionariesCache = existing.filter((p) => p.id !== id);
  await fs.promises.writeFile(getUserDictionariesPath(), JSON.stringify(userDictionariesCache), 'utf8');
  return userDictionariesCache.map(({ id: packId, name, entryCount }) => ({ id: packId, name, entryCount }));
});

registerHandle('app:has-pending-file', (event) => {
  requireTrustedSender(event);
  return Boolean(pendingOpenFile);
});

registerHandle('app:signal-renderer-ready', (event) => {
  requireTrustedSender(event);
  isRendererReady = true;
  if (pendingOpenFiles.length > 0 && mainWindow) {
    const files = [...pendingOpenFiles];
    pendingOpenFiles = [];
    pendingOpenFile = null;
    for (const f of files) authorizeBookPath(f);
    mainWindow.webContents.send('open-files-from-os', files);
    mainWindow.webContents.send('open-file-from-os', files[0]);
  } else if (pendingOpenFile && mainWindow) {
    const file = pendingOpenFile;
    pendingOpenFile = null;
    authorizeBookPath(file);
    mainWindow.webContents.send('open-files-from-os', [file]);
    mainWindow.webContents.send('open-file-from-os', file);
  }
  return true;
});

registerHandle('app:get-pending-file', (event) => {
  requireTrustedSender(event);
  const file = pendingOpenFile || (pendingOpenFiles.length > 0 ? pendingOpenFiles[0] : null);
  pendingOpenFile = null;
  if (file) {
    authorizeBookPath(file);
    return file;
  }
  return null;
});

registerHandle('app:get-pending-files', (event) => {
  requireTrustedSender(event);
  const files = [...pendingOpenFiles];
  pendingOpenFiles = [];
  pendingOpenFile = null;
  for (const f of files) authorizeBookPath(f);
  return files;
});

registerHandle('fs:revoke-pending-book', (event, filePath) => {
  requireTrustedSender(event);
  if (filePath) revokeAuthorizedBookPath(filePath);
  return true;
});

registerHandle('fs:read-book', (event, filePath) => {
  requireTrustedSender(event);
  const extension = typeof filePath === 'string' ? path.extname(filePath).slice(1).toLowerCase() : '';
  if (!OPENABLE_EXTENSIONS.includes(extension)) {
    throw new Error('This file type cannot be opened');
  }

  const resolvedPath = path.resolve(filePath);
  if (!isBookPathAuthorized(resolvedPath)) {
    throw new Error('This file was not opened by the operating system');
  }
  let fd;
  let buffer;
  try {
    fd = fs.openSync(resolvedPath, 'r');
    const stats = fs.fstatSync(fd);
    if (!stats.isFile()) {
      throw new Error('The file does not exist');
    }
    if (stats.size > MAX_BOOK_FILE_SIZE) {
      throw new Error(`File exceeds maximum supported size (${MAX_BOOK_FILE_SIZE / 1024 / 1024}MB)`);
    }
    buffer = fs.readFileSync(fd);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'EISDIR' || err.code === 'ENOTDIR')) {
      throw new Error('The file does not exist');
    }
    throw err;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { }
    }
  }

  finalizeAuthorizedBookRead(resolvedPath);

  return {
    name: path.basename(resolvedPath),
    path: resolvedPath,
    data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    size: buffer.length
  };
});

registerHandle('shell:open-external', async (event, rawUrl) => {
  requireTrustedSender(event);
  return openValidatedExternalUrl(rawUrl, { confirm: true });
});

registerHandle('system:open-default-apps', async (event) => {
  requireTrustedSender(event);
  try {
    if (process.platform === 'win32') {
      await shell.openExternal('ms-settings:defaultapps');
      return { success: true };
    }
    return { success: false, error: 'Platform does not support default apps settings' };
  } catch (err) {
    console.warn('Failed to open default apps settings:', err);
    return { success: false, error: err?.message || 'Failed to open settings' };
  }
});

registerHandle('fs:read-managed-book', (event, { storageId, fingerprint, fileSize } = {}) => {
  requireTrustedSender(event);
  const managedPath = getStoragePath(storageId);
  if (!fs.existsSync(managedPath)) throw new Error('Managed book file is unavailable');
  const buffer = fs.readFileSync(managedPath);
  if (fileSize !== undefined && buffer.length !== Number(fileSize)) throw new Error('Managed book file is corrupted');
  if (fingerprint && fingerprintBuffer(buffer) !== fingerprint.toLowerCase()) throw new Error('Managed book file is corrupted');
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
});

registerHandle('fs:list-managed-books', (event) => {
  requireTrustedSender(event);
  return fs.readdirSync(getBooksStorageDir(), { withFileTypes: true })
    .filter(entry => entry.isFile() && isStorageId(entry.name))
    .map(entry => entry.name);
});

/**
 * Inspects one managed file without sending its contents to the renderer.
 *
 * The integrity check needs the real on-disk size and content hash to tell a
 * healthy book apart from a truncated or altered one, and hashing has to happen
 * in the main process because the books can be hundreds of megabytes. Reading
 * one file per call is deliberate: it lets the renderer report honest progress
 * as a large library is checked.
 */
function streamFileFingerprint(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

registerHandle('fs:inspect-managed-book', async (event, { storageId } = {}) => {
  requireTrustedSender(event);
  const managedPath = getStoragePath(storageId);
  try {
    const stats = await fs.promises.stat(managedPath);
    if (!stats.isFile()) return { exists: false, size: 0, fingerprint: null };
    const fingerprint = await streamFileFingerprint(managedPath);
    return {
      exists: true,
      size: stats.size,
      fingerprint
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { exists: false, size: 0, fingerprint: null };
    }
    throw err;
  }
});

/**
 * Removes managed files that no library record refers to.
 *
 * Re-checked authoritatively so a bug or stale renderer state can never
 * delete a live managed file.
 */
registerHandle('fs:delete-orphan-files', async (event, { storageIds, referencedIds } = {}) => {
  requireTrustedSender(event);
  const candidateIds = Array.isArray(storageIds) ? storageIds : [];
  const referenced = new Set((Array.isArray(referencedIds) ? referencedIds : []).filter(id => isStorageId(id)));

  // Fail closed: never delete unless authoritative cross-check succeeds and returns an array.
  if (!mainWindow || mainWindow.isDestroyed() || typeof mainWindow.webContents?.executeJavaScript !== 'function') {
    return {
      removed: [],
      skipped: candidateIds.map(storageId => ({ storageId, reason: 'crosscheck-unavailable' })),
      error: 'Active library cross-check is unavailable'
    };
  }

  let activeIds;
  try {
    activeIds = await mainWindow.webContents.executeJavaScript(
      `typeof NoveraDB !== 'undefined' ? NoveraDB.getAllBooks().then(books => books.map(b => b.storageId).filter(Boolean)) : []`,
      true
    );
  } catch (err) {
    return {
      removed: [],
      skipped: candidateIds.map(storageId => ({ storageId, reason: 'crosscheck-failed' })),
      error: err?.message || 'Active library cross-check failed'
    };
  }

  if (!Array.isArray(activeIds)) {
    return {
      removed: [],
      skipped: candidateIds.map(storageId => ({ storageId, reason: 'crosscheck-invalid' })),
      error: 'Active library cross-check returned a non-array result'
    };
  }

  for (const id of activeIds) {
    if (isStorageId(id)) referenced.add(id);
  }

  const removed = [];
  const skipped = [];
  const booksDir = path.resolve(getBooksStorageDir());

  for (const storageId of candidateIds) {
    if (!isStorageId(storageId)) {
      skipped.push({ storageId, reason: 'invalid-identity' });
      continue;
    }
    if (referenced.has(storageId)) {
      skipped.push({ storageId, reason: 'referenced' });
      continue;
    }
    try {
      const target = getStoragePath(storageId);
      const resolvedTarget = path.resolve(target);
      if (!resolvedTarget.startsWith(booksDir + path.sep)) {
        skipped.push({ storageId, reason: 'invalid-path' });
        continue;
      }
      try {
        const stat = await fs.promises.stat(resolvedTarget);
        if (!stat.isFile()) {
          skipped.push({ storageId, reason: 'not-a-file' });
          continue;
        }
      } catch (statErr) {
        if (statErr.code === 'ENOENT') {
          skipped.push({ storageId, reason: 'absent' });
          continue;
        }
        skipped.push({ storageId, reason: 'failed' });
        continue;
      }

      await fs.promises.unlink(resolvedTarget);
      removed.push(storageId);
    } catch (error) {
      skipped.push({ storageId, reason: 'failed' });
    }
  }

  return { removed, skipped };
});

registerHandle('window:toggle-fullscreen', (event) => {
  requireTrustedSender(event);
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

registerHandle('window:is-fullscreen', (event) => {
  requireTrustedSender(event);
  return Boolean(mainWindow?.isFullScreen());
});

registerHandle('window:is-maximized', (event) => {
  requireTrustedSender(event);
  return Boolean(mainWindow?.isMaximized());
});

// Window controls
registerOn('window:minimize', (event) => {
  requireTrustedSender(event);
  mainWindow?.minimize();
});
registerOn('window:maximize', (event) => {
  requireTrustedSender(event);
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});
registerOn('window:close', (event) => {
  requireTrustedSender(event);
  mainWindow?.close();
});

function runRegCommand(execFileFn, cmdArgs) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    try {
      const child = execFileFn('reg', cmdArgs, { windowsHide: true }, (err) => {
        if (err) console.warn('Registry association command failed:', err.message);
        finish(!err);
      });
      child?.on?.('error', (err) => {
        console.warn('Registry association spawn error:', err.message);
        finish(false);
      });
    } catch (err) {
      console.warn('Registry association failed:', err.message);
      finish(false);
    }
  });
}

async function ensureWindowsRegistryAssociation(options = {}) {
  const platform = options.platform ?? process.platform;
  const isPackaged = options.isPackaged ?? app.isPackaged;
  if (platform !== 'win32' || !isPackaged) return { skipped: true, reason: 'not-packaged-win32' };

  const currentVersion = String(options.version ?? (typeof app.getVersion === 'function' ? app.getVersion() : '') ?? '');
  const userDataDir = options.userDataDir ?? app.getPath('userData');
  const exe = options.execPath ?? process.execPath;
  const markerPath = path.join(userDataDir, 'assoc-version.json');

  try {
    if (fs.existsSync(markerPath)) {
      const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
      if (marker?.assocVersion === currentVersion && marker?.execPath === exe && marker?.assocSchema === 2) {
        return { skipped: true, reason: 'already-registered' };
      }
    }
  } catch (err) {
    console.warn('Could not read assocVersion marker:', err.message);
  }

  const fileIcon = options.resourcesPath
    ? path.join(options.resourcesPath, 'file-icon.ico')
    : (process.resourcesPath ? path.join(process.resourcesPath, 'file-icon.ico') : '');
  const assocIcon = fileIcon && fs.existsSync(fileIcon) ? `"${fileIcon}",0` : `"${exe}",0`;
  const regCommands = [
    ['add', 'HKCU\\Software\\Classes\\Applications\\Lirune Reader.exe', '/v', 'FriendlyAppName', '/d', 'Lirune Reader', '/f'],
    ['add', 'HKCU\\Software\\Classes\\Applications\\Lirune Reader.exe\\shell\\open\\command', '/ve', '/d', `"${exe}" "%1"`, '/f'],
    ['add', 'HKCU\\Software\\Lirune Reader\\Capabilities', '/v', 'ApplicationName', '/d', 'Lirune Reader', '/f'],
    ['add', 'HKCU\\Software\\Lirune Reader\\Capabilities', '/v', 'ApplicationDescription', '/d', 'Lirune Universal Offline-First Reader', '/f'],
    ['add', 'HKCU\\Software\\RegisteredApplications', '/v', 'Lirune Reader', '/d', 'Software\\Lirune Reader\\Capabilities', '/f']
  ];

  const extensions = [...new Set(OPENABLE_EXTENSIONS)];

  for (const ext of extensions) {
    const progId = `Lirune.${ext}`;
    const desc = `${ext.toUpperCase()} Document`;
    regCommands.push(
      ['add', 'HKCU\\Software\\Classes\\Applications\\Lirune Reader.exe\\SupportedTypes', '/v', `.${ext}`, '/d', '', '/f'],
      ['add', `HKCU\\Software\\Classes\\${progId}`, '/ve', '/d', desc, '/f'],
      ['add', `HKCU\\Software\\Classes\\${progId}\\DefaultIcon`, '/ve', '/d', assocIcon, '/f'],
      ['add', `HKCU\\Software\\Classes\\${progId}\\shell\\open\\command`, '/ve', '/d', `"${exe}" "%1"`, '/f'],
      ['add', `HKCU\\Software\\Classes\\.${ext}\\OpenWithProgids`, '/v', progId, '/d', '', '/f'],
      ['add', `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.${ext}\\OpenWithProgids`, '/v', progId, '/d', '', '/f'],
      ['add', 'HKCU\\Software\\Lirune Reader\\Capabilities\\FileAssociations', '/v', `.${ext}`, '/d', progId, '/f']
    );
  }

  const execFileFn = options.execFileFn || execFile;
  let failed = 0;
  for (const cmdArgs of regCommands) {
    const ok = await runRegCommand(execFileFn, cmdArgs);
    if (!ok) failed++;
  }

  if (failed === 0 && currentVersion) {
    try {
      fs.mkdirSync(userDataDir, { recursive: true });
      fs.writeFileSync(markerPath, JSON.stringify({ assocVersion: currentVersion, execPath: exe, assocSchema: 2 }), 'utf8');
    } catch (err) {
      console.warn('Could not persist assocVersion marker:', err.message);
    }
  }
  return { skipped: false, commandsRun: regCommands.length, failed };
}

// Application Lifecycle — must only be wired for the primary single-instance owner.
function registerPrimaryLifecycle() {
  captureColdLaunchFiles(process.argv);
  registerIpcHandlers();

  if (app?.on) {
    app.on('second-instance', (event, argv) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      } else {
        createWindow();
      }
      const filePaths = extractBookArgs(argv);
      if (filePaths.length > 0) {
        dispatchOpenFiles(filePaths);
      }
    });
  }

  app.whenReady().then(() => {
    if (session?.defaultSession) {
      session.defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
        let protocol = '';
        let hostname = '';
        try {
          const url = new URL(details.url);
          protocol = url.protocol.toLowerCase();
          hostname = url.hostname.toLowerCase();
        } catch { }
        const localWebOrigin = ['http:', 'https:'].includes(protocol) &&
          ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);
        callback({ cancel: !['file:', 'data:', 'blob:', 'about:'].includes(protocol) && !localWebOrigin });
      });
      session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        const responseHeaders = { ...(details.responseHeaders || {}) };
        responseHeaders['Content-Security-Policy'] = [
          "default-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline' blob:; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; frame-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self' blob: data:; form-action 'none'"
        ];
        callback({ responseHeaders });
      });
    }

    if (session?.defaultSession) {
      session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        callback(false);
      });
      session.defaultSession.setPermissionCheckHandler(() => false);
    }

    cleanupAllArchiveTemps();
    createWindow();
    void ensureWindowsRegistryAssociation();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('before-quit', () => {
    cleanupAllArchiveTemps();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

if (!gotTheLock) {
  app?.quit?.();
} else {
  registerPrimaryLifecycle();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    gotTheLock,
    registerIpcHandlers,
    registerPrimaryLifecycle,
    EXPECTED_SHELL_PATH,
    EXPECTED_SHELL_URL,
    isExpectedShellUrl,
    isValidExternalHttpUrl,
    openValidatedExternalUrl,
    classifyNavigation,
    streamFileFingerprint,
    validateBookBuffer,
    validateEpubBuffer,
    validateZipSafety,
    authorizeBookPath,
    isBookPathAuthorized,
    touchAuthorizedBookPath,
    consumeAuthorizedBookPath,
    revokeAuthorizedBookPath,
    _setClock: (fn) => { nowFn = typeof fn === 'function' ? fn : () => Date.now(); },
    _clearAuthorizedPaths: () => {
      pendingBookReadPaths.clear();
      pendingSignedPdfSaves.clear();
    },
    authorizeSignedPdfSave,
    ensureWindowsRegistryAssociation,
    normalizeWindowState,
    lookupDictionaryWord,
    buildDictionaryCandidates,
    MAX_AUTHORIZED_PATHS,
    isTrustedSender,
    SUPPORTED_EXTENSIONS,
    OPENABLE_EXTENSIONS,
    ARCHIVE_EXTENSIONS,
    inspectArchiveBuffer,
    extractArchiveBuffer,
    ArchiveIndex,
    ZipSafety,
    ZipLimitError,
    parseDesktopDictionaryPack,
    inspectManagedArchiveFile,
    PENDING_PATH_TTL_MS,
    MAX_BOOK_FILE_SIZE,
    MAX_ZIP_ENTRIES,
    MAX_ZIP_SINGLE_ENTRY_SIZE,
    MAX_ZIP_AGGREGATE_BYTES,
    MAX_FOLDER_IMPORT_FILES,
    MAX_HEIF_PIXELS
  };
}
