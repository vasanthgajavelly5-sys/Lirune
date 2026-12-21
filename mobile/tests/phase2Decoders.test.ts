import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeTiffAllPages, inspectTiffBuffer } from '../services/image/tiffDecoder.ts';
import { EmailParser } from '../services/email/EmailParser.ts';
import { MsgParser, decompressCompressedRtf } from '../services/email/MsgParser.ts';
import { FormatDetector } from '../services/discovery/FormatDetector.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');

function writeU16LE(buf: Uint8Array, off: number, val: number) {
  buf[off] = val & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
}

function writeU32LE(buf: Uint8Array, off: number, val: number) {
  buf[off] = val & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
  buf[off + 2] = (val >>> 16) & 0xff;
  buf[off + 3] = (val >>> 24) & 0xff;
}

/** Build a minimal 2-page little-endian uncompressed RGB TIFF (page 2 rotated 90 deg CW via t274=6). */
function buildTwoPageTiff(): Uint8Array {
  // Layout:
  // 0..7: Header (II 42, IFD0 @ 8)
  // IFD0: 9 tags (8 + 2 + 9*12 + 4 = 122 bytes -> next IFD @ 140)
  // BitsPerSample [8,8,8] @ 132 (6 bytes)
  // Pixel1 2x1 RGB @ 140 (6 bytes)
  // IFD1 @ 150: 10 tags (2 + 10*12 + 4 = 126 -> ends 276)
  // BitsPerSample [8,8,8] @ 278 (6 bytes)
  // Pixel2 2x1 RGB @ 284 (6 bytes)
  const out = new Uint8Array(320);
  out[0] = 0x49; out[1] = 0x49;
  writeU16LE(out, 2, 42);
  writeU32LE(out, 4, 8);

  const writeTag = (off: number, tag: number, type: number, count: number, val: number) => {
    writeU16LE(out, off, tag);
    writeU16LE(out, off + 2, type);
    writeU32LE(out, off + 4, count);
    writeU32LE(out, off + 8, val);
  };

  // Page 1 IFD at 8: 2x1 RGB -> pixels at 140, BPS at 132
  writeU16LE(out, 132, 8); writeU16LE(out, 134, 8); writeU16LE(out, 136, 8);
  out[140] = 255; out[141] = 0; out[142] = 0;
  out[143] = 0; out[144] = 255; out[145] = 0;

  let p = 8;
  writeU16LE(out, p, 9); p += 2;
  writeTag(p, 256, 4, 1, 2); p += 12; // Width = 2
  writeTag(p, 257, 4, 1, 1); p += 12; // Height = 1
  writeTag(p, 258, 3, 3, 132); p += 12; // BitsPerSample
  writeTag(p, 259, 3, 1, 1); p += 12; // Compression = None
  writeTag(p, 262, 3, 1, 2); p += 12; // Photometric = RGB
  writeTag(p, 273, 4, 1, 140); p += 12; // StripOffsets
  writeTag(p, 277, 3, 1, 3); p += 12; // SamplesPerPixel = 3
  writeTag(p, 278, 4, 1, 1); p += 12; // RowsPerStrip = 1
  writeTag(p, 279, 4, 1, 6); p += 12; // StripByteCounts = 6
  writeU32LE(out, p, 150); // Next IFD = 150

  // Page 2 IFD at 150: 2x1 RGB with Orientation = 6 (rotated 90 CW -> 1x2 output!)
  writeU16LE(out, 278, 8); writeU16LE(out, 280, 8); writeU16LE(out, 282, 8);
  out[284] = 0; out[285] = 0; out[286] = 255;
  out[287] = 255; out[288] = 255; out[289] = 0;

  p = 150;
  writeU16LE(out, p, 10); p += 2;
  writeTag(p, 256, 4, 1, 2); p += 12;
  writeTag(p, 257, 4, 1, 1); p += 12;
  writeTag(p, 258, 3, 3, 278); p += 12;
  writeTag(p, 259, 3, 1, 1); p += 12;
  writeTag(p, 262, 3, 1, 2); p += 12;
  writeTag(p, 273, 4, 1, 284); p += 12;
  writeTag(p, 274, 3, 1, 6); p += 12; // EXIF Orientation = 6 (swap W/H)
  writeTag(p, 277, 3, 1, 3); p += 12;
  writeTag(p, 278, 4, 1, 1); p += 12;
  writeTag(p, 279, 4, 1, 6); p += 12;
  writeU32LE(out, p, 0);

  return out;
}

