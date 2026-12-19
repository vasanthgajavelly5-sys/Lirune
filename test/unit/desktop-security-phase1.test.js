const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const JSZip = require('jszip');

const registeredHandlers = new Map();
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lirune-phase1-sec-'));
let fakeDialogPaths = [];

const mockElectron = {
  app: {
    setAppUserModelId: () => {},
    requestSingleInstanceLock: () => true,
    on: () => {},
    quit: () => {},
    getPath: (name) => path.join(tempRoot, name),
    whenReady: () => new Promise(() => {})
  },
  BrowserWindow: class {
    constructor() {
      this.webContents = { on: () => {}, setWindowOpenHandler: () => {}, send: () => {} };
    }
    isDestroyed() { return false; }
    isVisible() { return true; }
    isMaximized() { return false; }
    isFullScreen() { return false; }
    on() {}
    once() {}
    loadFile() {}
    show() {}
  },
  dialog: {
    showOpenDialog: async () => ({
      canceled: fakeDialogPaths.length === 0,
      filePaths: fakeDialogPaths
    }),
    showSaveDialog: async () => ({ canceled: true, filePath: null })
  },
  shell: { openExternal: () => {} },
  ipcMain: {
    handle: (channel, fn) => { registeredHandlers.set(channel, fn); },
    on: () => {}
  },
  session: {
    defaultSession: {
      setPermissionRequestHandler: () => {},
      setPermissionCheckHandler: () => {},
      webRequest: { onBeforeRequest: () => {}, onHeadersReceived: () => {} }
    }
  }
};

// Load a clean instance of main.js with our mock handlers
delete require.cache[require.resolve('../../main.js')];
require.cache[require.resolve('electron')] = { exports: mockElectron };
const mainModule = require('../../main.js');
const trustedEvent = { senderFrame: { url: mainModule.EXPECTED_SHELL_URL }, sender: { id: 1 } };

test('1.1: Unauthorized paths are rejected by archive:inspect, archive:extract, archive:import-managed, and fs:read-book', async () => {
  const zip = new JSZip();
  zip.file('book.txt', 'hello world');
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });

  const unauthorizedArchive = path.join(tempRoot, 'secret-archive.zip');
  const unauthorizedBook = path.join(tempRoot, 'secret-book.txt');
  fs.writeFileSync(unauthorizedArchive, zipBuf);
  fs.writeFileSync(unauthorizedBook, 'secret text');

  const inspectRes = await registeredHandlers.get('archive:inspect')(trustedEvent, unauthorizedArchive);
  assert.equal(inspectRes.success, false);
  assert.match(inspectRes.error, /not authorized/i);

  const extractRes = await registeredHandlers.get('archive:extract')(trustedEvent, {
    filePath: unauthorizedArchive,
    selectedPaths: ['book.txt']
  });
  assert.equal(extractRes.success, false);
  assert.match(extractRes.error, /not authorized/i);

  const importRes = await registeredHandlers.get('archive:import-managed')(trustedEvent, {
    filePath: unauthorizedArchive
  });
  assert.equal(importRes.success, false);
  assert.match(importRes.error, /not authorized/i);

  assert.throws(
    () => registeredHandlers.get('fs:read-book')(trustedEvent, unauthorizedBook),
    /not opened by the operating system/i
  );

  // Buffer-based inspect/extract remain allowed without path authorization
  const bufInspect = await registeredHandlers.get('archive:inspect')(trustedEvent, { name: 'mem.zip', buffer: zipBuf });
  assert.equal(bufInspect.success, true);
  assert.equal(bufInspect.books.length, 1);

  const bufExtract = await registeredHandlers.get('archive:extract')(trustedEvent, {
    archiveName: 'mem.zip',
    buffer: zipBuf,
    selectedPaths: ['book.txt']
  });
  assert.equal(bufExtract.success, true);
  assert.equal(bufExtract.files.length, 1);
});

test('1.1: Dialog-authorized paths succeed across archive:inspect, archive:extract, archive:import-managed, and fs:read-book', async () => {
  const zip = new JSZip();
  zip.file('novel.txt', 'Once upon a time in Lirune.');
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });

  const chosenArchive = path.join(tempRoot, 'chosen.zip');
  const chosenBook = path.join(tempRoot, 'chosen.txt');
  fs.writeFileSync(chosenArchive, zipBuf);
  fs.writeFileSync(chosenBook, 'Chosen book text');

  // Create mock mainWindow via open dialog readiness
  mockElectron.app.whenReady();
  // Ensure dialog handlers see fake paths by calling authorizeBookPath via dialog
  mainModule._clearAuthorizedPaths();
  fakeDialogPaths = [chosenArchive];
  mainModule.authorizeBookPath(chosenArchive);

  const inspectRes = await registeredHandlers.get('archive:inspect')(trustedEvent, chosenArchive);
  assert.equal(inspectRes.success, true);
  assert.equal(inspectRes.books.length, 1);

  const extractRes = await registeredHandlers.get('archive:extract')(trustedEvent, {
    filePath: chosenArchive,
    selectedPaths: ['novel.txt']
  });
  assert.equal(extractRes.success, true);
  assert.equal(extractRes.files.length, 1);

  const importRes = await registeredHandlers.get('archive:import-managed')(trustedEvent, {
    filePath: chosenArchive
  });
  assert.equal(importRes.success, true);
  assert.equal(importRes.archive.supportedBookCount, 1);

  mainModule.authorizeBookPath(chosenBook);
  const readRes = registeredHandlers.get('fs:read-book')(trustedEvent, chosenBook);
  assert.equal(readRes.name, 'chosen.txt');
  assert.equal(Buffer.from(readRes.data).toString('utf8'), 'Chosen book text');
});
