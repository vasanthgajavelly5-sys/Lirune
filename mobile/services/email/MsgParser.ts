/**
 * Lirune Reader Mobile — Pure TypeScript OLE2/CFBF + MAPI Outlook MSG Parser
 * Parses CFBF FAT/MiniFAT directory trees and MAPI properties (`001F` UTF-16LE,
 * `001E` codepage-aware strings, `1013` HTML, `1009` LZFu compressed RTF,
 * `1000` plain body, recipients, FILETIME dates, and attachments).
 */

import { RtfParser } from '../rtf/RtfParser.ts';
import type { EmailMessage } from './EmailParser.ts';

const FREESECT = 0xffffffff;
const ENDOFCHAIN = 0xfffffffe;
const MAX_STREAM_BYTES = 32 * 1024 * 1024;
const MAX_DIRECTORY_ENTRIES = 20000;

const CODEPAGE_MAP: Record<number, string> = {
  65001: 'utf-8',
  28591: 'iso-8859-1',
  1252: 'windows-1252',
  1251: 'windows-1251',
  1250: 'windows-1250',
  1253: 'windows-1253',
  1254: 'windows-1254',
  1255: 'windows-1255',
  1256: 'windows-1256',
  932: 'shift_jis',
  936: 'gbk',
  949: 'euc-kr',
  950: 'big5',
};

const LZFU_PRESET_DICT =
  '{\\rtf1\\ansi\\mac\\deff0\\deftab720{\\fonttbl;}{\\f0\\fnil \\froman \\fswiss \\fmodern \\fscript \\fdecor MS Sans SerifSymbolArialTimes New RomanCourier{\\colortbl\\red0\\green0\\blue0\r\n\\par \\pard\\plain\\f0\\fs20\\b\\i\\u\\tab\\tx';

interface CfbDirEntry {
  name: string;
  type: number;
  leftId: number;
  rightId: number;
  childId: number;
  startSector: number;
  size: number;
}

interface MapiPropertyMap {
  strings: Record<string, string>;
  binaries: Record<string, Uint8Array>;
  u32: Record<string, number>;
  filetimes: Record<string, number>;
}

function readU16(bytes: Uint8Array, off: number): number {
  return bytes[off] | (bytes[off + 1] << 8);
}

function readU32(bytes: Uint8Array, off: number): number {
  return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
}

function readI32(bytes: Uint8Array, off: number): number {
  return bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24);
}

export function hasOleSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 512 &&
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 && bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1
  );
}

function decodeTextBytes(bytes: Uint8Array, encoding: string): string {
  try {
    return new TextDecoder(encoding, { fatal: false }).decode(bytes).replace(/\u0000+$/g, '');
  } catch {
    try {
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\u0000+$/g, '');
    } catch {
      let out = '';
      for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] !== 0) out += String.fromCharCode(bytes[i]);
      }
      return out;
    }
  }
}

/** Decompress MS-OXRTFCP compressed RTF buffer (`MELA` uncompressed or `LZFu` LZ77). */
export function decompressCompressedRtf(bytes: Uint8Array): string | null {
  if (bytes.length < 16) return null;
  const rawSize = readU32(bytes, 4);
  const magic = readU32(bytes, 8);
  const MELA = 0x414c454d;
  const LZFU = 0x75465a4c;
  if (magic === MELA) {
    const end = Math.min(bytes.length, 16 + rawSize);
    return decodeTextBytes(bytes.subarray(16, end), 'windows-1252');
  }
  if (magic !== LZFU || rawSize === 0 || rawSize > MAX_STREAM_BYTES) return null;

  const dictSize = 4096;
  const ring = new Uint8Array(dictSize);
  for (let i = 0; i < LZFU_PRESET_DICT.length; i++) {
    ring[i] = LZFU_PRESET_DICT.charCodeAt(i) & 0xff;
  }
  let writeCursor = LZFU_PRESET_DICT.length;
  const out = new Uint8Array(rawSize);
  let outPos = 0;
  let pos = 16;

  while (pos < bytes.length && outPos < rawSize) {
    const flags = bytes[pos++];
    for (let bit = 0; bit < 8 && pos < bytes.length && outPos < rawSize; bit++) {
      if ((flags & (1 << bit)) === 0) {
        const b = bytes[pos++];
        out[outPos++] = b;
        ring[writeCursor] = b;
        writeCursor = (writeCursor + 1) & 0xfff;
      } else {
        if (pos + 1 >= bytes.length) break;
        const hi = bytes[pos++];
        const lo = bytes[pos++];
        const refOffset = (hi << 4) | (lo >>> 4);
        const refLen = (lo & 0x0f) + 2;
        if (refOffset === writeCursor && outPos > 0) {
          pos = bytes.length;
          break;
        }
        for (let k = 0; k < refLen && outPos < rawSize; k++) {
          const b = ring[(refOffset + k) & 0xfff];
          out[outPos++] = b;
          ring[writeCursor] = b;
          writeCursor = (writeCursor + 1) & 0xfff;
        }
      }
    }
  }
  return decodeTextBytes(out.subarray(0, outPos), 'windows-1252');
}

