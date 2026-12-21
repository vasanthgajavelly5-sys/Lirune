'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const BookFormat = require('../../js/formats.js');

test('XHTML standalone files detect as html and are in importExtensions', async () => {
  assert.ok(BookFormat.importExtensions().includes('xhtml'));
  assert.ok(BookFormat.importExtensions().includes('kf8'));
  assert.ok(BookFormat.importExtensions().includes('prc'));

  const xmlPrologXhtml = Buffer.from(
    '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Doc</title></head><body><p>Hello</p></body></html>',
    'utf8'
  );
  const res1 = await BookFormat.detect('standalone.xhtml', xmlPrologXhtml);
  assert.equal(res1.id, 'html');
  assert.equal(res1.supported, true);

  const plainXhtml = Buffer.from('<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Hi</p></body></html>', 'utf8');
  const res2 = await BookFormat.detect('renamed.txt', plainXhtml);
  assert.equal(res2.id, 'html');
  assert.equal(res2.supported, true);
});

test('PalmDOC TEXtREAd (.prc) and BOOKMOBI (.kf8) detect cleanly', async () => {
  const mkPalmHeader = (magic8) => {
    const buf = Buffer.alloc(128, 0);
    Buffer.from(magic8, 'ascii').copy(buf, 60);
    return buf;
  };

  const prcRes = await BookFormat.detect('novel.prc', mkPalmHeader('TEXtREAd'));
  assert.equal(prcRes.id, 'mobi');
  assert.equal(prcRes.supported, true);

  const kf8Res = await BookFormat.detect('ebook.kf8', mkPalmHeader('BOOKMOBI'));
  assert.equal(kf8Res.id, 'azw3');
  assert.equal(kf8Res.supported, true);
});
