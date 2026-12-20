export const OVERRIDE_KEYS: readonly string[];
export type MetadataOverrideKey = 'title' | 'author' | 'description' | 'publisher' | 'series' | 'seriesIndex' | 'tags' | 'cover';
export type MetadataOverridesMap = Partial<Record<MetadataOverrideKey, boolean>>;

export function sanitizeMetadataOverrides(raw: unknown): MetadataOverridesMap;
export function readBookOverrideMap(book: Record<string, any> | null | undefined): MetadataOverridesMap;
export function applyMetadataEdits(
  existingBook: Record<string, any> | null | undefined,
  edits: {
    title?: string;
    author?: string;
    description?: string;
    publisher?: string;
    series?: string;
    seriesIndex?: number | string | null;
    tags?: string[];
    coverAction?: 'keep' | 'custom' | 'remove';
  }
): {
  isMetadataEdited: boolean;
  metadataOverrides: MetadataOverridesMap;
  metadata: Record<string, unknown>;
};
export function mergeExtractedMetadata<T extends Record<string, any>>(
  existingBook: T,
  extracted: Record<string, any>
): T;

declare const metadataOverridesModule: {
  OVERRIDE_KEYS: typeof OVERRIDE_KEYS;
  sanitizeMetadataOverrides: typeof sanitizeMetadataOverrides;
  readBookOverrideMap: typeof readBookOverrideMap;
  applyMetadataEdits: typeof applyMetadataEdits;
  mergeExtractedMetadata: typeof mergeExtractedMetadata;
};

export default metadataOverridesModule;