function filetimeToIso(lo: number, hi: number): string {
  // Windows FILETIME (100ns intervals since 1601-01-01) -> Unix ms
  const ticks = hi * 4294967296 + lo;
  if (!Number.isFinite(ticks) || ticks <= 116444736000000000) return '';
  const unixMs = Math.floor((ticks - 116444736000000000) / 10000);
  if (!Number.isFinite(unixMs) || unixMs <= 0) return '';
  try {
    return new Date(unixMs).toUTCString();
  } catch {
    return '';
  }
}

function readSectorChain(
  bytes: Uint8Array,
  fat: number[],
  sectorSize: number,
  startSector: number,
  expectedSize: number
): Uint8Array {
  const cap = Math.min(expectedSize, MAX_STREAM_BYTES);
  const out = new Uint8Array(cap);
  let outPos = 0;
  let sec = startSector;
  const visited = new Set<number>();

  while (sec < fat.length && sec !== ENDOFCHAIN && sec !== FREESECT && outPos < cap) {
    if (visited.has(sec)) break;
    visited.add(sec);
    const fileOff = (sec + 1) * sectorSize;
    if (fileOff < 512 || fileOff >= bytes.length) break;
    const toCopy = Math.min(sectorSize, cap - outPos, bytes.length - fileOff);
    out.set(bytes.subarray(fileOff, fileOff + toCopy), outPos);
    outPos += toCopy;
    sec = fat[sec];
  }
  return outPos === out.length ? out : out.subarray(0, outPos);
}

