#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const mobilePkg = JSON.parse(fs.readFileSync(path.join(root, 'mobile', 'package.json'), 'utf8'));

const FORBIDDEN_PATTERN = /(^|\/)(\.env(\..*)?|\.local-private\/.*|.*\.(keystore|jks|pem|key|pfx|p12|p8|mobileprovision))$|^dist\/|^release\/.*-artifacts\//i;

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeDeterministicZip(outputPath, files) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 6;

  for (const relPath of files) {
    const absPath = path.join(root, relPath);
    const raw = fs.readFileSync(absPath);
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const useStore = compressed.length >= raw.length;
    const payload = useStore ? raw : compressed;
    const method = useStore ? 0 : 8;
    const crc = crc32(raw);
    const nameBuf = Buffer.from(relPath, 'utf8');

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localChunks.push(local, payload);
    centralChunks.push(central);
    offset += local.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const archive = Buffer.concat([...localChunks, centralDir, eocd]);
  fs.writeFileSync(outputPath, archive);
  const sha256 = crypto.createHash('sha256').update(archive).digest('hex').toUpperCase();
  return { size: archive.length, sha256, count: files.length };
}

function getTrackedFiles() {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root });
  return out
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .filter((f) => !FORBIDDEN_PATTERN.test(f))
    .filter((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile())
    .sort();
}

function matchesAny(file, prefixes) {
  return prefixes.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));
}

const SHARED_DOCS = [
  'LICENSE',
  'COPYRIGHT.md',
  'CONTRIBUTING.md',
  'TRADEMARK.md',
  'THIRD_PARTY_NOTICES.md',
  'README.md',
  'format-catalogue.json',
  'shared/',
  'licenses/',
  'release/compliance/',
];

const WINDOWS_PATHS = [
  ...SHARED_DOCS,
  'package.json',
  'package-lock.json',
  '.npmrc',
  'main.js',
  'preload.js',
  'index.html',
  'Launch-Lirune.bat',
  'css/',
  'js/',
  'assets/',
  'scripts/',
];

const ANDROID_PATHS = [
  ...SHARED_DOCS,
  'mobile/package.json',
  'mobile/package-lock.json',
  'mobile/app.json',
  'mobile/tsconfig.json',
  'mobile/babel.config.js',
  'mobile/metro.config.js',
  'mobile/expo-env.d.ts',
  'mobile/app/',
  'mobile/assets/',
  'mobile/components/',
  'mobile/constants/',
  'mobile/hooks/',
  'mobile/i18n/',
  'mobile/models/',
  'mobile/plugins/',
  'mobile/repositories/',
  'mobile/scripts/',
  'mobile/services/',
  'mobile/state/',
  'mobile/theme/',
  'mobile/utils/',
  'scripts/generate-format-catalogue.js',
  'scripts/validate-format-catalogue.js',
  'scripts/check-apk-offline.js',
  'scripts/patch-android-storage.mjs',
];

const IOS_PATHS = [
  ...ANDROID_PATHS,
  '.github/workflows/ios-build.yml',
  'scripts/ios-build.sh',
  'scripts/ios-doctor.sh',
];

const allTracked = getTrackedFiles();
const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const outDir = path.join(root, 'dist', 'corresponding-source');

const bundles = [
  {
    platform: 'Windows',
    version: pkg.version,
    filename: `Lirune-Reader-${pkg.version}-Windows-Corresponding-Source.zip`,
    prefixes: WINDOWS_PATHS,
  },
  {
    platform: 'Android',
    version: mobilePkg.version,
    filename: `Lirune-Reader-${mobilePkg.version}-Android-Corresponding-Source.zip`,
    prefixes: ANDROID_PATHS,
  },
  {
    platform: 'iOS',
    version: '5.1.0',
    filename: `Lirune-Reader-5.1.0-iOS-Corresponding-Source.zip`,
    prefixes: IOS_PATHS,
  },
];

const summary = [];
for (const b of bundles) {
  const selected = allTracked.filter((f) => matchesAny(f, b.prefixes));
  const outPath = path.join(outDir, b.filename);
  const res = writeDeterministicZip(outPath, selected);
  summary.push({ ...b, path: path.relative(root, outPath), commit: headSha, ...res });
  console.log(`${b.platform} (${b.version}) -> ${res.count} files, ${res.size} bytes, SHA256=${res.sha256}`);
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(summary, null, 2));
}