/** Build a compact valid CFBF/OLE2 .msg file in-memory with FAT sectors and UTF-16LE MAPI streams. */
function buildSyntheticMsg(streams: { name: string; bytes: Uint8Array; type?: number; startChild?: number; left?: number; right?: number }[], rootProperties?: Uint8Array): Uint8Array {
  const sectorSize = 512;
  const allEntries = [
    { name: 'Root Entry', type: 5, left: -1, right: -1, child: streams.length > 0 ? 1 : -1, data: new Uint8Array(0) },
    ...streams.map((s, idx) => ({
      name: s.name,
      type: s.type ?? 2,
      left: s.left ?? -1,
      right: s.right ?? (idx + 2 <= streams.length ? idx + 2 : -1),
      child: s.startChild ?? -1,
      data: s.bytes,
    })),
  ];
  if (rootProperties) {
    allEntries.push({
      name: '__properties_version1.0',
      type: 2,
      left: -1,
      right: -1,
      child: -1,
      data: rootProperties,
    });
    if (allEntries.length > 2) {
      allEntries[allEntries.length - 2].right = allEntries.length - 1;
    }
  }

  // Allocate sectors: 0 = FAT, 1..dirSectors = Directory, rest = stream data sectors
  const dirSectors = Math.ceil((allEntries.length * 128) / sectorSize);
  let nextSec = 1 + dirSectors;
  const fat = new Array<number>(128).fill(0xffffffff);
  fat[0] = 0xfffffffd; // FATSECT
  for (let s = 1; s < 1 + dirSectors; s++) {
    fat[s] = s < dirSectors ? s + 1 : 0xfffffffe;
  }

  const startSectors = new Array<number>(allEntries.length).fill(0xfffffffe);
  const streamChunks: { startSec: number; data: Uint8Array }[] = [];

  for (let i = 1; i < allEntries.length; i++) {
    const e = allEntries[i];
    if (e.type !== 2 || e.data.length === 0) continue;
    const count = Math.ceil(e.data.length / sectorSize);
    startSectors[i] = nextSec;
    streamChunks.push({ startSec: nextSec, data: e.data });
    for (let k = 0; k < count; k++) {
      fat[nextSec + k] = k === count - 1 ? 0xfffffffe : nextSec + k + 1;
    }
    nextSec += count;
  }

  const totalFileSize = (1 + nextSec) * sectorSize;
  const buf = new Uint8Array(totalFileSize);
  // Header
  buf.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
  writeU16LE(buf, 24, 0x003e);
  writeU16LE(buf, 26, 0x0003);
  writeU16LE(buf, 28, 0xfffe);
  writeU16LE(buf, 30, 9); // 512B sector
  writeU16LE(buf, 32, 6); // 64B mini
  writeU32LE(buf, 44, 1); // 1 FAT sector
  writeU32LE(buf, 48, 1); // First directory sector
  writeU32LE(buf, 56, 0); // Force all streams into main FAT so >64B isn't needed
  writeU32LE(buf, 60, 0xfffffffe);
  writeU32LE(buf, 68, 0xfffffffe);
  writeU32LE(buf, 76, 0); // DIFAT[0] = sector 0
  for (let i = 1; i < 109; i++) writeU32LE(buf, 76 + i * 4, 0xffffffff);

  // Sector 0 = FAT
  for (let i = 0; i < 128; i++) writeU32LE(buf, sectorSize + i * 4, fat[i]);

  // Directory entries at sector 1..
  const dirBase = sectorSize * 2;
  for (let i = 0; i < allEntries.length; i++) {
    const e = allEntries[i];
    const off = dirBase + i * 128;
    const nameUtf16 = Buffer.from(e.name + '\0', 'utf16le');
    buf.set(nameUtf16.subarray(0, 64), off);
    writeU16LE(buf, off + 64, Math.min(64, nameUtf16.length));
    buf[off + 66] = e.type;
    buf[off + 67] = 1; // black node
    writeU32LE(buf, off + 68, e.left >>> 0);
    writeU32LE(buf, off + 72, e.right >>> 0);
    writeU32LE(buf, off + 76, e.child >>> 0);
    writeU32LE(buf, off + 116, startSectors[i]);
    writeU32LE(buf, off + 120, e.data.length);
  }

  for (const chunk of streamChunks) {
    buf.set(chunk.data, (chunk.startSec + 1) * sectorSize);
  }
  return buf;
}

