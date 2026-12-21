/**
 * Lirune Reader Mobile — Pure JS/TS Multi-Page TIFF Decoder
 * Decodes single and multi-page TIFF (Uncompressed, LZW, PackBits, Deflate, JPEG, EXIF orientation)
 * using vendored MIT UTIF.js + pako and encodes RGBA pages into PNG URIs/data URLs.
 */

import pako from 'pako';
import UTIF from './utif.js';
import type { TiffIfd } from './utif.js';

export interface TiffDecodedPage {
  index: number;
  width: number;
  height: number;
  pngDataUri: string;
}

export interface TiffDocumentResult {
  pageCount: number;
  pages: TiffDecodedPage[];
}

const MAX_TIFF_PAGES = 100;
const MAX_TIFF_PIXELS = 40_000_000;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length >>> 0, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode.apply(null, slice as unknown as number[]);
  }
  return btoa(binary);
}

/**
 * Apply TIFF EXIF Orientation tag (274) to RGBA pixel buffer.
 */
function orientRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
  orientation: number
): { width: number; height: number; rgba: Uint8Array } {
  if (orientation <= 1 || orientation > 8) return { width, height, rgba };
  const swapAxes = orientation >= 5;
  const outW = swapAxes ? height : width;
  const outH = swapAxes ? width : height;
  const out = new Uint8Array(outW * outH * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let nx = x;
      let ny = y;
      switch (orientation) {
        case 2: nx = width - 1 - x; break;
        case 3: nx = width - 1 - x; ny = height - 1 - y; break;
        case 4: ny = height - 1 - y; break;
        case 5: nx = y; ny = x; break;
        case 6: nx = height - 1 - y; ny = x; break;
        case 7: nx = height - 1 - y; ny = width - 1 - x; break;
        case 8: nx = y; ny = width - 1 - x; break;
      }
      const src = (y * width + x) * 4;
      const dst = (ny * outW + nx) * 4;
      out[dst] = rgba[src];
      out[dst + 1] = rgba[src + 1];
      out[dst + 2] = rgba[src + 2];
      out[dst + 3] = rgba[src + 3];
    }
  }
  return { width: outW, height: outH, rgba: out };
}

/** Encode RGBA pixel data into a valid PNG data URI (`data:image/png;base64,...`). */
export function rgbaToPngBytes(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const rowStride = width * 4 + 1;
  const raw = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0; // Filter type 0 (None)
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }
  const compressed = pako.deflate(raw, { level: 1 });
  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = pngChunk('IHDR', ihdrData);
  const idat = pngChunk('IDAT', compressed);
  const iend = pngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let offset = 0;
  for (const part of [sig, ihdr, idat, iend]) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function decodeTiffPageFromIfds(
  bytes: Uint8Array,
  ifds: TiffIfd[],
  index: number
): TiffDecodedPage {
  const ifd = ifds[index];
  if (!ifd) throw new Error(`TIFF page ${index + 1} does not exist.`);
  UTIF.decodeImage(bytes, ifd, ifds);
  const rawW = Number(ifd.width) || 0;
  const rawH = Number(ifd.height) || 0;
  if (rawW <= 0 || rawH <= 0) {
    throw new Error('TIFF directory has invalid zero dimensions.');
  }
  if (rawW * rawH > MAX_TIFF_PIXELS) {
    throw new Error(`TIFF page dimensions (${rawW}x${rawH}) exceed safe mobile decoding limit.`);
  }
  const rgba = UTIF.toRGBA8(ifd);
  const orientation = Array.isArray(ifd.t274) && ifd.t274.length > 0 ? Number(ifd.t274[0]) || 1 : 1;
  const oriented = orientRgba(rgba, rawW, rawH, orientation);
  const pngBytes = rgbaToPngBytes(oriented.rgba, oriented.width, oriented.height);
  return {
    index,
    width: oriented.width,
    height: oriented.height,
    pngDataUri: `data:image/png;base64,${uint8ToBase64(pngBytes)}`,
  };
}

export function inspectTiffBuffer(bytes: Uint8Array): TiffIfd[] {
  if (!bytes || bytes.length < 8) {
    throw new Error('Corrupted or truncated TIFF file.');
  }
  const ifds = UTIF.decode(bytes);
  if (!Array.isArray(ifds) || ifds.length === 0) {
    throw new Error('No readable image directories found in TIFF file.');
  }
  return ifds.slice(0, MAX_TIFF_PAGES);
}

export function decodeTiffAllPages(bytes: Uint8Array): TiffDocumentResult {
  const ifds = inspectTiffBuffer(bytes);
  const pages = ifds.map((_, idx) => decodeTiffPageFromIfds(bytes, ifds, idx));
  return { pageCount: ifds.length, pages };
}
