'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('desktop print wires trusted reader:print, render-print-preview, and save-print-pdf IPC in main.js and preload.js', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');

  assert.match(preloadSrc, /renderPrintPreview:\s*\(options\)\s*=>\s*ipcRenderer\.invoke\('reader:render-print-preview',\s*options\)/);
  assert.match(preloadSrc, /savePrintPdf:\s*\(options\)\s*=>\s*ipcRenderer\.invoke\('reader:save-print-pdf',\s*options\)/);
  assert.match(preloadSrc, /printDocument:\s*\(options\)\s*=>\s*ipcRenderer\.invoke\('reader:print',\s*options\)/);
  assert.match(mainSrc, /registerHandle\('reader:render-print-preview'/);
  assert.match(mainSrc, /webContents\.printToPDF\(/);
  assert.match(mainSrc, /registerHandle\('reader:save-print-pdf'/);
  assert.match(mainSrc, /registerHandle\('reader:print',\s*\(event,\s*options = \{\}\)\s*=>\s*\{[\s\S]*requireTrustedSender\(event\)/);
  assert.match(mainSrc, /webContents\.print\(/);
});

test('desktop reader hides print for unsupported formats (epub/comics/images), keeps notes/docs/pdf/md, and renders preview modal', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'js', 'reader', 'readerController.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'css', 'reader.css'), 'utf8');

  assert.match(htmlSrc, /id="print-reader-btn"/);
  assert.match(htmlSrc, /id="print-preview-modal"/);
  assert.doesNotMatch(htmlSrc, /id="print-reader-btn"[^>]*on[a-z]+=/i);
  assert.match(ctrlSrc, /NON_PRINTABLE_FORMATS/);
  assert.match(ctrlSrc, /isPrintableFormat/);
  assert.match(ctrlSrc, /printBtn\.classList\.toggle\('hidden',\s*!canPrint\)/);
  assert.match(appSrc, /Ctrl',\s*'P'/);
  assert.match(appSrc, /printCurrentReader/);
  assert.match(appSrc, /renderPrintPreviewPages/);
  assert.match(cssSrc, /@media print\s*\{[\s\S]*#reader-toolbar[\s\S]*\.panel[\s\S]*display:\s*none\s*!important/);
});
