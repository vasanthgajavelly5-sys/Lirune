'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const MAX_ARCHIVE_LIST_ENTRIES = 25000;
const MAX_CENTRAL_DIR_BYTES = 32 * 1024 * 1024;
const MAX_ENTRY_EXTRACT_BYTES = 256 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 100;
const MAX_NESTED_ARCHIVE_DEPTH = 2;

const BLOCKED_PACKAGE_EXTS = new Set(['apk', 'aab', 'jar', 'exe', 'msi', 'bat', 'cmd', 'ps1', 'vbs', 'dll', 'so']);
const ARCHIVE_CONTAINER_EXTS = new Set(['zip', '7z', 'rar']);
// EPUB/HTML fragments inside generic ZIP archives should not register as standalone library books.
const ARCHIVE_IGNORED_ENTRY_EXTS = new Set(['xhtml']);
const BOOK_CONTAINER_EXTS = new Set(['epub', 'kepub', 'cbz', 'cbr', 'cbt', 'cb7', 'docx', 'docm', 'dotx', 'dotm', 'odt', 'ods', 'odp', 'xlsx', 'xlsm', 'xlsb', 'xltx', 'xltm', 'pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'fbz', 'xps', 'oxps', 'pages', 'numbers', 'key']);

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

/** Return true if an archive entry path contains '..' segments, absolute prefixes, drive letters, or NUL bytes. */
function hasTraversalSegment(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath) return true;
  if (rawPath.includes('\0') || /^[a-zA-Z]:/.test(rawPath)) return true;
  const slashNorm = rawPath.replace(/\\/g, '/').trim();
  if (!slashNorm || slashNorm.startsWith('/')) return true;
  const parts = slashNorm.split('/');
  return parts.some(seg => seg === '..');
}

/** Normalize an internal archive path and return null when path traversal or absolute paths are present. */
function normalizeArchiveEntryPath(rawPath) {
  if (hasTraversalSegment(rawPath)) return null;
  const slashNorm = rawPath.replace(/\\/g, '/').trim();
  let end = slashNorm.length;
  while (end > 0 && slashNorm.charCodeAt(end - 1) === 47) end--;
  const parts = slashNorm.slice(0, end).split('/');
  if (parts.some(seg => seg === '..' || seg === '.')) {
    return null;
  }
  const clean = parts.filter(Boolean).join('/');
  return clean || null;
}

/** Ignore macOS resource forks, hidden dotfiles, and OS thumbnail caches. */
function isNoiseArchivePath(normPath) {
  if (!normPath) return true;
  const lower = normPath.toLowerCase();
  if (lower.startsWith('__macosx/') || lower === '__macosx') return true;
  const segs = normPath.split('/');
  if (segs.some(seg => seg.startsWith('.'))) return true;
  const base = segs[segs.length - 1].toLowerCase();
  return base === 'thumbs.db' || base === 'desktop.ini';
}

/** Reject executable packages (.apk, .aab, .jar) by extension or internal manifest markers. */
function assertNotDisguisedPackage(entryPaths, archiveExt = '') {
  const ext = String(archiveExt || '').replace(/^\./, '').toLowerCase();
  if (BLOCKED_PACKAGE_EXTS.has(ext)) {
    throw new Error(`Executable or package files (.${ext}) are not supported.`);
  }
  const lowerSet = new Set(entryPaths.map(p => String(p).toLowerCase()));
  if (lowerSet.has('androidmanifest.xml') && (lowerSet.has('classes.dex') || lowerSet.has('resources.arsc'))) {
    throw new Error('Android package archives (APK/AAB) cannot be imported into the library.');
  }
  if (lowerSet.has('bundleconfig.pb') || lowerSet.has('base/manifest/androidmanifest.xml')) {
    throw new Error('Android bundle archives (AAB) cannot be imported into the library.');
  }
  if (lowerSet.has('meta-inf/manifest.mf') && entryPaths.some(p => /\.class$/i.test(p))) {
    throw new Error('Java archive packages (JAR) cannot be imported into the library.');
  }
}

/** Decode DOS/UTF-8 zip filename buffer without throwing on extended bytes. */
function decodeEntryName(buf, utf8Flag) {
  return utf8Flag ? buf.toString('utf8') : buf.toString('latin1');
}

/** Compute virtual stable ID for an entry inside a stored archive container. */
function buildVirtualBookId(archiveId, normalizedEntryPath) {
  const hash = crypto.createHash('sha256').update(`${archiveId}:${normalizedEntryPath}`).digest('hex').slice(0, 24);
  return `archbook_${hash}`;
}

/** Parse ZIP Central Directory using bounded fd range reads (never loads payload bytes). */
function parseZipCentralDirectory(archivePath, supportedExtensions) {
  const supportedSet = new Set(
    (supportedExtensions || [])
      .map(e => String(e).toLowerCase())
      .filter(e => !ARCHIVE_CONTAINER_EXTS.has(e) && !ARCHIVE_IGNORED_ENTRY_EXTS.has(e))
  );
  const fd = fs.openSync(archivePath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size < 22) {
      throw new Error('Archive file is empty or corrupted.');
    }

    const tailSize = Math.min(stat.size, 65536 + 22);
    const tailBuf = Buffer.allocUnsafe(tailSize);
    fs.readSync(fd, tailBuf, 0, tailSize, stat.size - tailSize);

    let eocdOffset = -1;
    for (let i = tailSize - 22; i >= 0; i--) {
      if (tailBuf.readUInt32LE(i) === EOCD_SIG) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) {
      throw new Error('Corrupted archive: central directory record not found.');
    }

    const totalEntriesHint = tailBuf.readUInt16LE(eocdOffset + 10);
    const cdSize = tailBuf.readUInt32LE(eocdOffset + 12);
    const cdOffset = tailBuf.readUInt32LE(eocdOffset + 16);
    if (totalEntriesHint === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      throw new Error('ZIP64 archives larger than 4 GB offsets are not supported yet.');
    }
    if (cdOffset + cdSize > stat.size || cdSize > MAX_CENTRAL_DIR_BYTES) {
      throw new Error('Archive central directory bounds are invalid or exceed safety limits.');
    }

    const cdBuf = Buffer.allocUnsafe(cdSize);
    fs.readSync(fd, cdBuf, 0, cdSize, cdOffset);

    let pos = 0;
    let totalParsed = 0;
    let encryptedCount = 0;
    let unsupportedMethodCount = 0;
    let rejectedTraversalCount = 0;
    const rawNamesForPkgCheck = [];
    const files = [];

    while (pos + 46 <= cdBuf.length) {
      if (cdBuf.readUInt32LE(pos) !== CD_SIG) break;
      totalParsed++;
      if (totalParsed > MAX_ARCHIVE_LIST_ENTRIES) {
        throw new Error(`Archive exceeds maximum entry limit (${MAX_ARCHIVE_LIST_ENTRIES}).`);
      }

      const flags = cdBuf.readUInt16LE(pos + 8);
      const method = cdBuf.readUInt16LE(pos + 10);
      const crc32 = cdBuf.readUInt32LE(pos + 16);
      const compressedSize = cdBuf.readUInt32LE(pos + 20);
      const uncompressedSize = cdBuf.readUInt32LE(pos + 24);
      const nameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);
      const extAttrs = cdBuf.readUInt32LE(pos + 38);
      const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);

      const nameStart = pos + 46;
      const nextPos = nameStart + nameLen + extraLen + commentLen;
      if (nextPos > cdBuf.length) {
        throw new Error('Corrupted archive: truncated central directory entry.');
      }

      const rawName = decodeEntryName(cdBuf.subarray(nameStart, nameStart + nameLen), (flags & 0x0800) !== 0);
      pos = nextPos;

      const isDir = rawName.endsWith('/') || rawName.endsWith('\\') || ((extAttrs & 0x10) !== 0 && uncompressedSize === 0);
      const normPath = normalizeArchiveEntryPath(rawName);
      if (!normPath) {
        rejectedTraversalCount++;
        continue;
      }
      rawNamesForPkgCheck.push(normPath);
      if (isDir || isNoiseArchivePath(normPath)) continue;

      const encrypted = (flags & 0x0001) !== 0;
      const unsupportedCompression = method !== 0 && method !== 8;
      if (encrypted) encryptedCount++;
      if (unsupportedCompression) unsupportedMethodCount++;

      const baseName = normPath.includes('/') ? normPath.slice(normPath.lastIndexOf('/') + 1) : normPath;
      const dotIdx = baseName.lastIndexOf('.');
      const ext = dotIdx >= 0 ? baseName.slice(dotIdx + 1).toLowerCase() : '';
      const isNestedArchive = ARCHIVE_CONTAINER_EXTS.has(ext);
      const supportedBook = supportedSet.has(ext);
      if (!supportedBook && !isNestedArchive) continue;

      files.push({
        path: normPath,
        name: baseName,
        dir: normPath.includes('/') ? normPath.slice(0, normPath.lastIndexOf('/')) : '',
        size: uncompressedSize,
        compressedSize,
        method,
        crc32,
        localHeaderOffset,
        encrypted,
        unsupportedCompression,
        isNestedArchive,
        ext
      });
    }

    assertNotDisguisedPackage(rawNamesForPkgCheck, path.extname(archivePath));

    return {
      format: 'zip',
      entries: files,
      totalEntriesParsed: totalParsed,
      supportedCount: files.filter(f => !f.isNestedArchive).length,
      encryptedCount,
      unsupportedMethodCount,
      rejectedTraversalCount
    };
  } finally {
    fs.closeSync(fd);
  }
}

