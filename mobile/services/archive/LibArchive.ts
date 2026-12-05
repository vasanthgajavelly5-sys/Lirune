/** Shared libarchive-wasm extraction with pure-TS RAR fallback when WASM is unavailable (e.g. Android Hermes). */
import { RarExtractor } from './RarExtractor.ts';

function getLibArchive(): { ArchiveReader: any; libarchiveWasm: any } | null {
  try {
    const req = typeof eval === 'function' ? eval('require') : null;
    return req ? req('libarchive-wasm') : null;
  } catch {
    return null;
  }
}

const MAX_ENTRIES = 500;
const MAX_ENTRY_BYTES = 100 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024;

function isRarSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 6 &&
    bytes[0] === 0x52 && bytes[1] === 0x61 && bytes[2] === 0x72 &&
    bytes[3] === 0x21 && bytes[4] === 0x1a && bytes[5] === 0x07;
}

export function readRarFallbackEntries(
  bytes: Uint8Array,
  options: { matches?: (name: string) => boolean; maxArchiveBytes?: number } = {}
): { name: string; size: number; data: Uint8Array }[] {
  if (!isRarSignature(bytes)) return [];
  const maxArchiveBytes = options.maxArchiveBytes ?? MAX_ARCHIVE_BYTES;
  const rarEntries = RarExtractor.inspect(bytes).slice(0, MAX_ENTRIES);
  const out: { name: string; size: number; data: Uint8Array }[] = [];
  let totalBytes = 0;
  for (const entry of rarEntries) {
    if (entry.size > MAX_ENTRY_BYTES || (options.matches && !options.matches(entry.name))) continue;
    totalBytes += entry.size;
    if (totalBytes > maxArchiveBytes) {
      throw new Error('Archive contents exceed the supported extraction size.');
    }
    // Compressed RAR streams need native/WASM decompression; omit raw bytes so callers don't treat compressed payloads as decoded files.
    out.push({ name: entry.name, size: entry.size, data: entry.isStored ? entry.data : new Uint8Array(0) });
  }
  return out;
}

export async function readArchiveEntries(
  bytes: Uint8Array,
  options: { matches?: (name: string) => boolean; maxArchiveBytes?: number } = {}
): Promise<{ name: string; size: number; data: Uint8Array }[]> {
  const maxArchiveBytes = options.maxArchiveBytes ?? MAX_ARCHIVE_BYTES;
  const lib = getLibArchive();
  if (!lib) {
    return readRarFallbackEntries(bytes, options);
  }
  const wasm = await lib.libarchiveWasm();
  const reader = new lib.ArchiveReader(wasm, new Int8Array(bytes));
  const entries: { name: string; size: number; data: Uint8Array }[] = [];
  let totalBytes = 0;
  let visited = 0;
  try {
    for (const entry of reader.entries()) {
      if (++visited > MAX_ENTRIES) break;
      const size = entry.getSize();
      const name = entry.getPathname().replace(/\\/g, '/');
      if (size > MAX_ENTRY_BYTES || entry.isEncrypted() || (options.matches && !options.matches(name))) {
        entry.skipData();
        continue;
      }
      totalBytes += size;
      if (totalBytes > maxArchiveBytes) {
        entry.skipData();
        throw new Error('Archive contents exceed the supported extraction size.');
      }
      const data = entry.readData();
      if (data) entries.push({ name, size, data: new Uint8Array(data) });
    }
    return entries;
  } finally {
    reader.free();
  }
}
