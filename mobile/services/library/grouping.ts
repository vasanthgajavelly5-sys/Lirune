import type { SortCriterion } from '@/models/Book';

export const LIBRARY_SORT_OPTIONS: readonly { id: SortCriterion; label: string }[] = [
  { id: 'recent', label: 'Recently read' },
  { id: 'title', label: 'Title' },
  { id: 'author', label: 'Author' },
  { id: 'progress', label: 'Progress' },
  { id: 'format', label: 'Format' },
  { id: 'series', label: 'Series' },
  { id: 'added', label: 'Recently added' },
];