/** Return immediate folders and files inside `folderPath` with 0-based slice pagination. */
function listArchiveFolderPage(entries, folderPath = '', offset = 0, limit = 100) {
  const normFolder = folderPath ? (normalizeArchiveEntryPath(folderPath) || '') : '';
  const prefix = normFolder ? `${normFolder}/` : '';
  const dirMap = new Map();
  const files = [];

  for (const item of entries || []) {
    if (!item.path || (prefix && !item.path.startsWith(prefix))) continue;
    const rel = prefix ? item.path.slice(prefix.length) : item.path;
    const slash = rel.indexOf('/');
    if (slash >= 0) {
      const folderName = rel.slice(0, slash);
      const fullSubPath = prefix ? `${prefix}${folderName}` : folderName;
      const existing = dirMap.get(fullSubPath) || { path: fullSubPath, name: folderName, isDirectory: true, count: 0 };
      if (!item.isNestedArchive) existing.count += 1;
      dirMap.set(fullSubPath, existing);
    } else {
      files.push({ ...item, isDirectory: false });
    }
  }

  const dirs = Array.from(dirMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  const combined = [...dirs, ...files];
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  return {
    folderPath: normFolder,
    totalItems: combined.length,
    totalSupportedBooks: (entries || []).filter(e => !e.isNestedArchive).length,
    offset: safeOffset,
    limit: safeLimit,
    hasMore: safeOffset + safeLimit < combined.length,
    items: combined.slice(safeOffset, safeOffset + safeLimit)
  };
}

/** Stream one ZIP entry directly from disk to a temporary file with zip-bomb/encryption/traversal guards. */
async function extractZipEntryToFile(archivePath, entryPath, destPath, opts = {}) {
  const maxEntryBytes = opts.maxEntryBytes || MAX_ENTRY_EXTRACT_BYTES;
  const normTarget = normalizeArchiveEntryPath(entryPath);
  if (!normTarget) throw new Error('Invalid or unsafe archive entry path.');

  const index = parseZipCentralDirectory(archivePath, opts.supportedExtensions || ['epub', 'pdf', 'txt', 'md', 'html', 'htm', 'fb2', 'cbz', 'docx', 'odt', 'rtf', 'json']);
  const entry = index.entries.find(e => e.path === normTarget);
  if (!entry) throw new Error(`Entry not found inside archive: ${normTarget}`);
  if (entry.encrypted) throw new Error('Encrypted archive entry requires a password and cannot be opened directly.');
  if (entry.unsupportedCompression) throw new Error(`Unsupported ZIP compression method (${entry.method}).`);
  if (entry.size > maxEntryBytes) throw new Error(`Entry "${entry.name}" exceeds maximum allowed file size.`);
  if (entry.size > 1024 * 1024 && entry.compressedSize > 0 && (entry.size / entry.compressedSize) > MAX_COMPRESSION_RATIO) {
    throw new Error('Archive compression ratio exceeds safe expansion limits.');
  }
  if (entry.isNestedArchive) {
    throw new Error('Nested archive browsing depth limit reached; please extract or import nested archives directly.');
  }

  const fd = fs.openSync(archivePath, 'r');
  let dataStart = 0;
  try {
    const lfh = Buffer.allocUnsafe(30);
    fs.readSync(fd, lfh, 0, 30, entry.localHeaderOffset);
    if (lfh.readUInt32LE(0) !== LFH_SIG) {
      throw new Error('Corrupted archive local file header.');
    }
    const nameLen = lfh.readUInt16LE(26);
    const extraLen = lfh.readUInt16LE(28);
    dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen;
  } finally {
    fs.closeSync(fd);
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (entry.compressedSize === 0 && entry.method === 0) {
    fs.writeFileSync(destPath, Buffer.alloc(0));
    return { path: destPath, size: 0, name: entry.name };
  }

  await new Promise((resolve, reject) => {
    const readStream = fs.createReadStream(archivePath, {
      start: dataStart,
      end: Math.max(dataStart, dataStart + Math.max(0, entry.compressedSize) - 1)
    });
    const outStream = fs.createWriteStream(destPath);
    const transform = entry.method === 8 ? zlib.createInflateRaw() : null;
    let totalWritten = 0;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      readStream.destroy();
      transform?.destroy();
      outStream.destroy();
      try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch {}
      reject(err);
    };

    const checkChunk = (chunk) => {
      totalWritten += chunk.length;
      if (totalWritten > maxEntryBytes) {
        fail(new Error(`Entry "${entry.name}" exceeded maximum extracted size limit.`));
        return false;
      }
      if (totalWritten > 1024 * 1024 && entry.compressedSize > 0 && (totalWritten / entry.compressedSize) > MAX_COMPRESSION_RATIO) {
        fail(new Error('Archive compression ratio exceeded safe runtime limit.'));
        return false;
      }
      return true;
    };

    readStream.on('error', fail);
    outStream.on('error', fail);
    outStream.on('finish', () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    });

    if (transform) {
      transform.on('error', fail);
      transform.on('data', (chunk) => {
        if (checkChunk(chunk) && !outStream.write(chunk)) {
          transform.pause();
          outStream.once('drain', () => transform.resume());
        }
      });
      transform.on('end', () => outStream.end());
      readStream.pipe(transform);
    } else {
      readStream.on('data', (chunk) => {
        if (checkChunk(chunk) && !outStream.write(chunk)) {
          readStream.pause();
          outStream.once('drain', () => readStream.resume());
        }
      });
      readStream.on('end', () => outStream.end());
    }
  });

  const writtenStat = fs.statSync(destPath);
  return { path: destPath, size: writtenStat.size, name: entry.name };
}

module.exports = {
  MAX_ARCHIVE_LIST_ENTRIES,
  MAX_ENTRY_EXTRACT_BYTES,
  MAX_COMPRESSION_RATIO,
  MAX_NESTED_ARCHIVE_DEPTH,
  ARCHIVE_CONTAINER_EXTS,
  BOOK_CONTAINER_EXTS,
  BLOCKED_PACKAGE_EXTS,
  hasTraversalSegment,
  normalizeArchiveEntryPath,
  isNoiseArchivePath,
  assertNotDisguisedPackage,
  buildVirtualBookId,
  parseZipCentralDirectory,
  listArchiveFolderPage,
  extractZipEntryToFile
};
