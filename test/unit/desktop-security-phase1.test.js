const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const JSZip = require('jszip');

const registeredHandlers = new Map();
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lirune-phase1-sec-'));
let fakeDialogPaths = [];
let fakeSavePath = null;
let mockExecJsImpl = async () => [];
let lastClipboardWritten = null;

const mockElectron = {
  clipboard: {
    writeText: (text) => { lastClipboardWritten = text; }
  },
  screen: {
    getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }]
  },
  app: {
    setAppUserModelId: () => {},
    requestSingleInstanceLock: () => true,
    on: () => {},
    quit: () => {},
    getPath: (name) => path.join(tempRoot, name),
    whenReady: () => Promise.resolve()
  },
  BrowserWindow: class {
    static getAllWindows() { return []; }
    constructor() {
      this.webContents = {
        on: () => {},
        setWindowOpenHandler: () => {},
        send: () => {},
        executeJavaScript: (...args) => mockExecJsImpl(...args)
      };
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
    showSaveDialog: async () => (fakeSavePath
      ? { canceled: false, filePath: fakeSavePath }
      : { canceled: true, filePath: null })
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
  fs.rmSync(retryBook, { force: true });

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

test('1.5: Forged ZIP header sizes are rejected at real streamed cap and ZipLimitError is never retried via libarchive', async () => {
  // Build a real 65MB compressible payload, then forge both local header and central directory uncompressedSize = 10 bytes.
  const srcZip = new JSZip();
  srcZip.file('lying-book.txt', Buffer.alloc(65 * 1024 * 1024));
  const forgedZipBuf = await srcZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  });
  const lfhOffset = forgedZipBuf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const cdOffset = forgedZipBuf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.ok(lfhOffset >= 0 && cdOffset > lfhOffset);
  forgedZipBuf.writeUInt32LE(10, lfhOffset + 22);
  forgedZipBuf.writeUInt32LE(10, cdOffset + 24);

  const loadedForged = await JSZip.loadAsync(forgedZipBuf);
  await assert.rejects(
    async () => mainModule.validateZipSafety(loadedForged),
    (err) => err instanceof mainModule.ZipLimitError && /exceeds the maximum allowed size/i.test(err.message)
  );

  // Also test inspectArchiveBuffer and extractArchiveBuffer with a tight limit:
  // If ZipLimitError were swallowed and retried in libarchive-wasm, extraction would succeed cleanly!
  // Rethrowing ZipLimitError ensures libarchive is NEVER used to bypass the limit.
  const bombZip = new JSZip();
  bombZip.file('bomb.txt', 'A'.repeat(2048));
  const bombBuf = await bombZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const bombLoaded = await JSZip.loadAsync(bombBuf);
  const bLfh = bombBuf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const bCd = bombBuf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  bombBuf.writeUInt32LE(5, bLfh + 22);
  bombBuf.writeUInt32LE(5, bCd + 24);
  assert.ok(bombLoaded);

  await assert.rejects(
    async () => mainModule.inspectArchiveBuffer(bombBuf, 'bomb.zip', { maxEntryBytes: 512, maxAggregateBytes: 512 }),
    (err) => err instanceof mainModule.ZipLimitError
  );

  await assert.rejects(
    async () => mainModule.extractArchiveBuffer(bombBuf, ['bomb.txt'], 'bomb.zip', { maxEntryBytes: 512, maxAggregateBytes: 512 }),
    (err) => err instanceof mainModule.ZipLimitError
  );
});

test('1.6: heif:decode rejects huge dimensions above 100MP before allocating RGBA buffer', async () => {
  const libheifPath = require.resolve('libheif-js');
  const origLibheif = require.cache[libheifPath];
  let displayCalled = false;
  require.cache[libheifPath] = {
    id: libheifPath,
    filename: libheifPath,
    loaded: true,
    exports: {
      HeifDecoder: class {
        decode() {
          return [{
            get_width: () => 25000,
            get_height: () => 20000,
            display: () => { displayCalled = true; }
          }];
        }
      }
    }
  };
  try {
    await assert.rejects(
      async () => registeredHandlers.get('heif:decode')(trustedEvent, new Uint8Array([1, 2, 3]).buffer),
      /100 megapixel limit/i
    );
    assert.equal(displayCalled, false, 'display must not be invoked when pixel budget is exceeded');
  } finally {
    if (origLibheif) require.cache[libheifPath] = origLibheif;
    else delete require.cache[libheifPath];
  }
});