test('Phase 2 TIFF: multi-page decoder decodes pages, orientation t274=6, and valid PNG headers', () => {
  const tiff = buildTwoPageTiff();
  const ifds = inspectTiffBuffer(tiff);
  assert.equal(ifds.length, 2);

  const decoded = decodeTiffAllPages(tiff);
  assert.equal(decoded.pageCount, 2);
  assert.equal(decoded.pages[0].width, 2);
  assert.equal(decoded.pages[0].height, 1);
  assert.equal(decoded.pages[1].width, 1);
  assert.equal(decoded.pages[1].height, 2);

  for (const page of decoded.pages) {
    assert.ok(page.pngDataUri.startsWith('data:image/png;base64,'));
    const rawPng = Buffer.from(page.pngDataUri.split(',')[1], 'base64');
    assert.deepEqual([...rawPng.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
});

test('Phase 2 MSG: decodes UTF-16LE Unicode (Telugu + CJK), MAPI headers, attachments, and MELA RTF', () => {
  const teluguSubject = 'తెలుగు పుస్తకం — Book Review';
  const teluguBody = 'నమస్కారం! Welcome to Lirune Reader.';
  const props = new Uint8Array(64);
  // Prop 1 at offset 32: PidTagInternetCodepage (0x3FDE0003) = 65001
  writeU32LE(props, 32, 0x3fde0003);
  writeU32LE(props, 40, 65001);
  // Prop 2 at offset 48: PidTagClientSubmitTime (0x00390040) = 2026-01-01T00:00:00Z
  // Windows FILETIME for 2026-01-01T00:00:00Z = 134117088000000000 = 0x01DC7AC5_74380000
  writeU32LE(props, 48, 0x00390040);
  writeU32LE(props, 56, 0x74380000);
  writeU32LE(props, 60, 0x01dc7ac5);

  const msgBytes = buildSyntheticMsg(
    [
      { name: '__substg1.0_0037001F', bytes: Buffer.from(teluguSubject, 'utf16le') },
      { name: '__substg1.0_0C1A001F', bytes: Buffer.from('వాసంత్', 'utf16le') },
      { name: '__substg1.0_0C1F001F', bytes: Buffer.from('reader@example.com', 'utf16le') },
      { name: '__substg1.0_0E04001F', bytes: Buffer.from('recipient@example.com', 'utf16le') },
      { name: '__substg1.0_1000001F', bytes: Buffer.from(teluguBody, 'utf16le') },
      { name: '__attach_version1.0_#00000000', type: 1, bytes: new Uint8Array(0), startChild: 7, right: 8 },
      { name: '__substg1.0_3707001F', bytes: Buffer.from('chapter-notes.pdf', 'utf16le'), left: -1, right: -1 },
    ],
    props
  );

  // Adjust attach node right sibling properly in build:
  const parsed = MsgParser.parse(msgBytes);
  assert.equal(parsed.headers.subject, teluguSubject);
  assert.match(parsed.headers.from, /వాసంత్/);
  assert.equal(parsed.headers.to, 'recipient@example.com');
  assert.ok(parsed.headers.date.includes('2026'), `Expected 2026 date, got ${parsed.headers.date}`);
  assert.equal(parsed.textBody, teluguBody);
  assert.ok(parsed.attachments.some((a) => a.filename === 'chapter-notes.pdf'));

  const rendered = EmailParser.parseMsg(msgBytes);
  assert.equal(rendered.title, teluguSubject);
  assert.ok(rendered.html.includes('తెలుగు పుస్తకం'));
  assert.ok(rendered.html.includes('నమస్కారం!'));
  assert.ok(rendered.html.includes('chapter-notes.pdf'));

  // Test MELA uncompressed RTF envelope helper
  const sampleRtf = '{\\rtf1\\ansi Hello \\b Lirune\\b0 !}';
  const mela = new Uint8Array(16 + sampleRtf.length);
  writeU32LE(mela, 0, sampleRtf.length + 12);
  writeU32LE(mela, 4, sampleRtf.length);
  writeU32LE(mela, 8, 0x414c454d); // MELA
  Buffer.from(sampleRtf, 'ascii').copy(mela, 16);
  assert.equal(decompressCompressedRtf(mela), sampleRtf);
});

test('Phase 2 Android 7Z/CB7: native plugin and ArchiveBrowser wire commons-compress SevenZFile', () => {
  const pluginSrc = fs.readFileSync(path.join(mobileRoot, 'plugins', 'withLiruneStorage.js'), 'utf8');
  const abSrc = fs.readFileSync(path.join(mobileRoot, 'plugins', 'native', 'lirune-storage', 'ArchiveBrowser.kt'), 'utf8');
  assert.match(pluginSrc, /org\.apache\.commons:commons-compress:1\.28\.0/);
  assert.match(pluginSrc, /org\.tukaani:xz:1\.12/);
  assert.match(abSrc, /class SevenZArchiveReader/);
  assert.match(abSrc, /suspend fun extractComicArchiveImages/);
});

test('Phase 2 FormatDetector: detects SVG, CSV, and TSV cleanly rather than falling back to TXT', () => {
  const svgBytes = new TextEncoder().encode('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>');
  const svgDet = FormatDetector.fromMagicBytes(svgBytes, 'diagram.svg');
  assert.equal(svgDet.id, 'svg');

  const csvBytes = new TextEncoder().encode('id,name,score\n1,Alice,95\n');
  const csvDet = FormatDetector.fromMagicBytes(csvBytes, 'grades.csv');
  assert.equal(csvDet.id, 'csv');

  const tsvBytes = new TextEncoder().encode('id\tname\tscore\n1\tBob\t88\n');
  const tsvDet = FormatDetector.fromMagicBytes(tsvBytes, 'grades.tsv');
  assert.equal(tsvDet.id, 'tsv');
});

test('Phase 2 CB7: CbrReaderView does not emit bogus 100% progress or page:1/N on initial extract', () => {
  const cbrSrc = fs.readFileSync(path.join(mobileRoot, 'components', 'reader', 'CbrReaderView.tsx'), 'utf8');
  assert.doesNotMatch(cbrSrc, /onProgressChange\?\.\(\s*100\s*,\s*`page:1\//);
  assert.match(cbrSrc, /if\s*\(\s*nativeUris\.length\s*===\s*0\s*\)/);
});
