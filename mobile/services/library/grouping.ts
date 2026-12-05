import type { Book, SortCriterion } from '@/models/Book';

export type LibraryGroupMode = 'off' | 'format' | 'series';

export type LibraryListItem =
  | { kind: 'book'; key: string; book: Book }
  | { kind: 'header'; key: string; label: string };

export const LIBRARY_SORT_OPTIONS: readonly { id: SortCriterion; label: string }[] = [
  { id: 'recent', label: 'Recently read' },
  { id: 'title', label: 'Title' },
  { id: 'author', label: 'Author' },
  { id: 'progress', label: 'Progress' },
  { id: 'format', label: 'Format' },
  { id: 'series', label: 'Series' },
  { id: 'added', label: 'Recently added' },
];

export function getLibraryGroupLabel(mode: LibraryGroupMode): string {
  if (mode === 'format') return 'By format';
  if (mode === 'series') return 'By series';
  return 'Default order';
}

export function buildLibraryListItems(books: Book[], mode: LibraryGroupMode): LibraryListItem[] {
  if (mode === 'off') {
    return books.map((book) => ({ kind: 'book', key: book.id, book }));
  }

  const groups = new Map<string, Book[]>();
  books.forEach((book) => {
    const seriesName = String(book.metadata?.series || '').trim();
    const label = mode === 'format'
      ? String(book.format || 'other').toUpperCase()
      : seriesName || 'No series';
    const items = groups.get(label) || [];
    items.push(book);
    groups.set(label, items);
  });

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([label, items]) => [
      { kind: 'header' as const, key: `${mode}:${label}`, label },
      ...items.map((book) => ({ kind: 'book' as const, key: book.id, book })),
    ]);
}
