export const DEFAULT_MAX_ENTRIES: number;
export const DEFAULT_MAX_ENTRY_BYTES: number;
export const DEFAULT_MAX_AGGREGATE_BYTES: number;

export class ZipLimitError extends Error {
  code: string;
  constructor(message: string);
}

export function hasTraversalSegment(rawPath: string): boolean;

export function validateZipStructure(
  zip: unknown,
  options?: {
    maxEntries?: number;
    traversalCheck?: (rawPath: string) => boolean;
    allowTraversalSkip?: boolean;
    entryCountMessage?: string;
    traversalMessage?: string;
  }
): unknown[];

export function readZipEntryBounded<T extends 'uint8array' | 'arraybuffer' | 'text' | 'base64' = 'uint8array'>(
  entry: unknown,
  options?: {
    type?: T;
    maxEntryBytes?: number;
    maxAggregateBytes?: number;
    aggregate?: { totalBytes: number };
    discardData?: boolean;
  }
): Promise<
  T extends 'text'
    ? string
    : T extends 'base64'
      ? string
      : T extends 'arraybuffer'
        ? ArrayBuffer
        : Uint8Array
>;

export function validateZipEntriesBounded(
  zip: unknown,
  options?: {
    maxEntries?: number;
    maxEntryBytes?: number;
    maxAggregateBytes?: number;
    allowTraversalSkip?: boolean;
    skipEntry?: (entry: { name: string; dir?: boolean }) => boolean;
  }
): Promise<{ totalBytes: number; entrySizes: Map<string, number> }>;

declare const zipSafety: {
  DEFAULT_MAX_ENTRIES: typeof DEFAULT_MAX_ENTRIES;
  DEFAULT_MAX_ENTRY_BYTES: typeof DEFAULT_MAX_ENTRY_BYTES;
  DEFAULT_MAX_AGGREGATE_BYTES: typeof DEFAULT_MAX_AGGREGATE_BYTES;
  ZipLimitError: typeof ZipLimitError;
  hasTraversalSegment: typeof hasTraversalSegment;
  validateZipStructure: typeof validateZipStructure;
  readZipEntryBounded: typeof readZipEntryBounded;
  validateZipEntriesBounded: typeof validateZipEntriesBounded;
};

export default zipSafety;