function parseCfbContainer(bytes: Uint8Array) {
  const sectorShift = readU16(bytes, 30);
  const miniSectorShift = readU16(bytes, 32);
  const sectorSize = sectorShift === 12 ? 4096 : 512;
  const miniSectorSize = miniSectorShift > 0 && miniSectorShift <= 10 ? 1 << miniSectorShift : 64;
  const firstDirSector = readU32(bytes, 48);
  const miniCutoffSize = readU32(bytes, 56) || 4096;
  const firstMiniFatSector = readU32(bytes, 60);
  const firstDifatSector = readU32(bytes, 68);

  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = readU32(bytes, 76 + i * 4);
    if (s !== FREESECT && s !== ENDOFCHAIN) fatSectorIds.push(s);
  }
  let difatSec = firstDifatSector;
  const difatVisited = new Set<number>();
  const intsPerSec = sectorSize / 4;
  while (difatSec !== FREESECT && difatSec !== ENDOFCHAIN && !difatVisited.has(difatSec)) {
    difatVisited.add(difatSec);
    const off = (difatSec + 1) * sectorSize;
    if (off + sectorSize > bytes.length) break;
    for (let i = 0; i < intsPerSec - 1; i++) {
      const s = readU32(bytes, off + i * 4);
      if (s !== FREESECT && s !== ENDOFCHAIN) fatSectorIds.push(s);
    }
    difatSec = readU32(bytes, off + (intsPerSec - 1) * 4);
  }

  const fat: number[] = [];
  for (const s of fatSectorIds) {
    const off = (s + 1) * sectorSize;
    if (off < 512 || off + sectorSize > bytes.length) continue;
    for (let i = 0; i < sectorSize; i += 4) {
      fat.push(readU32(bytes, off + i));
    }
  }

  const dirBytes = readSectorChain(bytes, fat, sectorSize, firstDirSector, MAX_DIRECTORY_ENTRIES * 128);
  const dirEntries: CfbDirEntry[] = [];
  for (let off = 0; off + 128 <= dirBytes.length && dirEntries.length < MAX_DIRECTORY_ENTRIES; off += 128) {
    const nameLen = Math.min(64, readU16(dirBytes, off + 64));
    const nameBytes = nameLen >= 2 ? dirBytes.subarray(off, off + nameLen - 2) : new Uint8Array(0);
    const name = decodeTextBytes(nameBytes, 'utf-16le');
    const type = dirBytes[off + 66];
    const leftId = readI32(dirBytes, off + 68);
    const rightId = readI32(dirBytes, off + 72);
    const childId = readI32(dirBytes, off + 76);
    const startSector = readU32(dirBytes, off + 116);
    const sizeLo = readU32(dirBytes, off + 120);
    dirEntries.push({ name, type, leftId, rightId, childId, startSector, size: sizeLo });
  }

  const miniFat: number[] = [];
  if (firstMiniFatSector !== FREESECT && firstMiniFatSector !== ENDOFCHAIN && dirEntries.length > 0) {
    const miniFatBytes = readSectorChain(bytes, fat, sectorSize, firstMiniFatSector, 4 * 1024 * 1024);
    for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) {
      miniFat.push(readU32(miniFatBytes, i));
    }
  }
  const rootEntry = dirEntries[0];
  const miniStream =
    rootEntry && rootEntry.size > 0 && rootEntry.startSector !== ENDOFCHAIN && rootEntry.startSector !== FREESECT
      ? readSectorChain(bytes, fat, sectorSize, rootEntry.startSector, rootEntry.size)
      : new Uint8Array(0);

  function readEntryStream(entry: CfbDirEntry): Uint8Array {
    if (entry.type !== 2 || entry.size <= 0) return new Uint8Array(0);
    const cap = Math.min(entry.size, MAX_STREAM_BYTES);
    if (entry.size < miniCutoffSize && miniStream.length > 0) {
      const out = new Uint8Array(cap);
      let outPos = 0;
      let sec = entry.startSector;
      const visited = new Set<number>();
      while (sec < miniFat.length && sec !== ENDOFCHAIN && sec !== FREESECT && outPos < cap) {
        if (visited.has(sec)) break;
        visited.add(sec);
        const mOff = sec * miniSectorSize;
        if (mOff >= miniStream.length) break;
        const toCopy = Math.min(miniSectorSize, cap - outPos, miniStream.length - mOff);
        out.set(miniStream.subarray(mOff, mOff + toCopy), outPos);
        outPos += toCopy;
        sec = miniFat[sec];
      }
      return outPos === out.length ? out : out.subarray(0, outPos);
    }
    return readSectorChain(bytes, fat, sectorSize, entry.startSector, cap);
  }

  function collectChildren(childId: number): CfbDirEntry[] {
    const list: CfbDirEntry[] = [];
    const stack = [childId];
    const visited = new Set<number>();
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id < 0 || id >= dirEntries.length || visited.has(id)) continue;
      visited.add(id);
      const entry = dirEntries[id];
      list.push(entry);
      if (entry.leftId >= 0) stack.push(entry.leftId);
      if (entry.rightId >= 0) stack.push(entry.rightId);
    }
    return list;
  }

  return { dirEntries, readEntryStream, collectChildren };
}

function readMapiPropertyBag(
  children: CfbDirEntry[],
  readEntryStream: (entry: CfbDirEntry) => Uint8Array,
  headerOffset: number,
  forcedEncoding?: string
): MapiPropertyMap {
  const bag: MapiPropertyMap = { strings: {}, binaries: {}, u32: {}, filetimes: {} };

  const propsStream = children.find((c) => c.type === 2 && c.name === '__properties_version1.0');
  if (propsStream) {
    const pBytes = readEntryStream(propsStream);
    for (let off = headerOffset; off + 16 <= pBytes.length; off += 16) {
      const tag = readU32(pBytes, off);
      const propId = ((tag >>> 16) & 0xffff).toString(16).padStart(4, '0').toLowerCase();
      const propType = tag & 0xffff;
      if (propType === 0x0003) {
        bag.u32[propId] = readU32(pBytes, off + 8);
      } else if (propType === 0x0040) {
        const lo = readU32(pBytes, off + 8);
        const hi = readU32(pBytes, off + 12);
        bag.filetimes[propId] = hi * 4294967296 + lo;
      }
    }
  }

  const codepage = bag.u32['3fde'] || bag.u32['3ffd'];
  const ansiCharset = forcedEncoding || (codepage && CODEPAGE_MAP[codepage]) || 'windows-1252';

  for (const child of children) {
    if (child.type !== 2) continue;
    const match = /^__substg1\.0_([0-9a-fA-F]{4})([0-9a-fA-F]{4})$/.exec(child.name);
    if (!match) continue;
    const propId = match[1].toLowerCase();
    const propType = match[2].toLowerCase();
    const data = readEntryStream(child);

    if (propType === '001f') {
      bag.strings[propId] = decodeTextBytes(data, 'utf-16le');
    } else if (propType === '001e') {
      if (!bag.strings[propId]) {
        bag.strings[propId] = decodeTextBytes(data, ansiCharset);
      }
    } else if (propType === '0102') {
      bag.binaries[propId] = data;
    }
  }

  return bag;
}

