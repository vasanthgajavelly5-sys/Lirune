'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LibraryGrouping = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SORT_MODES = new Set(['recent', 'added', 'title', 'author', 'type', 'format', 'series', 'progress']);

  function timestamp(book, field) {
    const value = Number(book && book[field]);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function dateGroup(value, now, recentlyRead) {
    if (!value) return recentlyRead ? 'Never read' : 'Earlier';
    const target = new Date(value);
    const today = new Date(now);
    const targetDay = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
    const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const dayDiff = Math.round((todayDay - targetDay) / 86400000);
    if (dayDiff === 0) return 'Today';
    if (dayDiff === 1) return 'Yesterday';
    if (recentlyRead && dayDiff >= 2 && dayDiff < 7) return 'Earlier this week';
    if (!recentlyRead && target.getFullYear() === today.getFullYear() && target.getMonth() === today.getMonth()) return 'Earlier this month';
    return 'Earlier';
  }

  function groupName(book, mode, now) {
    if (mode === 'recent') {
      const readAt = timestamp(book, 'lastReadDate');
      return dateGroup(readAt, now, true);
    }
    if (mode === 'added') return dateGroup(timestamp(book, 'dateAdded'), now, false);
    if (mode === 'title') {
      const first = Array.from(String(book && book.title || '').trim())[0] || '';
      return /^\p{L}/u.test(first) ? first.toLocaleUpperCase() : 'Other';
    }
    if (mode === 'author') return String(book && book.author || '').trim() || 'Unknown author';
    if (mode === 'type' || mode === 'format') return String(book && book.format || 'unknown').toUpperCase();
    if (mode === 'series') return String(book && (book.series || book.metadata && book.metadata.series) || '').trim() || 'Standalone';
    if (mode === 'progress') {
      const progress = Number(book && (book.progressPercent ?? book.progress)) || 0;
      return book && book.finishedAt || progress >= 100 ? 'Finished' : progress > 0 ? 'In progress' : 'Not started';
    }
    return 'All books';
  }

  function groupBooks(books, mode, now = Date.now()) {
    const selectedMode = SORT_MODES.has(mode) ? mode : 'recent';
    const groups = new Map();
    for (const book of Array.isArray(books) ? books : []) {
      const title = groupName(book, selectedMode, now);
      const id = title.toLocaleLowerCase();
      let group = groups.get(id);
      if (!group) {
        group = { id, title, items: [] };
        groups.set(id, group);
      }
      group.items.push(book);
    }
    const result = Array.from(groups.values());
    if (selectedMode === 'series') {
      result.forEach((group) => {
        group.items.sort((a, b) => {
          const indexA = Number(a?.seriesIndex ?? a?.metadata?.seriesIndex ?? a?.metadata?.seriesNumber ?? Infinity);
          const indexB = Number(b?.seriesIndex ?? b?.metadata?.seriesIndex ?? b?.metadata?.seriesNumber ?? Infinity);
          return indexA - indexB || String(a && a.title || '').localeCompare(String(b && b.title || ''));
        });
      });
    }
    return result;
  }

  return { SORT_MODES: Array.from(SORT_MODES), groupBooks };
});