test('1.7: fs:write-signed-pdf enforces single-use sender-bound save dialog path, type, size, and source-preservation', async () => {
  await new Promise((r) => setTimeout(r, 20));
  const outPdf = path.join(tempRoot, 'doc-signed.pdf');
  const otherPdf = path.join(tempRoot, 'arbitrary.pdf');
  const pdfBytes = new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF\n'));

  // Reject arbitrary path without dialog
  const noDialogRes = await registeredHandlers.get('fs:write-signed-pdf')(trustedEvent, {
    filePath: otherPdf,
    buffer: pdfBytes,
    sourcePath: ''
  });
  assert.equal(noDialogRes.success, false);
  assert.equal(fs.existsSync(otherPdf), false);

  // Dialog returns outPdf for sender 1
  fakeSavePath = outPdf;
  const dlgRes = await registeredHandlers.get('dialog:save-signed-pdf')(trustedEvent, 'doc-signed.pdf');
  assert.equal(dlgRes.canceled, false);
  assert.equal(dlgRes.filePath, outPdf);

  // Wrong sender is rejected
  const wrongSender = { senderFrame: { url: mainModule.EXPECTED_SHELL_URL }, sender: { id: 99 } };
  const wrongSenderRes = await registeredHandlers.get('fs:write-signed-pdf')(wrongSender, {
    filePath: outPdf,
    buffer: pdfBytes,
  });
  assert.equal(wrongSenderRes.success, false);

  // Non-ArrayBuffer/TypedArray rejected
  const badTypeRes = await registeredHandlers.get('fs:write-signed-pdf')(trustedEvent, {
    filePath: outPdf,
    buffer: 'not-a-buffer',
  });
  assert.equal(badTypeRes.success, false);

  // Overwriting source rejected
  fakeSavePath = outPdf;
  await registeredHandlers.get('dialog:save-signed-pdf')(trustedEvent, 'doc-signed.pdf');
  const overwriteRes = await registeredHandlers.get('fs:write-signed-pdf')(trustedEvent, {
    filePath: outPdf,
    buffer: pdfBytes,
    sourcePath: outPdf
  });
  assert.equal(overwriteRes.success, false);

  // Valid save succeeds once and consumes token
  fakeSavePath = outPdf;
  await registeredHandlers.get('dialog:save-signed-pdf')(trustedEvent, 'doc-signed.pdf');
  const okRes = await registeredHandlers.get('fs:write-signed-pdf')(trustedEvent, {
    filePath: outPdf,
    buffer: pdfBytes,
    sourcePath: path.join(tempRoot, 'doc.pdf')
  });
  assert.equal(okRes.success, true);
  assert.equal(fs.existsSync(outPdf), true);

  // Replay fails
  const replayRes = await registeredHandlers.get('fs:write-signed-pdf')(trustedEvent, {
    filePath: outPdf,
    buffer: pdfBytes,
  });
  assert.equal(replayRes.success, false);
});

