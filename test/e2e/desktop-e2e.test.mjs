/**
 * Lirune Reader Desktop — Full End-to-End (E2E) Test Suite
 *
 * Drives the real Electron application via Chrome DevTools Protocol (CDP).
 * Validates the genuine desktop runtime, library, EPUB engine, navigation,
 * settings persistence, and error handling.
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 9444;

console.log('================================================================');
console.log('            LIRUNE DESKTOP END-TO-END (E2E) TEST SUITE         ');
console.log('================================================================');

// 1. Generate synthetic valid EPUB for E2E ingestion
async function createSyntheticEpub() {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  );

  const ch1 = `<?xml version="1.0" encoding="utf-8"?>
  <!DOCTYPE html>
  <html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>Chapter 1: The Beginning</title></head>
  <body>
    <h1>Chapter 1</h1>
    <p>Welcome to Lirune Reader desktop end-to-end verification.</p>
    <p>This is paragraph two of the synthetic verification novel.</p>
  </body>
  </html>`;

  const ch2 = `<?xml version="1.0" encoding="utf-8"?>
  <!DOCTYPE html>
  <html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>Chapter 2: The Journey</title></head>
  <body>
    <h1>Chapter 2</h1>
    <p>The journey continues into pagination and navigation checks.</p>
  </body>
  </html>`;

  zip.file('OEBPS/ch1.xhtml', ch1);
  zip.file('OEBPS/ch2.xhtml', ch2);

  const opf = `<?xml version="1.0" encoding="utf-8"?>
  <package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="BookId">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title>E2E Verification Book</dc:title>
      <dc:creator>Lirune QA Automation</dc:creator>
      <dc:language>en</dc:language>
      <dc:identifier id="BookId">urn:uuid:12345-e2e-lirune</dc:identifier>
    </metadata>
    <manifest>
      <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
      <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
      <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    </manifest>
    <spine toc="ncx">
      <itemref idref="ch1"/>
      <itemref idref="ch2"/>
    </spine>
  </package>`;
  zip.file('OEBPS/content.opf', opf);

  const ncx = `<?xml version="1.0" encoding="utf-8"?>
  <ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
    <head><meta name="dtb:uid" content="urn:uuid:12345-e2e-lirune"/></head>
    <docTitle><text>E2E Verification Book</text></docTitle>
    <navMap>
      <navPoint id="np1" playOrder="1">
        <navLabel><text>Chapter 1</text></navLabel>
        <content src="ch1.xhtml"/>
      </navPoint>
      <navPoint id="np2" playOrder="2">
        <navLabel><text>Chapter 2</text></navLabel>
        <content src="ch2.xhtml"/>
      </navPoint>
    </navMap>
  </ncx>`;
  zip.file('OEBPS/toc.ncx', ncx);

  return await zip.generateAsync({ type: 'arraybuffer' });
}

// 2. CDP Client over WebSocket
class CdpDriver {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
      throw new Error(`CDP evaluation error: ${desc}`);
    }
    return res.result?.value;
  }
}

const SAFE_JS_ESCAPE = {
  '<': '\\u003C',
  '>': '\\u003E',
  '/': '\\u002F',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

function safeJsonLiteral(value) {
  return JSON.stringify(value).replace(/[<>/\u2028\u2029]/g, (ch) => SAFE_JS_ESCAPE[ch]);
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let electronProc = null;
let tmpUserData = null;
let cdp = null;
let electronOutput = '';

try {
  tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'lirune-e2e-'));
  const electronExe = path.resolve(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');

  console.log('[1/9] Bootstrapping real Electron desktop process...');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;

  electronProc = spawn(electronExe, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${tmpUserData}`,
    '--no-sandbox',
    ROOT
  ], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  for (const stream of [electronProc.stdout, electronProc.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      electronOutput = (electronOutput + chunk).slice(-12000);
    });
  }

  // Wait for CDP endpoint
  let pageTarget = null;
  for (let i = 0; i < 30; i++) {
    if (electronProc.exitCode !== null) {
      throw new Error(`Electron exited before CDP was ready (code ${electronProc.exitCode}, signal ${electronProc.signalCode})\n${electronOutput}`);
    }
    await sleep(500);
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json`);
      if (res.ok) {
        const targets = await res.json();
        pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (pageTarget) break;
      }
    } catch {}
  }

  if (!pageTarget) {
    throw new Error(`Failed to attach to Electron CDP on port ${PORT}\n${electronOutput}`);
  }

  console.log('  Attached to Electron CDP:', pageTarget.title);
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });

  cdp = new CdpDriver(ws);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');

  // Wait for page scripts and App/Library coordinators to initialize
  for (let i = 0; i < 40; i++) {
    const ready = await cdp.eval('return document.readyState === "complete" && typeof App !== "undefined" && typeof Library !== "undefined"');
    if (ready === true) break;
    await sleep(250);
  }
  await sleep(500);

  // STEP 1: Verify Core Globals & Preload API
  console.log('[2/9] Verifying App Bootstrap, Core Globals & Desktop Preload API...');
  const appStatus = await cdp.eval(`
    return {
      hasApp: typeof App !== 'undefined',
      hasLibrary: typeof Library !== 'undefined',
      hasDB: typeof NoveraDB !== 'undefined',
      hasEpubLoader: typeof EpubLoader !== 'undefined',
      hasThemeManager: typeof ThemeManager !== 'undefined',
      hasReaderSettings: typeof ReaderSettings !== 'undefined',
      hasUtils: typeof Utils !== 'undefined',
      hasEpubLib: typeof ePub !== 'undefined',
      hasDesktopPreload: typeof window.noveraDesktop !== 'undefined' && window.noveraDesktop.isDesktop === true,
      title: document.title,
      theme: document.documentElement.getAttribute('data-theme')
    };
  `);
  console.log('  Core Globals Status:', appStatus);
  assert.ok(appStatus.hasApp, 'App coordinator must be defined');
  assert.ok(appStatus.hasLibrary, 'Library manager must be defined');
  assert.ok(appStatus.hasDB, 'NoveraDB must be defined');
  assert.ok(appStatus.hasEpubLoader, 'EpubLoader must be defined');
  assert.ok(appStatus.hasDesktopPreload, 'noveraDesktop IPC preload bridge must be exposed');

  const libraryGreetingUi = await cdp.eval(`
    let greetingText = '';
    for (let i = 0; i < 20 && !greetingText; i++) {
      greetingText = document.getElementById('library-greeting-title')?.textContent?.trim() || '';
      if (!greetingText) await new Promise(resolve => setTimeout(resolve, 250));
    }

    const greeting = document.getElementById('library-greeting');
    const searchRow = document.getElementById('lib-search-input')?.closest('.library-search-row');
    const libraryControls = searchRow?.querySelector('.lib-controls');
    const continueSection = document.getElementById('continue-section');
    const libHeader = document.getElementById('lib-header');
    const titleGroup = libHeader?.querySelector('.lib-title-group');
    const booksGrid = document.getElementById('books-grid');
    const sections = [greeting, searchRow, libraryControls, continueSection, titleGroup, booksGrid];
    const isInOrder = sections.every((element, index) =>
      element && (index === sections.length - 1 ||
        (element.compareDocumentPosition(sections[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING))
    );
    const filterValues = Array.from(document.getElementById('filter-select').options)
      .map(option => option.value);

    return {
      approvedFirstLaunch: greetingText === window.LiruneGreetings?.SITUATIONS?.firstLaunch?.text,
      singleHeading: greeting?.children.length === 1 &&
        greeting.children[0].id === 'library-greeting-title' &&
        greeting.children[0].tagName === 'H1',
      isInOrder,
      filterValues
    };
  `);
  assert.equal(libraryGreetingUi.approvedFirstLaunch, true, 'First launch must use the centrally approved greeting');
  assert.equal(libraryGreetingUi.singleHeading, true, 'Greeting section must contain only one heading');
  assert.equal(libraryGreetingUi.isInOrder, true, 'Greeting, search, controls, Continue Reading, and collection must retain order');
  assert.deepEqual(libraryGreetingUi.filterValues, ['all', 'reading', 'favorites', 'finished']);

  // STEP 2: Theme Switching & Reader Theme
  console.log('[3/9] Testing Theme Management (App & Reader Themes)...');
  const themeRes = await cdp.eval(`
    ThemeManager.setAppTheme('light');
    const light = document.documentElement.getAttribute('data-theme');
    ThemeManager.setAppTheme('dark');
    const dark = document.documentElement.getAttribute('data-theme');
    ThemeManager.setReaderTheme('sepia');
    const readerTheme = ThemeManager.getReaderTheme();
    return { light, dark, readerTheme };
  `);
  console.log('  Theme Switching Result:', themeRes);
  assert.equal(themeRes.light, 'light', 'Should switch to light theme');
  assert.equal(themeRes.dark, 'dark', 'Should switch to dark theme');
  assert.equal(themeRes.readerTheme, 'sepia', 'Should switch to sepia reader theme');

  // STEP 3: Settings Persistence
  console.log('[4/9] Testing Reader Settings Persistence & Model Schema...');
  const settingsRes = await cdp.eval(`
    const current = ReaderSettings.getSettings();
    ReaderSettings.setSetting('fontSize', 22);
    ReaderSettings.setSetting('fontFamily', 'Georgia');
    const updated = ReaderSettings.getSettings();
    return { initialSize: current.fontSize, updatedSize: updated.fontSize, font: updated.fontFamily };
  `);
  console.log('  Settings Update Result:', settingsRes);
  assert.equal(settingsRes.updatedSize, 22, 'Settings must reflect updated font size');
  assert.equal(settingsRes.font, 'Georgia', 'Settings must reflect updated font family');

  // STEP 4: Book Ingestion / Importing into Managed Storage & IndexedDB
  console.log('[5/9] Testing Synthetic EPUB Book Ingestion into Managed Storage & IndexedDB...');
  const epubBuffer = await createSyntheticEpub();
  const epubBase64 = Buffer.from(epubBuffer).toString('base64');

  const ingestRes = await cdp.eval(`
    const b64 = "${epubBase64}";
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);

    // Save to native managed disk storage via preload IPC bridge (null auto-computes safeStorageId)
    const diskSave = await window.noveraDesktop.saveBookToStorage('e2e-test.epub', u8.buffer, null);
    if (!diskSave.success) throw new Error('saveBookToStorage failed: ' + diskSave.error);

    const testBookRecord = {
      id: 'e2e-test-book-1',
      title: 'E2E Verification Book',
      author: 'Lirune QA Automation',
      format: 'epub',
      storageId: diskSave.storageId,
      fingerprint: diskSave.fingerprint,
      fileSize: u8.byteLength,
      dateAdded: Date.now(),
      lastReadDate: Date.now()
    };

    await NoveraDB.saveBook(testBookRecord);
    const retrieved = await NoveraDB.getBook('e2e-test-book-1');
    const allBooks = await NoveraDB.getAllBooks();

    return {
      saved: Boolean(retrieved),
      title: retrieved?.title,
      storageId: retrieved?.storageId,
      totalBooks: allBooks.length
    };
  `);
  console.log('  Book Ingestion Result:', ingestRes);
  assert.ok(ingestRes.saved, 'Book record must be stored in IndexedDB');
  assert.equal(ingestRes.title, 'E2E Verification Book');
  assert.ok(ingestRes.storageId, 'Managed storageId must be present');
  assert.ok(ingestRes.totalBooks >= 1, 'Total library books must be at least 1');

  // STEP 5: Opening Reader Interface via App.openReader
  console.log('[6/9] Testing Reader View Transition & Document Mounting...');
  const openRes = await cdp.eval(`
    let errDetail = null;
    let res = null;
    const book = await NoveraDB.getBook('e2e-test-book-1');
    const libView = document.getElementById('library-view');
    const readerView = document.getElementById('reader-view');
    libView.classList.remove('active');
    libView.classList.add('hidden');
    readerView.classList.remove('hidden');
    readerView.classList.add('active');

    try {
      res = await EpubLoader.openBook(book);
    } catch (e) {
      errDetail = e.message;
    }
    const container = document.getElementById('epub-container');
    const isReaderActive = readerView && readerView.classList.contains('active');
    const titleEl = document.getElementById('reader-title');

    return {
      isReaderActive: Boolean(isReaderActive),
      hasContainer: Boolean(container),
      readerTitle: titleEl?.textContent,
      openResult: res,
      errDetail,
      bookFileDataLen: book?.fileData ? book.fileData.byteLength : null
    };
  `);
  console.log('  Reader Opening Result:', openRes);
  assert.ok(openRes.isReaderActive, 'Reader view must be active');
  assert.ok(openRes.hasContainer, 'EPUB container element must exist in DOM');
  assert.match(openRes.readerTitle, /E2E Verification Book/, 'Reader title must reflect opened book');

  // STEP 6: Basic Reading Navigation (Next / Previous)
  console.log('[7/9] Testing Reader Page Navigation Lifecycle...');
  const navRes = await cdp.eval(`
    try {
      EpubLoader.next();
      await new Promise(r => setTimeout(r, 300));
      EpubLoader.prev();
      await new Promise(r => setTimeout(r, 300));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  `);
  console.log('  Navigation Result:', navRes);
  assert.ok(navRes.ok, 'Navigation calls should execute without unhandled error');

  // STEP 6b: Auto-Scroll Real Electron UI & Scrolled Engine Verification
  console.log('[7b/9] Testing Auto-Scroll UI, Speed Controls & Scrolled Container...');
  const autoScrollRes = await cdp.eval(`
    const lines = Array.from({ length: 120 }, (_, i) => 'Line ' + (i + 1) + ' of Lirune Auto-Scroll verification text.').join('\\n\\n');
    const txtBytes = new TextEncoder().encode(lines);
    const savedTxt = await window.noveraDesktop.saveBookToStorage('autoscroll-check.txt', txtBytes.buffer, null);
    const txtBook = {
      id: 'e2e-txt-autoscroll',
      title: 'Auto-Scroll E2E TXT',
      author: 'QA Harness',
      originalName: 'autoscroll-check.txt',
      format: 'txt',
      storageId: savedTxt.storageId,
      fingerprint: savedTxt.fingerprint,
      fileSize: txtBytes.byteLength
    };
    await Reader.open(txtBook);
    for (let i = 0; i < 200; i += 1) {
      const viewport = document.querySelector('.doc-viewport');
      if (viewport && viewport.scrollHeight > viewport.clientHeight + 20) break;
      await new Promise(r => setTimeout(r, 25));
    }
    const initialBtnDisabled = document.getElementById('auto-scroll-btn')?.disabled;
    AutoScroll.setSpeed(180);
    const started = AutoScroll.start();
    const runningState = AutoScroll.getState();
    for (let i = 0; i < 25; i += 1) {
      await new Promise(r => setTimeout(r, 150));
      if ((document.querySelector('.doc-viewport')?.scrollTop || 0) > 5) break;
    }
    const afterScrollTop = document.querySelector('.doc-viewport')?.scrollTop || 0;
    const barVisibleRunning = !document.getElementById('auto-scroll-bar')?.classList.contains('hidden');
    AutoScroll.pause('E2E pause check');
    const pausedTop = document.querySelector('.doc-viewport')?.scrollTop || 0;
    await new Promise(r => setTimeout(r, 120));
    const afterPauseTop = document.querySelector('.doc-viewport')?.scrollTop || 0;
    AutoScroll.hidePanel();
    const stateWhileDismissed = AutoScroll.getState();
    AutoScroll.stop();
    const stoppedState = AutoScroll.getState();
    // Paginated EPUB disables Auto-Scroll honestly
    await ReaderSettings.setSetting('flow', 'paginated');
    const epubBook = await NoveraDB.getBook('e2e-test-book-1');
    await Reader.open(epubBook);
    const paginatedDisabled = document.getElementById('auto-scroll-btn')?.disabled;
    return {
      initialBtnDisabled,
      started,
      runningStatus: runningState.status,
      afterScrollTop,
      barVisibleRunning,
      pausedTop,
      afterPauseTop,
      dismissedPanel: stateWhileDismissed.panelVisible,
      dismissedStatus: stateWhileDismissed.status,
      stoppedStatus: stoppedState.status,
      paginatedDisabled
    };
  `);
  console.log('  Auto-Scroll E2E Result:', autoScrollRes);
  assert.equal(autoScrollRes.initialBtnDisabled, false);
  assert.equal(autoScrollRes.started, true);
  assert.equal(autoScrollRes.runningStatus, 'running');
  assert.ok(autoScrollRes.afterScrollTop > 5, 'Real Electron TXT viewport must advance scrollTop while Auto-Scroll runs');
  assert.equal(autoScrollRes.barVisibleRunning, true);
  assert.equal(autoScrollRes.afterPauseTop, autoScrollRes.pausedTop, 'Paused Auto-Scroll must not move');
  assert.equal(autoScrollRes.dismissedPanel, false);
  assert.equal(autoScrollRes.dismissedStatus, 'paused', 'Dismissing panel must preserve active session');
  assert.equal(autoScrollRes.stoppedStatus, 'inactive');
  assert.equal(autoScrollRes.paginatedDisabled, true, 'Paginated EPUB must disable Auto-Scroll');

  // STEP 7: Unsupported Format (.exe) & Corrupt Archive Validation & Graceful Rejection
  console.log('[8/9] Testing Unsupported Format & Corrupt Archive Validation & Graceful Rejection...');
  const rejectRes = await cdp.eval(`
    try {
      const hostileBytes = new Uint8Array([0x4D, 0x5A, 0x90, 0x00]); // MZ PE header
      const res1 = await window.noveraDesktop.saveBookToStorage('sample.exe', hostileBytes.buffer, null);
      const res2 = await window.noveraDesktop.saveBookToStorage('corrupt.epub', hostileBytes.buffer, null);
      return {
        unsupportedRejected: !res1.success,
        corruptRejected: !res2.success
      };
    } catch (e) {
      return { error: e.message };
    }
  `);
  console.log('  Unsupported & Corrupt Rejection Result:', rejectRes);
  assert.ok(rejectRes.unsupportedRejected, 'Preload storage boundary must refuse unsupported executable files');
  assert.ok(rejectRes.corruptRejected, 'Desktop validation boundary must refuse non-zip binary content');

  // STEP 7B: Live UI Containment & Responsive Overflow Gate
  console.log('[8b/9] Testing Live UI Containment (#lib-nav, #lib-header, #reader-toolbar, #note-modal)...');
  const noteContainment = await cdp.eval(`
    document.getElementById('note-selected-text').textContent = '"' + 'Long quote '.repeat(25) + '"';
    document.getElementById('note-textarea').value = 'Note draft';
    document.getElementById('note-modal').classList.remove('hidden');
    return true;
  `);
  assert.equal(noteContainment, true);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 480, deviceScaleFactor: 1, mobile: false });
  await sleep(150);
  const compactChecks = await cdp.eval(`
    const toRect = (r) => r ? ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }) : null;
    const box = toRect(document.querySelector('#note-modal .modal-box')?.getBoundingClientRect());
    const cancelBtn = toRect(document.getElementById('note-cancel-btn')?.getBoundingClientRect());
    const saveBtn = toRect(document.getElementById('note-save-btn')?.getBoundingClientRect());
    document.getElementById('note-cancel-btn')?.click();
    const modalClosed = document.getElementById('note-modal')?.classList.contains('hidden');
    const tl = toRect(document.querySelector('.toolbar-left')?.getBoundingClientRect());
    const tc = toRect(document.querySelector('.toolbar-center')?.getBoundingClientRect());
    const tr = toRect(document.querySelector('.toolbar-right')?.getBoundingClientRect());
    const toolbarLeftRightOverlap = tl && tr && tr.width > 0 ? tl.right > tr.left + 1 : false;
    const toolbarCenterOverlap = tc && tc.width > 0 && tr ? tc.right > tr.left + 1 : false;
    return { box, cancelBtn, saveBtn, modalClosed, toolbarLeftRightOverlap, toolbarCenterOverlap };
  `);
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  assert.ok(compactChecks.cancelBtn.bottom <= compactChecks.box.bottom + 1, 'Cancel button must remain inside #note-modal box at 640x480');
  assert.ok(compactChecks.saveBtn.bottom <= compactChecks.box.bottom + 1, 'Save button must remain inside #note-modal box at 640x480');
  assert.equal(compactChecks.modalClosed, true, 'Cancel button must close #note-modal');
  assert.equal(compactChecks.toolbarLeftRightOverlap, false, 'Reader toolbar left and right sections must not overlap at 640x480');
  assert.equal(compactChecks.toolbarCenterOverlap, false, 'Reader toolbar center and right sections must not overlap at 640x480');

  // STEP 8: Reading Progress Persistence & Library Return
  console.log('[9/9] Testing Reading Progress Persistence & Library Return Transition...');
  const exitRes = await cdp.eval(`
    // Return to library first so async location generation on the active book settles before saving test progress
    await App.openLibrary();
    await NoveraDB.updateProgress('e2e-test-book-1', {
      currentCfi: 'epubcfi(/6/2[ch1]!/4/2/1:0)',
      progressPercent: 50,
      currentChapter: 'Chapter 1'
    });
    const book = await NoveraDB.getBook('e2e-test-book-1');
    const libView = document.getElementById('library-view');
    const isLibActive = libView && libView.classList.contains('active');

    return {
      progressPercent: book?.progressPercent,
      currentChapter: book?.currentChapter,
      isLibActive: Boolean(isLibActive)
    };
  `);
  console.log('  State & Transition Result:', exitRes);
  assert.equal(exitRes.progressPercent, 50, 'Progress must be persisted in IndexedDB');
  assert.equal(exitRes.currentChapter, 'Chapter 1', 'Current chapter must be recorded');
  assert.ok(exitRes.isLibActive, 'Library view must be active after exit');

  // STEP 10: Virtual Archive Library Folder E2E Verification
  console.log('[10/10] Testing Virtual Archive Library Folder Import, Selective Open & Temp Cleanup...');
  const vaZip = new JSZip();
  vaZip.file('fiction/archive-novel.txt', 'Virtual archive story chapter 1. '.repeat(60));
  vaZip.file('fiction/archive-other.txt', 'Sibling book that must not become a permanent Library book.');
  const vaZipBuf = await vaZip.generateAsync({ type: 'nodebuffer' });
  const vaZipPath = path.join(tmpUserData, 'e2e-unauthorized.zip');
  fs.writeFileSync(vaZipPath, vaZipBuf);

  const vaZipBytes = Array.from(vaZipBuf);

  const vaRes = await cdp.eval(`
    const hasOldDirect = Boolean(document.getElementById('direct-open-file-btn'));
    const hasOldArchiveTile = Boolean(document.getElementById('import-archive-btn'));
    const hasFilesTile = Boolean(document.getElementById('import-file-btn'));
    const hasFolderTile = Boolean(document.getElementById('import-folder-btn'));

    const booksBefore = (await NoveraDB.getAllBooks()).length;
    const blockedUnauthorized = await Library.importArchiveContainers([{ path: ${safeJsonLiteral(vaZipPath)}, name: 'e2e-unauthorized.zip' }]);
    const imported = await Library.importArchiveContainers([{ data: new Uint8Array(${safeJsonLiteral(vaZipBytes)}), name: 'e2e-shelf.zip' }]);
    const archivesAfter = await NoveraDB.getAllArchives();
    const booksAfterImport = (await NoveraDB.getAllBooks()).length;
    const folderCardPresent = Boolean(document.querySelector('.archive-folder-card'));

    // Open virtual archive folder modal and drill into 'fiction'
    await Library.openVirtualArchiveFolder(imported[0]);
    let dirRow = null;
    for (let i = 0; i < 40 && !dirRow; i++) {
      await new Promise(r => setTimeout(r, 50));
      dirRow = document.querySelector('#archive-book-list .archive-book-item[data-path="fiction"]');
    }
    dirRow?.click();
    let bookRow = null;
    for (let i = 0; i < 40 && !bookRow; i++) {
      await new Promise(r => setTimeout(r, 50));
      bookRow = document.querySelector('#archive-book-list .archive-book-item[data-path="fiction/archive-novel.txt"]');
    }
    const listText = bookRow?.textContent || '';

    // Selectively open entry via temp file without adding permanent Library row
    const arch = archivesAfter[0];
    const tempExtract = await window.noveraDesktop.extractArchiveEntryTemp({ storageId: arch.storageId, entryPath: 'fiction/archive-novel.txt' });
    await NoveraDB.saveArchiveEntryProgress({
      id: 'archbook_e2e_test_1',
      archiveId: arch.id,
      entryPath: 'fiction/archive-novel.txt',
      title: 'archive-novel',
      format: 'txt',
      currentCfi: '',
      progressPercent: 0,
      currentChapter: 'Reading',
      lastReadDate: Date.now()
    });
    await App.openReader('archbook_e2e_test_1', {
      id: 'archbook_e2e_test_1',
      archiveId: arch.id,
      entryPath: 'fiction/archive-novel.txt',
      title: 'archive-novel',
      author: 'e2e-shelf',
      originalName: 'archive-novel.txt',
      format: 'txt',
      size: tempExtract.size,
      tempPath: tempExtract.tempPath,
      isArchiveEntry: true,
      isDirectOpen: false
    });
    await new Promise(r => setTimeout(r, 250));
    await NoveraDB.updateProgress('archbook_e2e_test_1', { currentCfi: 'scroll:120', progressPercent: 42, currentChapter: 'Part 2' });
    const savedArchProg = await NoveraDB.getArchiveEntryProgress('archbook_e2e_test_1');
    const booksAfterEntryOpen = (await NoveraDB.getAllBooks()).length;

    await App.openLibrary();
    await new Promise(r => setTimeout(r, 150));

    // Verify search & filter recovery + accessible collection checkboxes in live DOM
    const searchEl = document.getElementById('lib-search-input');
    const clearEmptyBtn = document.getElementById('clear-search-btn');
    if (searchEl) {
      searchEl.value = 'no_matching_book_e2e';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 220));
    }
    const searchEmptyBtnText = clearEmptyBtn?.textContent?.trim() || '';
    clearEmptyBtn?.click();
    await new Promise(r => setTimeout(r, 80));
    const searchClearedFocused = document.activeElement === searchEl && (searchEl?.value || '') === '';

    const filterSel = document.getElementById('filter-select');
    if (filterSel) {
      filterSel.value = 'favorites';
      filterSel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 80));
    }
    const filterEmptyBtnText = clearEmptyBtn?.textContent?.trim() || '';
    clearEmptyBtn?.click();
    await new Promise(r => setTimeout(r, 80));
    const filterReset = filterSel?.value === 'all';

    const collSel = document.getElementById('collection-select');
    if (collSel) {
      collSel.value = '__new__';
      collSel.dispatchEvent(new Event('change'));
    }
    await new Promise(r => setTimeout(r, 80));
    const collNameInput = document.getElementById('collection-name-input');
    if (collNameInput) collNameInput.value = 'E2E Shelf';
    document.getElementById('save-collection-btn')?.click();
    await new Promise(r => setTimeout(r, 140));
    if (collSel) {
      collSel.value = 'all';
      collSel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 100));
    }
    const collsAfterCreate = await NoveraDB.getCollections();
    const e2eColl = collsAfterCreate.find(c => c.name === 'E2E Shelf');
    const firstCard = document.querySelector('#books-grid .book-card[data-book-id]');
    if (firstCard && e2eColl) {
      firstCard.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
      await new Promise(r => setTimeout(r, 60));
      document.getElementById('ctx-collection')?.click();
      await new Promise(r => setTimeout(r, 120));
    }
    const collCb = document.querySelector('#add-to-collection-list label.add-to-collection-item input.add-to-collection-checkbox');
    const collCbFocusable = Boolean(collCb && !collCb.hasAttribute('aria-hidden') && collCb.tabIndex >= 0);
    collCb?.click();
    await new Promise(r => setTimeout(r, 120));
    const collMemberAdded = Boolean(document.querySelector('#add-to-collection-list input.add-to-collection-checkbox')?.checked);
    document.getElementById('close-add-to-collection-btn')?.click();
    await new Promise(r => setTimeout(r, 80));
    let collFilterCount = 0;
    if (collSel && e2eColl) {
      collSel.value = e2eColl.id;
      collSel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 100));
      collFilterCount = document.querySelectorAll('#books-grid .book-card[data-book-id]').length;
      collSel.value = 'all';
      collSel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 80));
      await NoveraDB.deleteCollection(e2eColl.id);
    }

    // Verify warm-switching from an open Library book directly into a second document cleans up and renders new title
    const libBooks = await NoveraDB.getAllBooks();
    let warmSwitchTitle = '';
    let warmReaderOpen = false;
    if (libBooks[0]) {
      await App.openReader(libBooks[0].id);
      await new Promise(r => setTimeout(r, 150));
      const secondBytes = new TextEncoder().encode('Second warm-switch document opened cleanly without stale state. '.repeat(25));
      await App.openDirectReader({
        id: 'direct_warm_switch_e2e',
        title: 'Warm Switch Note',
        originalName: 'warm-switch.txt',
        format: 'txt',
        fileData: secondBytes.buffer,
        isDirectOpen: true
      });
      await new Promise(r => setTimeout(r, 180));
      warmSwitchTitle = document.getElementById('reader-title')?.textContent?.trim() || '';
      warmReaderOpen = document.body.classList.contains('reader-open');
      await App.openLibrary();
      await new Promise(r => setTimeout(r, 120));
    }

    return {
      hasOldDirect,
      hasOldArchiveTile,
      hasFilesTile,
      hasFolderTile,
      booksBefore,
      blockedUnauthorizedCount: blockedUnauthorized.length,
      booksAfterImport,
      booksAfterEntryOpen,
      archivesCount: archivesAfter.length,
      folderCardPresent,
      listText,
      searchEmptyBtnText,
      searchClearedFocused,
      filterEmptyBtnText,
      filterReset,
      collCbFocusable,
      collMemberAdded,
      collFilterCount,
      warmSwitchTitle,
      warmReaderOpen,
      tempPath: tempExtract.tempPath,
      savedPct: savedArchProg?.progressPercent
    };
  `);
  try { fs.unlinkSync(vaZipPath); } catch {}
  console.log('  Virtual Archive E2E Result:', vaRes);
  assert.equal(vaRes.hasOldDirect, false, 'Open Directly tile must be removed');
  assert.equal(vaRes.hasOldArchiveTile, false, 'Archive tile must be removed');
  assert.equal(vaRes.hasFilesTile, true);
  assert.equal(vaRes.hasFolderTile, true);
  assert.equal(vaRes.blockedUnauthorizedCount, 0, 'Unauthorized archive filePath must be rejected by IPC allowlist');
  assert.equal(vaRes.archivesCount, 1);
  assert.equal(vaRes.folderCardPresent, true, 'Library must render archive folder card');
  assert.equal(vaRes.booksAfterImport, vaRes.booksBefore, 'Importing archive must not create fake Book rows');
  assert.equal(vaRes.booksAfterEntryOpen, vaRes.booksBefore, 'Opening an archive book must not create a permanent Book row');
  assert.ok(vaRes.listText.includes('archive-novel.txt'));
  assert.equal(vaRes.searchEmptyBtnText, 'Clear search');
  assert.equal(vaRes.searchClearedFocused, true, 'Clear search must reset query and return focus to search box');
  assert.equal(vaRes.filterEmptyBtnText, 'Show all books');
  assert.equal(vaRes.filterReset, true, 'Show all books must reset Favorites filter to All');
  assert.equal(vaRes.collCbFocusable, true, 'Manage books checkboxes must be keyboard focusable');
  assert.equal(vaRes.collMemberAdded, true, 'Collection checkbox toggle must persist');
  assert.equal(vaRes.collFilterCount, 1, 'Inline #collection-select must filter library to selected collection');
  assert.equal(vaRes.warmSwitchTitle, 'Warm Switch Note', 'Switching directly to a second open document must replace already open title');
  assert.equal(vaRes.warmReaderOpen, true, 'Reader must remain open after direct-open book switch');
  assert.equal(vaRes.savedPct, 42, 'Progress for archive entry must persist');
  assert.equal(fs.existsSync(vaRes.tempPath), false, 'Temp extracted file must be cleaned up after returning to library');

  console.log('\n================================================================');
  console.log('       ALL 10 WINDOWS DESKTOP E2E TESTS PASSED SUCCESSFULLY!   ');
  console.log('================================================================\n');
  process.exitCode = 0;
} catch (err) {
  console.error('\n✖ Windows Desktop E2E Test Failed:', err);
  process.exitCode = 1;
} finally {
  console.log('Shutting down Electron test instance...');
  if (cdp?.ws) {
    try { cdp.ws.close(); } catch {}
  }
  if (electronProc) {
    try { electronProc.kill(); } catch {}
  }
  if (tmpUserData) {
    try { fs.rmSync(tmpUserData, { recursive: true, force: true }); } catch {}
  }
  process.exit(process.exitCode || 0);
}