export class MsgParser {
  static parse(bytes: Uint8Array): EmailMessage {
    if (!hasOleSignature(bytes)) {
      throw new Error('Invalid MSG file: missing OLE2 compound file header.');
    }

    const { dirEntries, readEntryStream, collectChildren } = parseCfbContainer(bytes);
    if (dirEntries.length === 0) {
      throw new Error('Corrupt MSG file: empty CFBF directory.');
    }

    const rootChildren = collectChildren(dirEntries[0].childId);
    const rootBag = readMapiPropertyBag(rootChildren, readEntryStream, 32);
    const cp = rootBag.u32['3fde'] || rootBag.u32['3ffd'];
    const htmlCharset = (cp && CODEPAGE_MAP[cp]) || 'utf-8';

    // Parse recipient substorages when DisplayTo/DisplayCc are absent
    const toList: string[] = [];
    const ccList: string[] = [];
    const attachments: { filename: string; contentType: string; size?: number }[] = [];

    for (const child of rootChildren) {
      if (child.type !== 1) continue;
      if (child.name.startsWith('__recip_version1.0_')) {
        const recipBag = readMapiPropertyBag(
          collectChildren(child.childId),
          readEntryStream,
          8,
          htmlCharset
        );
        const name = recipBag.strings['3001'] || '';
        const addr = recipBag.strings['39fe'] || recipBag.strings['3003'] || '';
        const display = name && addr && name !== addr ? `${name} <${addr}>` : name || addr;
        const recipType = recipBag.u32['0c15'] ?? 1;
        if (display) {
          if (recipType === 2) ccList.push(display);
          else toList.push(display);
        }
      } else if (child.name.startsWith('__attach_version1.0_')) {
        const attBag = readMapiPropertyBag(
          collectChildren(child.childId),
          readEntryStream,
          8,
          htmlCharset
        );
        const filename =
          attBag.strings['3707'] ||
          attBag.strings['3704'] ||
          attBag.strings['3001'] ||
          'attachment';
        const contentType = attBag.strings['370e'] || 'application/octet-stream';
        const size = attBag.binaries['3701']?.length;
        attachments.push({ filename, contentType, size });
      }
    }

    const transportHeaders = rootBag.strings['007d'] || '';
    const transportDate = transportHeaders.match(/^Date:\s*([^\r\n]+)/im)?.[1]?.trim() || '';
    const transportSubject = transportHeaders.match(/^Subject:\s*([^\r\n]+)/im)?.[1]?.trim() || '';
    const transportFrom = transportHeaders.match(/^From:\s*([^\r\n]+)/im)?.[1]?.trim() || '';
    const transportTo = transportHeaders.match(/^To:\s*([^\r\n]+)/im)?.[1]?.trim() || '';

    const subject =
      rootBag.strings['0037'] ||
      rootBag.strings['0e1d'] ||
      transportSubject ||
      'Outlook Message';

    const senderName = rootBag.strings['0c1a'] || '';
    const senderAddr = rootBag.strings['0c1f'] || rootBag.strings['5d01'] || '';
    const from =
      senderName && senderAddr && senderName.toLowerCase() !== senderAddr.toLowerCase()
        ? `${senderName} <${senderAddr}>`
        : senderName || senderAddr || transportFrom || 'Outlook User';

    const to = rootBag.strings['0e04'] || toList.join(', ') || transportTo || '';
    const cc = rootBag.strings['0e03'] || ccList.join(', ') || undefined;

    let dateStr = transportDate;
    const rawSubmitTime = rootBag.filetimes['0039'] || rootBag.filetimes['0e06'];
    if (!dateStr && rawSubmitTime) {
      const propsStream = rootChildren.find((c) => c.type === 2 && c.name === '__properties_version1.0');
      if (propsStream) {
        const pBytes = readEntryStream(propsStream);
        for (let off = 32; off + 16 <= pBytes.length; off += 16) {
          const tag = readU32(pBytes, off);
          const pid = ((tag >>> 16) & 0xffff).toString(16).padStart(4, '0').toLowerCase();
          if ((tag & 0xffff) === 0x0040 && (pid === '0039' || pid === '0e06')) {
            const ft = filetimeToIso(readU32(pBytes, off + 8), readU32(pBytes, off + 12));
            if (ft) {
              dateStr = ft;
              break;
            }
          }
        }
      }
    }

    let htmlBody = rootBag.strings['1013'];
    if (!htmlBody && rootBag.binaries['1013']) {
      htmlBody = decodeTextBytes(rootBag.binaries['1013'], htmlCharset);
    }

    const textBody = rootBag.strings['1000'];

    if (!htmlBody && rootBag.binaries['1009']) {
      const rtf = decompressCompressedRtf(rootBag.binaries['1009']);
      if (rtf) {
        if (/\\fromhtml\d*/i.test(rtf)) {
          htmlBody = extractHtmlFromEncapsulatedRtf(rtf);
        }
        if (!htmlBody) {
          try {
            htmlBody = RtfParser.parse(rtf).html;
          } catch {
            // ignore malformed RTF and fall back to textBody
          }
        }
      }
    }

    return {
      headers: { from, to, subject, date: dateStr, cc },
      textBody,
      htmlBody,
      attachments,
    };
  }
}