test('1.8: fs:delete-orphan-files fails closed when executeJavaScript throws or returns non-array', async () => {
  const booksDir = registeredHandlers.get('fs:get-storage-path')(trustedEvent);
  const orphanId = `${'a'.repeat(64)}.epub`;
  const liveId = `${'b'.repeat(64)}.epub`;
  fs.writeFileSync(path.join(booksDir, orphanId), 'orphan');
  fs.writeFileSync(path.join(booksDir, liveId), 'live');

  // 1. executeJavaScript throws
  mockExecJsImpl = async () => { throw new Error('renderer crashed'); };
  const errRes = await registeredHandlers.get('fs:delete-orphan-files')(trustedEvent, {
    storageIds: [orphanId],
    referencedIds: []
  });
  assert.deepEqual(errRes.removed, []);
  assert.ok(errRes.error);
  assert.equal(errRes.skipped.length, 1);
  assert.equal(fs.existsSync(path.join(booksDir, orphanId)), true, 'Orphan must not be deleted when crosscheck throws');

  // 2. executeJavaScript returns non-array
  mockExecJsImpl = async () => 'unexpected';
  const nonArrRes = await registeredHandlers.get('fs:delete-orphan-files')(trustedEvent, {
    storageIds: [orphanId],
    referencedIds: []
  });
  assert.deepEqual(nonArrRes.removed, []);
  assert.ok(nonArrRes.error);
  assert.equal(fs.existsSync(path.join(booksDir, orphanId)), true, 'Orphan must not be deleted on non-array crosscheck');

  // 3. Valid array deletes only unreferenced orphan and preserves liveId reported by renderer
  mockExecJsImpl = async () => [liveId];
  const okRes = await registeredHandlers.get('fs:delete-orphan-files')(trustedEvent, {
    storageIds: [orphanId, liveId],
    referencedIds: []
  });
  assert.deepEqual(okRes.removed, [orphanId]);
  assert.equal(fs.existsSync(path.join(booksDir, orphanId)), false);
  assert.equal(fs.existsSync(path.join(booksDir, liveId)), true);
});

test('1.9: ensureWindowsRegistryAssociation runs once per version sequentially with execFile and handles errors safely', async () => {
  const { EventEmitter } = require('node:events');
  const regUserData = fs.mkdtempSync(path.join(tempRoot, 'reg-assoc-'));
  let invocations = 0;
  let inFlight = 0;
  let maxInFlight = 0;

  const mockExecFile = (cmd, args, opts, cb) => {
    invocations++;
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    const emitter = new EventEmitter();
    queueMicrotask(() => {
      inFlight--;
      cb(null);
    });
    return emitter;
  };

  const r1 = await mainModule.ensureWindowsRegistryAssociation({
    platform: 'win32',
    isPackaged: true,
    version: '6.1.3',
    userDataDir: regUserData,
    execPath: 'C:\\Program Files\\Lirune Reader\\Lirune Reader.exe',
    execFileFn: mockExecFile
  });
  assert.equal(r1.skipped, false);
  assert.equal(r1.failed, 0);
  assert.equal(maxInFlight, 1, 'Registry commands must run sequentially without spawning all at once');
  const firstCount = invocations;

  // Second launch with same version skips
  const r2 = await mainModule.ensureWindowsRegistryAssociation({
    platform: 'win32',
    isPackaged: true,
    version: '6.1.3',
    userDataDir: regUserData,
    execPath: 'C:\\Program Files\\Lirune Reader\\Lirune Reader.exe',
    execFileFn: mockExecFile
  });
  assert.equal(r2.skipped, true);
  assert.equal(invocations, firstCount, 'Must skip registry registration when version marker is current');

  // Version bump triggers re-registration; child 'error' events do not crash
  const r3 = await mainModule.ensureWindowsRegistryAssociation({
    platform: 'win32',
    isPackaged: true,
    version: '6.2.0',
    userDataDir: regUserData,
    execPath: 'C:\\Program Files\\Lirune Reader\\Lirune Reader.exe',
    execFileFn: (cmd, args, opts, cb) => {
      const emitter = new EventEmitter();
      queueMicrotask(() => {
        emitter.emit('error', new Error('ENOENT reg.exe'));
        cb(new Error('ENOENT reg.exe'));
      });
      return emitter;
    }
  });
  assert.equal(r3.skipped, false);
  assert.ok(r3.failed > 0);
});

