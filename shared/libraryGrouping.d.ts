export interface LibraryBookGroup<T> {
  id: string;
  title: string;
  items: T[];
}

export const SORT_MODES: readonly string[];
export function groupBooks<T extends Record<string, any>>(
  books: readonly T[] | null | undefined,
  mode: string,
  now?: number
): LibraryBookGroup<T>[];

declare const libraryGrouping: {
  SORT_MODES: typeof SORT_MODES;
  groupBooks: typeof groupBooks;
};
export default libraryGrouping;