function extractHtmlFromEncapsulatedRtf(rtf: string): string {
  const out: string[] = [];
  let inHtmlTag = false;
  let tagDepth = 0;
  let depth = 0;
  let inIgnored = false;
  let ignoredDepth = 0;

  for (let i = 0; i < rtf.length; i++) {
    const ch = rtf[i];
    if (ch === '{') {
      depth++;
      if (!inIgnored && rtf.startsWith('{\\*\\htmltag', i)) {
        inHtmlTag = true;
        tagDepth = depth;
        const spaceIdx = rtf.slice(i, i + 24).search(/[\s\\{]/);
        i += 10;
        if (spaceIdx > 10 && rtf[i] === ' ') i++;
      } else if (!inHtmlTag && rtf.startsWith('{\\*\\', i)) {
        inIgnored = true;
        ignoredDepth = depth;
      }
      continue;
    }
    if (ch === '}') {
      if (inHtmlTag && depth === tagDepth) inHtmlTag = false;
      if (inIgnored && depth === ignoredDepth) inIgnored = false;
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (inIgnored && !inHtmlTag) continue;
    if (ch === '\\') {
      const next = rtf[i + 1];
      if (!next) break;
      if (next === "'" && /^[0-9a-fA-F]{2}$/.test(rtf.slice(i + 2, i + 4))) {
        out.push(String.fromCharCode(parseInt(rtf.slice(i + 2, i + 4), 16)));
        i += 3;
        continue;
      }
      if (next === 'u' && /^-?\d+/.test(rtf.slice(i + 2))) {
        const m = /^(-?\d+)/.exec(rtf.slice(i + 2))!;
        const cp = parseInt(m[1], 10);
        out.push(String.fromCharCode(cp < 0 ? cp + 65536 : cp));
        i += 1 + m[1].length;
        if (rtf[i + 1] === ' ') i++;
        if (rtf[i + 1] === '?') i++;
        continue;
      }
      const ctrl = /^([a-zA-Z]+)(-?\d*)\s?/.exec(rtf.slice(i + 1));
      if (ctrl) {
        if (ctrl[1] === 'par' || ctrl[1] === 'line') out.push('\n');
        else if (ctrl[1] === 'tab') out.push('\t');
        i += ctrl[0].length;
        continue;
      }
      if (next === '{' || next === '}' || next === '\\') {
        out.push(next);
        i++;
        continue;
      }
    }
    if (inHtmlTag) {
      out.push(ch);
    }
  }
  return out.join('').trim();
}
