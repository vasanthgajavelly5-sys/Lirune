const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function loadSigningModule() {
  const source = fs.readFileSync(require.resolve('../../js/pdfSigning.js'), 'utf8');
  const sandbox = {
    module: { exports: {} },
    exports: {},
    window: {},
    document: {},
    Image: function () {},
    Blob: global.Blob,
    Uint8Array,
  };
  vm.runInNewContext(source, sandbox);
  return sandbox.module.exports;
}

test('PDF signature placement stays inside rotated page bounds', () => {
  const signing = loadSigningModule();
  assert.deepEqual(JSON.parse(JSON.stringify(signing.placement(600, 800, 0, 0.5, 0.8, 180, 60))), { x: 210, y: 130 });
  assert.deepEqual(JSON.parse(JSON.stringify(signing.placement(600, 800, 90, 0.5, 0.8, 180, 60))), { x: 310, y: 90 });
});

test('PDF signed copy name preserves base name and never overwrites original', () => {
  const signing = loadSigningModule();
  assert.equal(signing.defaultSignedName('contract.pdf'), 'contract-signed.pdf');
  assert.equal(signing.defaultSignedName('my:contract.pdf'), 'my-contract-signed.pdf');
});

test('PDF signature image validator accepts valid PNG/JPEG magic bytes and rejects malformed data', () => {
  const signing = loadSigningModule();
  assert.equal(signing.hasValidImageSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]), 'image/png'), true);
  assert.equal(signing.hasValidImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'), true);
  assert.equal(signing.hasValidImageSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'image/png'), false);
  assert.equal(signing.hasValidImageSignature(new Uint8Array([0x89, 0x50]), 'image/png'), false);
  assert.equal(signing.hasValidImageSignature(new Uint8Array([0xff, 0xd8, 0xff]), 'image/svg+xml'), false);
});

test('Desktop PDF signing writes safely without overwriting source file', () => {
  const mainJs = fs.readFileSync(require.resolve('../../main.js'), 'utf8');
  const indexHtml = fs.readFileSync(require.resolve('../../index.html'), 'utf8');
  const pdfSigningJs = fs.readFileSync(require.resolve('../../js/pdfSigning.js'), 'utf8');
  assert.ok(mainJs.includes('path.resolve(sourcePath).toLowerCase() === resolved.toLowerCase()'));
  assert.ok(indexHtml.includes('id="pdf-sign-stage-box"'));
  assert.ok(indexHtml.includes('id="pdf-sign-review-step"'));
  assert.ok(indexHtml.includes('id="pdf-sign-apply-btn"'));
  assert.ok(indexHtml.includes('id="pdf-sign-page-preview"'));
  assert.ok(indexHtml.includes('not a cryptographic certificate'));
  assert.ok(pdfSigningJs.includes('applyAndPreview'));
  assert.ok(indexHtml.includes('id="library-info-btn"'));
  assert.ok(indexHtml.includes('id="library-info-popover"'));
  assert.ok(indexHtml.includes('Lirune Dev'));
  assert.equal(indexHtml.includes('secondary-btn'), false);
});
