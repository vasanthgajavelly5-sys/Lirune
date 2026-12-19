const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('1.3: Second instance (lock denied) must not register IPC, lifecycle, or delete archive-temp files', () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lirune-lock-repro-'));
  const archiveTempFile = path.join(userDataDir, 'archive-temp', 'session-1', 'first-instance-book.epub');
  fs.mkdirSync(path.dirname(archiveTempFile), { recursive: true });
  fs.writeFileSync(archiveTempFile, 'active archive temp data');

  const appEvents = new Map();
  let quitCalled = 0;
  let whenReadyCalled = 0;
  const ipcHandlers = [];

  const mockElectron = {
    app: {
      setAppUserModelId: () => {},
      requestSingleInstanceLock: () => false,
      on: (evt, fn) => {
        if (!appEvents.has(evt)) appEvents.set(evt, []);
        appEvents.get(evt).push(fn);
      },
      quit: () => {
        quitCalled++;
        for (const fn of (appEvents.get('before-quit') || [])) fn();
      },
      getPath: (name) => path.join(userDataDir, name === 'userData' ? '.' : name),
      whenReady: () => {
        whenReadyCalled++;
        return { then: () => {} };
      }
    },
    BrowserWindow: class {},
    dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
    shell: { openExternal: () => {} },
    ipcMain: {
      handle: (ch) => { ipcHandlers.push(ch); },
      on: () => {}
    },
    session: { defaultSession: { setPermissionRequestHandler: () => {}, setPermissionCheckHandler: () => {} } }
  };

  delete require.cache[require.resolve('../../main.js')];
  require.cache[require.resolve('electron')] = { exports: mockElectron };
  require('../../main.js');

  assert.equal(quitCalled, 1, 'Losing instance must call app.quit()');
  assert.equal(whenReadyCalled, 0, 'Losing instance must not call app.whenReady()');
  assert.equal(ipcHandlers.length, 0, 'Losing instance must not register IPC handlers');
  assert.equal(appEvents.has('before-quit'), false, 'Losing instance must not register before-quit');
  assert.equal(fs.existsSync(archiveTempFile), true, 'First instance archive-temp file must remain intact');
});
