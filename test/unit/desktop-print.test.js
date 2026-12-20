'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('desktop print wires trusted reader:print IPC in main.js and preload.js', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');

  assert.match(preloadSrc, /printDocument:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('reader:print'\)/);
  assert.match(mainSrc, /registerHandle\('reader:print',\s*\(event\)\s*=>\s*\{[\s\S]*requireTrustedSender\(event\)/);
  assert.match(mainSrc, /webContents\.print\(\s*\{\s*silent:\s*false,\s*printBackground:\s*true\s*\}/);
});

test('desktop reader includes CSP-safe print button, Ctrl+P shortcut, and @media print chrome hiding', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'css', 'reader.css'), 'utf8');

  assert.match(htmlSrc, /id="print-reader-btn"/);
  assert.doesNotMatch(htmlSrc, /id="print-reader-btn"[^>]*on[a-z]+=/i);
  assert.match(appSrc, /Ctrl',\s*'P'|'Ctrl',\s*'P'/);
  assert.match(appSrc, /printCurrentReader/);
  assert.match(cssSrc, /@media print\s*\{[\s\S]*#reader-toolbar[\s\S]*\.panel[\s\S]*display:\s*none\s*!important/);
});
