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

test('1.2: Failed fs:read-book does not consume authorization so retry succeeds', () => {
  mainModule._clearAuthorizedPaths();
  const retryBook = path.join(tempRoot, 'retry-later.txt');
  if (fs.existsSync(retryBook)) fs.unlinkSync(retryBook);

  mainModule.authorizeBookPath(retryBook);
  assert.throws(
    () => registeredHandlers.get('fs:read-book')(trustedEvent, retryBook),
    /file does not exist/i
  );
  assert.equal(mainModule.isBookPathAuthorized(retryBook), true, 'Failed read must not consume authorization');

  fs.writeFileSync(retryBook, 'recovered content');
  const ok = registeredHandlers.get('fs:read-book')(trustedEvent, retryBook);
  assert.equal(Buffer.from(ok.data).toString('utf8'), 'recovered content');
});

test('1.2: 2000-file folder session import remains readable past 5-minute TTL and map evicts oldest above cap', () => {
  let fakeNow = 1_000_000;
  mainModule._setClock(() => fakeNow);
  mainModule._clearAuthorizedPaths();
  try {
    const firstFile = path.join(tempRoot, 'folder-book-0.txt');
    const lastFile = path.join(tempRoot, 'folder-book-1999.txt');
    fs.writeFileSync(lastFile, '2000th book body');

    for (let i = 0; i < 2000; i++) {
      mainModule.authorizeBookPath(path.join(tempRoot, `folder-book-${i}.txt`), { session: true });
    }
    assert.equal(mainModule.isBookPathAuthorized(firstFile), true);
    assert.equal(mainModule.isBookPathAuthorized(lastFile), true);

    // Advance fake clock well beyond 5-minute TTL (15 minutes)
    fakeNow += 15 * 60 * 1000;
    const readLast = registeredHandlers.get('fs:read-book')(trustedEvent, lastFile);
    assert.equal(Buffer.from(readLast.data).toString('utf8'), '2000th book body');

    // Fill beyond MAX_AUTHORIZED_PATHS to confirm oldest entries are evicted
    const cap = mainModule.MAX_AUTHORIZED_PATHS;
    for (let i = 0; i < cap; i++) {
      mainModule.authorizeBookPath(path.join(tempRoot, `cap-book-${i}.txt`), { session: true });
    }
    assert.equal(mainModule.isBookPathAuthorized(firstFile), false, 'Oldest entries must be evicted past cap');
    assert.equal(mainModule.isBookPathAuthorized(path.join(tempRoot, `cap-book-${cap - 1}.txt`)), true);
  } finally {
    mainModule._setClock(null);
    mainModule._clearAuthorizedPaths();
  }
});

test('1.4: hasTraversalSegment & normalizeArchiveEntryPath allow dotted filenames and reject traversal/absolute/NUL', async () => {
  const { hasTraversalSegment, normalizeArchiveEntryPath } = mainModule.ArchiveIndex;
  const accepted = [
    'Chapter 1... The Start.xhtml',
    'a/Title....epub',
    'OEBPS/ch..1.xhtml'
  ];
  for (const name of accepted) {
    assert.equal(hasTraversalSegment(name), false, `${name} must be accepted`);
    assert.equal(normalizeArchiveEntryPath(name), name, `normalizeArchiveEntryPath must agree on ${name}`);
  }

  const rejected = ['../x', 'a/../b', 'a\\..\\b', '/abs', 'C:\\x', 'bad\0file.epub'];
  for (const name of rejected) {
    assert.equal(hasTraversalSegment(name), true, `${name} must be rejected`);
    assert.equal(normalizeArchiveEntryPath(name), null, `normalizeArchiveEntryPath must reject ${name}`);
  }

  // End-to-end ZIP inspect/extract/validateZipSafety accepts dotted names and rejects traversal
  const zip = new JSZip();
  zip.file('OEBPS/ch..1.xhtml', '<p>hi</p>');
  zip.file('Chapter 1... The Start.xhtml', '<p>start</p>');
  zip.file('a/Title....epub', 'fake epub');
  await assert.doesNotReject(async () => mainModule.validateZipSafety(zip));

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const books = await mainModule.inspectArchiveBuffer(buf, 'dots.zip');
  assert.deepEqual(books.map((b) => b.path), ['a/Title....epub']);
  const extracted = await mainModule.extractArchiveBuffer(buf, null, 'dots.zip');
  assert.equal(extracted.length, 1);
  assert.equal(extracted[0].path, 'a/Title....epub');
});
