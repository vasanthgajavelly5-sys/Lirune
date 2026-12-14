const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function readIcoSizes(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.readUInt16LE(0), 0);
  assert.equal(buf.readUInt16LE(2), 1);
  const count = buf.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const w = buf[off] || 256;
    const h = buf[off + 1] || 256;
    sizes.push(`${w}x${h}`);
  }
  return sizes;
}

test('App and file-association icons exist with distinct designs and full Windows ICO sizes', () => {
  const appSvg = fs.readFileSync(path.join(ROOT, 'assets/branding/app-icon.svg'), 'utf8');
  const fileSvg = fs.readFileSync(path.join(ROOT, 'assets/branding/file-icon.svg'), 'utf8');
  assert.ok(appSvg.includes('#426F86'), 'App SVG must match Lirune slate-blue default accent');
  assert.ok(fileSvg.includes('#426F86'), 'File SVG must share Lirune slate-blue palette');
  assert.ok(!fileSvg.includes('Serif Letter L'), 'File SVG must exclude center letter L');

  const required = ['16x16', '20x20', '24x24', '32x32', '40x40', '48x48', '64x64', '128x128', '256x256'];
  const appIcoPath = path.join(ROOT, 'assets/icon.ico');
  const fileIcoPath = path.join(ROOT, 'assets/file-icon.ico');
  assert.deepEqual(readIcoSizes(appIcoPath).sort(), [...required].sort());
  assert.deepEqual(readIcoSizes(fileIcoPath).sort(), [...required].sort());
  assert.notEqual(
    fs.readFileSync(appIcoPath).compare(fs.readFileSync(fileIcoPath)),
    0,
    'App ICO and file-association ICO must be distinct assets'
  );
});

test('Windows packaging and runtime ProgID registry use separate file-icon.ico for associations', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');

  assert.equal(pkg.build.win.icon, 'assets/icon.ico');
  assert.equal(pkg.build.nsis.installerIcon, 'assets/icon.ico');
  assert.equal(pkg.build.nsis.uninstallerIcon, 'assets/icon.ico');
  assert.ok(
    pkg.build.win.fileAssociations.every((fa) => fa.icon === 'assets/file-icon.ico'),
    'Every Windows fileAssociation must use assets/file-icon.ico'
  );
  assert.ok(
    Array.isArray(pkg.build.extraResources) &&
      pkg.build.extraResources.some((r) => r.from === 'assets/file-icon.ico' && r.to === 'file-icon.ico'),
    'extraResources must unpack file-icon.ico outside app.asar for Windows Explorer'
  );
  assert.ok(mainJs.includes("path.join(process.resourcesPath, 'file-icon.ico')"));

  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('#202124'), 'Desktop header must not retain legacy black #202124 inline SVG logo');
  assert.ok(indexHtml.includes('<img src="assets/icon.png"'), 'Desktop header must render approved assets/icon.png');
});
