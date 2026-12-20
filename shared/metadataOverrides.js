'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MetadataOverrides = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const OVERRIDE_KEYS = ['title', 'author', 'description', 'publisher', 'series', 'seriesIndex', 'tags', 'cover'];

  function sanitizeMetadataOverrides(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const key of OVERRIDE_KEYS) {
      if (raw[key] === true) out[key] = true;
    }
    return out;
  }

  function readBookOverrideMap(book) {
    const nested = book && book.metadata && typeof book.metadata === 'object' ? book.metadata.metadataOverrides : null;
    const direct = book && book.metadataOverrides;
    return {
      ...sanitizeMetadataOverrides(nested),
      ...sanitizeMetadataOverrides(direct),
    };
  }

  /**
   * Builds updated metadata_overrides and merges edited fields into existing metadata.
   */
  function applyMetadataEdits(existingBook, edits) {
    const prevOverrides = readBookOverrideMap(existingBook);
    const nextOverrides = { ...prevOverrides };
    const existingMeta = existingBook && existingBook.metadata && typeof existingBook.metadata === 'object' && !Array.isArray(existingBook.metadata)
      ? existingBook.metadata
      : {};
    const nextMeta = { ...existingMeta };

    if (Object.prototype.hasOwnProperty.call(edits, 'title')) nextOverrides.title = true;
    if (Object.prototype.hasOwnProperty.call(edits, 'author')) nextOverrides.author = true;
    if (Object.prototype.hasOwnProperty.call(edits, 'description')) nextOverrides.description = true;
    if (Object.prototype.hasOwnProperty.call(edits, 'publisher')) {
      nextOverrides.publisher = true;
      nextMeta.publisher = typeof edits.publisher === 'string' ? edits.publisher.trim() : '';
    }
    if (Object.prototype.hasOwnProperty.call(edits, 'series')) {
      nextOverrides.series = true;
      nextMeta.series = typeof edits.series === 'string' ? edits.series.trim() : '';
    }
    if (Object.prototype.hasOwnProperty.call(edits, 'seriesIndex')) {
      nextOverrides.seriesIndex = true;
      if (edits.seriesIndex !== null && edits.seriesIndex !== '' && edits.seriesIndex !== undefined && Number.isFinite(Number(edits.seriesIndex))) {
        nextMeta.seriesIndex = Number(edits.seriesIndex);
      } else {
        delete nextMeta.seriesIndex;
      }
    }
    if (Object.prototype.hasOwnProperty.call(edits, 'tags')) {
      nextOverrides.tags = true;
      nextMeta.tags = Array.isArray(edits.tags)
        ? edits.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 100)).slice(0, 100)
        : [];
    }
    if (edits.coverAction === 'custom' || edits.coverAction === 'remove') {
      nextOverrides.cover = true;
    }

    nextMeta.isMetadataEdited = true;
    nextMeta.metadataOverrides = nextOverrides;

    return {
      isMetadataEdited: true,
      metadataOverrides: nextOverrides,
      metadata: nextMeta,
    };
  }

  /**
   * Merges freshly extracted book metadata onto an existing book while preserving user-edited fields.
   */
  function mergeExtractedMetadata(existingBook, extracted) {
    if (!existingBook || typeof existingBook !== 'object') return extracted || {};
    const src = extracted && typeof extracted === 'object' ? extracted : {};
    const overrides = readBookOverrideMap(existingBook);
    const isEdited = Boolean(existingBook.isMetadataEdited || existingBook.metadata?.isMetadataEdited || Object.keys(overrides).length > 0);
    const existingMeta = existingBook.metadata && typeof existingBook.metadata === 'object' ? existingBook.metadata : {};
    const extractedMeta = src.metadata && typeof src.metadata === 'object' ? src.metadata : {};

    const keep = (key) => Boolean(overrides[key] || (isEdited && existingBook[key] !== undefined));

    const mergedMeta = {
      ...extractedMeta,
      ...existingMeta,
      publisher: overrides.publisher ? existingMeta.publisher : (existingMeta.publisher || extractedMeta.publisher || src.publisher || ''),
      series: overrides.series ? existingMeta.series : (existingMeta.series || extractedMeta.series || src.series || ''),
      seriesIndex: overrides.seriesIndex ? existingMeta.seriesIndex : (existingMeta.seriesIndex ?? extractedMeta.seriesIndex ?? src.seriesIndex),
      tags: overrides.tags ? (existingMeta.tags || []) : (Array.isArray(existingMeta.tags) && existingMeta.tags.length > 0 ? existingMeta.tags : (extractedMeta.tags || [])),
      ...(isEdited ? { isMetadataEdited: true, metadataOverrides: overrides } : {}),
    };

    const merged = {
      ...existingBook,
      title: keep('title') ? existingBook.title : (src.title || existingBook.title),
      author: keep('author') ? existingBook.author : (src.author || existingBook.author),
      description: overrides.description ? existingBook.description : (existingBook.description || src.description),
      coverUrl: overrides.cover ? existingBook.coverUrl : (src.coverUrl || existingBook.coverUrl),
      thumbnailUrl: overrides.cover ? existingBook.thumbnailUrl : (src.thumbnailUrl || src.coverUrl || existingBook.thumbnailUrl),
      coverDataUrl: overrides.cover ? existingBook.coverDataUrl : (src.coverDataUrl || existingBook.coverDataUrl),
      coverColor: src.coverColor || existingBook.coverColor,
      metadata: mergedMeta,
    };
    if (mergedMeta.series !== undefined) merged.series = mergedMeta.series;
    if (mergedMeta.seriesIndex !== undefined) merged.seriesIndex = mergedMeta.seriesIndex;
    if (mergedMeta.publisher !== undefined) merged.publisher = mergedMeta.publisher;
    if (isEdited) {
      merged.isMetadataEdited = true;
      merged.metadataOverrides = overrides;
    }
    return merged;
  }

  return {
    OVERRIDE_KEYS,
    sanitizeMetadataOverrides,
    readBookOverrideMap,
    applyMetadataEdits,
    mergeExtractedMetadata,
  };
});