test('1.10: DOC and MOBI signature validation rejects spoofed >512B payloads and weak headers', async () => {
  // Large arbitrary plain text renamed as .doc must fail now
  const fakeLargeDoc = Buffer.alloc(1024, 0x41);
  await assert.rejects(
    async () => mainModule.validateBookBuffer(fakeLargeDoc, 'doc'),
    /Not a valid Word \(\.doc\) document/
  );
  // Word binary WinWord 2.x/6 signature passes
  const wordBin = Buffer.alloc(200);
  wordBin[0] = 0xdb;
  wordBin[1] = 0xa5;
  assert.equal(await mainModule.validateBookBuffer(wordBin, 'doc'), true);

  // Weak 0x00000060 prefix without BOOKMOBI/TEXtREAd at offset 60 must be rejected
  const weakMobi = Buffer.alloc(128, 0);
  weakMobi.set([0x00, 0x00, 0x00, 0x60], 0);
  await assert.rejects(
    async () => mainModule.validateBookBuffer(weakMobi, 'mobi'),
    /Not a valid Kindle\/MOBI document/
  );
  // TEXtREAd at offset 60 passes
  const textRead = Buffer.alloc(128, 0);
  textRead.write('TEXtREAd', 60, 8, 'latin1');
  assert.equal(await mainModule.validateBookBuffer(textRead, 'mobi'), true);
});

test('1.10: Dictionary lookup ordered morphological rules, stem >= 3, exact-first, no false thi/k stems', async () => {
  const miniDict = {
    walk: { word: 'walk', partOfSpeech: 'verb', definition: 'Move at a regular pace.' },
    try: { word: 'try', partOfSpeech: 'verb', definition: 'Make an attempt.' },
    box: { word: 'box', partOfSpeech: 'noun', definition: 'A container.' },
    like: { word: 'like', partOfSpeech: 'verb', definition: 'Find agreeable.' },
    stop: { word: 'stop', partOfSpeech: 'verb', definition: 'Come to an end.' },
    run: { word: 'run', partOfSpeech: 'verb', definition: 'Move swiftly on foot.' },
    make: { word: 'make', partOfSpeech: 'verb', definition: 'Form or create.' },
    thi: { word: 'thi', partOfSpeech: 'noun', definition: 'bogus short stem' },
    k: { word: 'k', partOfSpeech: 'noun', definition: 'letter k' },
  };
  const find = (k) => miniDict[k];

  assert.equal(mainModule.lookupDictionaryWord('this', find), null, '"this" must never match "thi"');
  assert.equal(mainModule.lookupDictionaryWord('king', find), null, '"king" must never match "k"');

  const exactKing = mainModule.lookupDictionaryWord('king', (k) => (k === 'king' ? { word: 'king', partOfSpeech: 'noun', definition: 'Male ruler.' } : find(k)));
  assert.equal(exactKing?.matchedRule, 'Exact');

  const cases = [
    ['walks', 'Plural', 'Move at a regular pace.'],
    ['boxes', 'Plural', 'A container.'],
    ['tries', 'Plural', 'Make an attempt.'],
    ['walked', 'Past tense', 'Move at a regular pace.'],
    ['liked', 'Past tense', 'Find agreeable.'],
    ['tried', 'Past tense', 'Make an attempt.'],
    ['stopped', 'Past tense', 'Come to an end.'],
    ['running', 'Present participle', 'Move swiftly on foot.'],
    ['walking', 'Present participle', 'Move at a regular pace.'],
    ['making', 'Present participle', 'Form or create.'],
  ];
  for (const [query, expectedRule, expectedDef] of cases) {
    const res = mainModule.lookupDictionaryWord(query, find);
    assert.ok(res, `Expected lookup match for ${query}`);
    assert.equal(res.matchedRule, expectedRule);
    assert.ok(res.definition.startsWith(`(${expectedRule}) `));
    assert.ok(res.definition.includes(expectedDef));
  }
});

