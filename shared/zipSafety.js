'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ZipSafety = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_MAX_ENTRIES = 10000;
  const DEFAULT_MAX_ENTRY_BYTES = 64 * 1024 * 1024;
  const DEFAULT_MAX_AGGREGATE_BYTES = 512 * 1024 * 1024;

  /** Dedicated error thrown when ZIP entry count or decompressed byte limits are exceeded. */
  class ZipLimitError extends Error {
    constructor(message) {
      super(message);
      this.name = 'ZipLimitError';
      this.code = 'ZIP_LIMIT_EXCEEDED';
    }
  }

  function hasTraversalSegment(rawPath) {
    if (typeof rawPath !== 'string' || !rawPath) return true;
    if (rawPath.includes('\0') || /^[a-zA-Z]:/.test(rawPath)) return true;
    const slashNorm = rawPath.replace(/\\/g, '/').trim();
    if (!slashNorm || slashNorm.startsWith('/')) return true;
    return slashNorm.split('/').some((seg) => seg === '..');
  }

  function toMbLabel(bytes) {
    return `${Math.round((bytes / (1024 * 1024)) * 10) / 10}MB`;
  }

  function validateZipStructure(zip, options = {}) {
    if (!zip || !zip.files) return [];
    const maxEntries = Number.isFinite(options.maxEntries) ? options.maxEntries : DEFAULT_MAX_ENTRIES;
    const checkTraversal = typeof options.traversalCheck === 'function' ? options.traversalCheck : hasTraversalSegment;
    const allowTraversalSkip = Boolean(options.allowTraversalSkip);
    const entries = Object.values(zip.files);

    if (entries.length > maxEntries) {
      throw new ZipLimitError(
        options.entryCountMessage || `Archive exceeds maximum entry count limit (${maxEntries})`
      );
    }

    if (!allowTraversalSkip) {
      for (const entry of entries) {
        if (checkTraversal(entry?.name || '')) {
          throw new Error(options.traversalMessage || 'Archive contains potentially dangerous file path');
        }
      }
    }

    return entries;
  }

  function concatUint8Arrays(chunks, totalBytes) {
    const out = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  }

  function uint8ToBase64(bytes) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
    }
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  /**
   * Streams a single JSZip entry via internalStream('uint8array') while counting
   * actual decompressed bytes produced and aborting immediately if a cap is exceeded.
   */
  async function readZipEntryBounded(entry, options = {}) {
    if (!entry) {
      throw new Error('Archive entry is missing');
    }
    const maxEntryBytes = Number.isFinite(options.maxEntryBytes) ? options.maxEntryBytes : DEFAULT_MAX_ENTRY_BYTES;
    const maxAggregateBytes = Number.isFinite(options.maxAggregateBytes) ? options.maxAggregateBytes : DEFAULT_MAX_AGGREGATE_BYTES;
    const aggregate = options.aggregate && typeof options.aggregate === 'object' ? options.aggregate : { totalBytes: 0 };
    if (!Number.isFinite(aggregate.totalBytes)) aggregate.totalBytes = 0;

    const discardData = Boolean(options.discardData);
    const type = options.type || 'uint8array';
    const entryName = entry.name || 'entry';

    if (entry.dir) {
      if (discardData) return { byteLength: 0, data: null };
      if (type === 'text') return '';
      if (type === 'base64') return '';
      return type === 'arraybuffer' ? new ArrayBuffer(0) : new Uint8Array(0);
    }

    if (typeof entry.internalStream !== 'function') {
      throw new Error(`Archive entry does not support bounded stream extraction: ${entryName}`);
    }

    const chunks = discardData ? null : [];
    let entryBytes = 0;

    await new Promise((resolve, reject) => {
      const stream = entry.internalStream('uint8array');
      let settled = false;

      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { stream.pause?.(); } catch (_err) { /* ignore pause failure on aborted stream */ }
        reject(err);
      };

      stream.on('data', (chunk) => {
        if (settled) return;
        const view = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        entryBytes += view.byteLength;
        if (entryBytes > maxEntryBytes) {
          fail(new ZipLimitError(
            `Archive entry "${entryName}" exceeds the maximum allowed size (${toMbLabel(maxEntryBytes)})`
          ));
          return;
        }
        if (aggregate.totalBytes + entryBytes > maxAggregateBytes) {
          fail(new ZipLimitError(
            `Archive aggregate expanded content exceeds maximum size limit (${toMbLabel(maxAggregateBytes)})`
          ));
          return;
        }
        if (chunks) {
          chunks.push(view);
        }
      });

      stream.on('error', (err) => fail(err));
      stream.on('end', () => {
        if (settled) return;
        settled = true;
        aggregate.totalBytes += entryBytes;
        resolve();
      });

      stream.resume();
    });

    if (discardData) {
      return { byteLength: entryBytes, data: null };
    }

    const bytes = concatUint8Arrays(chunks, entryBytes);
    if (type === 'arraybuffer') {
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
    if (type === 'text') {
      if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8').decode(bytes);
      }
      return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('utf8');
    }
    if (type === 'base64') {
      return uint8ToBase64(bytes);
    }
    return bytes;
  }

  async function validateZipEntriesBounded(zip, options = {}) {
    const entries = validateZipStructure(zip, options);
    const maxEntryBytes = Number.isFinite(options.maxEntryBytes) ? options.maxEntryBytes : DEFAULT_MAX_ENTRY_BYTES;
    const maxAggregateBytes = Number.isFinite(options.maxAggregateBytes) ? options.maxAggregateBytes : DEFAULT_MAX_AGGREGATE_BYTES;
    const aggregate = { totalBytes: 0 };
    const entrySizes = new Map();
    const skipEntry = typeof options.skipEntry === 'function' ? options.skipEntry : null;

    for (const entry of entries) {
      if (!entry || entry.dir) continue;
      if (skipEntry && skipEntry(entry)) continue;
      const { byteLength } = await readZipEntryBounded(entry, {
        maxEntryBytes,
        maxAggregateBytes,
        aggregate,
        discardData: true,
      });
      entrySizes.set(entry.name, byteLength);
    }

    return { totalBytes: aggregate.totalBytes, entrySizes };
  }

  return {
    DEFAULT_MAX_ENTRIES,
    DEFAULT_MAX_ENTRY_BYTES,
    DEFAULT_MAX_AGGREGATE_BYTES,
    ZipLimitError,
    hasTraversalSegment,
    validateZipStructure,
    readZipEntryBounded,
    validateZipEntriesBounded,
  };
});