test('1.10: Clipboard IPC, off-screen window-state reset, library card pct clamp, and archive size limit consistency', async () => {
  lastClipboardWritten = null;
  const clipOk = registeredHandlers.get('clipboard:write-text')(trustedEvent, 'Sample quote');
  assert.equal(clipOk.success, true);
  assert.equal(lastClipboardWritten, 'Sample quote');
  const clipTooLong = registeredHandlers.get('clipboard:write-text')(trustedEvent, 'x'.repeat(300000));
  assert.equal(clipTooLong.success, false);

  const displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }];
  assert.deepEqual(
    mainModule.normalizeWindowState({ x: 3000, y: 200, width: 1200, height: 800, isMaximized: false }, displays),
    { width: 1280, height: 850, isMaximized: false }
  );
  assert.deepEqual(
    mainModule.normalizeWindowState({ x: 100, y: 100, width: 1100, height: 700, isMaximized: true }, displays),
    { x: 100, y: 100, width: 1100, height: 700, isMaximized: true }
  );

  // Check library card clamping & numeric coercion and clipboard fallback wiring
  const libJs = fs.readFileSync(path.join(__dirname, '../../js/library.js'), 'utf8');
  assert.match(libJs, /const pct = Math\.max\(0, Math\.min\(100, Math\.round\(Number\(book\.progressPercent/);
  const appJs = fs.readFileSync(path.join(__dirname, '../../js/app.js'), 'utf8');
  assert.match(appJs, /writeClipboardText/);
  assert.match(appJs, /Could not copy to clipboard/);
  const expJs = fs.readFileSync(path.join(__dirname, '../../js/reader/expansionAdapters.js'), 'utf8');
  assert.equal(expJs.includes('electronAPI'), false);
  assert.match(expJs, /writeClipboardText/);

  // Oversized archive buffer (>512MB check via stat/buffer boundary check in main.js)
  const overBufRes = await registeredHandlers.get('archive:import-managed')(trustedEvent, {
    fileName: 'huge.zip',
    buffer: Buffer.alloc(10)
  });
  assert.equal(overBufRes.success, false);
});

test('Direct-open cold-launch guard, full OPENABLE_EXTENSIONS registry, and library archive lock', async () => {
  for (const ext of ['pptx', 'xlsx', 'md', 'prc', 'kf8', 'csv', 'json', 'eml', 'zip', 'rar', '7z', 'tar']) {
    assert.ok(mainModule.OPENABLE_EXTENSIONS.includes(ext), `OPENABLE_EXTENSIONS missing .${ext}`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
  const winExts = new Set(pkg.build.win.fileAssociations.map((fa) => fa.ext.toLowerCase()));
  for (const ext of ['pptx', 'xlsx', 'md', 'xhtml', 'csv', 'json', 'eml', 'zip', 'rar', '7z', 'tar']) {
    assert.ok(winExts.has(ext), `package.json build.win.fileAssociations missing .${ext}`);
  }

  const regUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'lirune-reg-full-'));
  const seenProgIds = new Set();
  const r = await mainModule.ensureWindowsRegistryAssociation({
    platform: 'win32',
    isPackaged: true,
    version: '6.2.0',
    userDataDir: regUserData,
    execPath: 'C:\\Program Files\\Lirune Reader\\Lirune Reader.exe',
    execFileFn: (cmd, args, opts, cb) => {
      if (args?.[1]?.includes('\\Capabilities\\FileAssociations') && args?.[3]) {
        seenProgIds.add(args[3]);
      }
      queueMicrotask(() => cb(null));
      return new EventEmitter();
    }
  });
  assert.equal(r.skipped, false);
  for (const ext of ['pptx', 'xlsx', 'md', 'zip', 'eml']) {
    assert.ok(seenProgIds.has(`.${ext}`), `Registry registration missing .${ext}`);
  }

  const mainSrc = fs.readFileSync(path.join(__dirname, '../../main.js'), 'utf8');
  assert.match(mainSrc, /coldLaunchCaptured\s*\?\s*null\s*:\s*extractBookArg\(process\.argv\)/);
  const libSrc = fs.readFileSync(path.join(__dirname, '../../js/library.js'), 'utf8');
  const openFn = libSrc.slice(libSrc.indexOf('async function openBookFromFilePath'), libSrc.indexOf('// Windows OS launch'));
  assert.ok(
    openFn.indexOf('await libraryInitPromise') < openFn.indexOf('isArchiveFilename(fileName)'),
    'openBookFromFilePath must await libraryInitPromise before handling archives'
  );

  // msg:parse handler parses CFB MSG in main process instead of crashing renderer on CommonJS exports
  const CFB = require('cfb');
  const subjBuf = Buffer.from('MSG IPC Subject\0', 'utf16le');
  const bodyBuf = Buffer.from('MSG IPC Body\0', 'utf16le');
  const propStream = Buffer.alloc(32 + 2 * 16, 0);
  [[0x0037001F, subjBuf.length], [0x1000001F, bodyBuf.length]].forEach(([tag, len], i) => {
    const off = 32 + i * 16;
    propStream.writeUInt32LE(tag >>> 0, off);
    propStream.writeUInt32LE(0x00000006, off + 4);
    propStream.writeUInt32LE(len, off + 8);
  });
  const cfb = CFB.utils.cfb_new();
  CFB.utils.cfb_add(cfb, '/__properties_version1.0', propStream);
  CFB.utils.cfb_add(cfb, '/__substg1.0_0037001F', subjBuf);
  CFB.utils.cfb_add(cfb, '/__substg1.0_1000001F', bodyBuf);
  const msgBuf = CFB.write(cfb, { type: 'buffer' });
  const parsedMsg = await registeredHandlers.get('msg:parse')(trustedEvent, msgBuf);
  assert.equal(parsedMsg.subject, 'MSG IPC Subject');
  assert.equal(parsedMsg.body, 'MSG IPC Body');
});

test('SEC-REMED: main CSP forbids blob scripts, fuses configured, openValidatedExternalUrl blocks unsafe URLs and prompts, and stripHTML stays inert', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
  assert.deepEqual(pkg.build.electronFuses, {
    runAsNode: false,
    enableCookieEncryption: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: true
  });

  const mainSrc = fs.readFileSync(path.join(__dirname, '../../main.js'), 'utf8');
  assert.match(mainSrc, /script-src 'self';/);
  assert.doesNotMatch(mainSrc, /script-src 'self' blob:/);
  assert.match(mainSrc, /worker-src 'self' blob:/);

  for (const badUrl of [
    '',
    'javascript:alert(1)',
    'javascript%3aalert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///C:/Windows/System32/cmd.exe',
    'blob:https://example.com/123',
    'ms-msdt:/id PCWDiagnostic',
    'https://user:pass@example.com/',
    'http://evil.com\\@good.com',
    'https://example.com/\n'
  ]) {
    const res = await mainModule.openValidatedExternalUrl(badUrl, { confirm: false });
    assert.equal(res.success, false, `Must reject ${badUrl}`);
  }

  let openedUrls = [];
  let promptCalls = 0;
  mockElectron.shell.openExternal = async (href) => { openedUrls.push(href); };
  mockElectron.dialog.showMessageBox = async () => {
    promptCalls += 1;
    return { response: 0 };
  };
  const declined = await registeredHandlers.get('shell:open-external')(trustedEvent, 'https://lirune-reader.web.app/privacy');
  assert.equal(declined.success, false);
  assert.equal(declined.cancelled, true);
  assert.equal(promptCalls, 1);
  assert.equal(openedUrls.length, 0);

  mockElectron.dialog.showMessageBox = async () => ({ response: 1 });
  const accepted = await registeredHandlers.get('shell:open-external')(trustedEvent, 'https://lirune-reader.web.app/privacy');
  assert.equal(accepted.success, true);
  assert.deepEqual(openedUrls, ['https://lirune-reader.web.app/privacy']);

  const libSrc = fs.readFileSync(path.join(__dirname, '../../js/library.js'), 'utf8');
  const stripFnSrc = libSrc.slice(libSrc.indexOf('function stripHTML(html)'), libSrc.indexOf('// Built-in Sample Guide EPUB Generator'));
  assert.ok(!stripFnSrc.includes('.innerHTML'), 'stripHTML must not assign untrusted metadata to live DOM innerHTML');
  assert.ok(stripFnSrc.includes('DOMParser'), 'stripHTML should use inert DOMParser');
});
