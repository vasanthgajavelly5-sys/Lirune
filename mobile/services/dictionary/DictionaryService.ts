/**
 * Lirune Reader Mobile — Offline Dictionary Service
 * Provides instantaneous on-device word definition lookups and word saving.
 * 100% offline, zero internet or API dependency.
 */

import JSZip from 'jszip';
import { logger } from '../../utils/logger.ts';
import rawDictionary from '../../assets/dictionary.json' with { type: 'json' };

const TAG = 'DictionaryService';
const USER_DICTIONARIES_PREF = 'userDictionaries';
const MAX_CUSTOM_DICTIONARIES = 6;
const MAX_CUSTOM_ENTRIES = 50_000;

export interface WordDefinition {
  word: string;
  partOfSpeech?: string;
  definition: string;
  example?: string;
  synonyms?: string[];
}

export interface UserDictionaryPack {
  id: string;
  name: string;
  entryCount: number;
  dateAdded: number;
  entries: Record<string, WordDefinition>;
}

export interface SavedWord {
  id: string;
  word: string;
  definition: string;
  bookId?: string;
  bookTitle?: string;
  context?: string;
  dateCreated: number;
}

// 20,000-word comprehensive offline lexicon
const BUILTIN_DICTIONARY: Record<string, WordDefinition> = rawDictionary as unknown as Record<string, WordDefinition>;
let userDictionaryPacks: UserDictionaryPack[] = [];

export function resetUserDictionariesCache(): void {
  userDictionaryPacks = [];
}

function normalizeLookupKey(rawWord: string): string {
  return rawWord.normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{M}0-9'-]/gu, '').trim();
}

function lookupRawEntry(cleanWord: string): WordDefinition | undefined {
  for (const pack of userDictionaryPacks) {
    if (pack.entries[cleanWord]) return pack.entries[cleanWord];
  }
  return BUILTIN_DICTIONARY[cleanWord];
}

function normalizePackEntries(raw: unknown): Record<string, WordDefinition> {
  const result: Record<string, WordDefinition> = {};
  const add = (key: string, val: unknown) => {
    const clean = normalizeLookupKey(key);
    if (!clean || Object.keys(result).length >= MAX_CUSTOM_ENTRIES) return;
    if (typeof val === 'string' && val.trim()) {
      result[clean] = { word: key.trim() || clean, definition: val.trim() };
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      const def = typeof obj.definition === 'string' ? obj.definition.trim() : '';
      if (!def) return;
      result[clean] = {
        word: typeof obj.word === 'string' && obj.word.trim() ? obj.word.trim() : (key.trim() || clean),
        partOfSpeech: typeof obj.partOfSpeech === 'string' ? obj.partOfSpeech.trim() : undefined,
        definition: def,
        synonyms: Array.isArray(obj.synonyms) ? obj.synonyms.filter((s): s is string => typeof s === 'string').slice(0, 10) : undefined,
      };
    }
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === 'object' && typeof (item as any).word === 'string') add((item as any).word, item);
    }
  } else if (raw && typeof raw === 'object') {
    for (const [key, val] of Object.entries(raw as Record<string, unknown>)) add(key, val);
  }
  return result;
}

async function maybeGunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const StreamCtor = (globalThis as Record<string, any>).DecompressionStream;
  if (typeof StreamCtor !== 'function') {
    throw new Error('This StarDict .dict.dz file is gzip-compressed; convert to .dict or .json first.');
  }
  const ds = new StreamCtor('gzip');
  const writer = ds.writable.getWriter();
  void writer.write(bytes).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      const part = value instanceof Uint8Array ? value : new Uint8Array(value);
      chunks.push(part);
      total += part.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}

export async function parseDictionaryPack(fileName: string, bytes: Uint8Array): Promise<UserDictionaryPack> {
  if (!bytes?.byteLength || bytes.byteLength > 32 * 1024 * 1024) {
    throw new Error('Dictionary packs must be non-empty and under 32 MB.');
  }
  const decoder = new TextDecoder('utf-8', { fatal: false });
  if (/\.json$/i.test(fileName)) {
    const entries = normalizePackEntries(JSON.parse(decoder.decode(bytes)));
    const entryCount = Object.keys(entries).length;
    if (!entryCount) throw new Error('JSON dictionary pack contained no readable definitions.');
    return { id: `dict_${Date.now()}`, name: fileName.replace(/\.json$/i, ''), entryCount, dateAdded: Date.now(), entries };
  }

  const zip = await JSZip.loadAsync(bytes);
  const files = Object.values(zip.files).filter((f) => !f.dir);
  const jsonEntry = files.find((f) => /\.json$/i.test(f.name));
  if (jsonEntry) {
    const entries = normalizePackEntries(JSON.parse(await jsonEntry.async('text')));
    const entryCount = Object.keys(entries).length;
    if (!entryCount) throw new Error('Dictionary ZIP contained no readable JSON definitions.');
    return { id: `dict_${Date.now()}`, name: fileName.replace(/\.zip$/i, ''), entryCount, dateAdded: Date.now(), entries };
  }

  const ifoEntry = files.find((f) => /\.ifo$/i.test(f.name));
  const idxEntry = files.find((f) => /\.idx$/i.test(f.name));
  const dictEntry = files.find((f) => /\.(dict|dict\.dz)$/i.test(f.name));
  if (!ifoEntry || !idxEntry || !dictEntry) {
    throw new Error('Select a .json file or a .zip containing StarDict (.ifo, .idx, .dict) files.');
  }
  const ifoText = await ifoEntry.async('text');
  const bookName = ifoText.match(/^bookname\s*=\s*(.+)$/im)?.[1]?.trim() || fileName.replace(/\.zip$/i, '');
  const offsetBytes = ifoText.match(/^idxoffsetbits\s*=\s*64$/im) ? 8 : 4;
  const idxBytes = await idxEntry.async('uint8array');
  const dictBytes = await maybeGunzip(await dictEntry.async('uint8array'));
  const view = new DataView(idxBytes.buffer, idxBytes.byteOffset, idxBytes.byteLength);
  const entries: Record<string, WordDefinition> = {};
  let cursor = 0;
  while (cursor < idxBytes.length && Object.keys(entries).length < MAX_CUSTOM_ENTRIES) {
    const nul = idxBytes.indexOf(0, cursor);
    if (nul < 0 || nul + 1 + offsetBytes + 4 > idxBytes.length) break;
    const rawKey = decoder.decode(idxBytes.subarray(cursor, nul)).trim();
    const offset = offsetBytes === 8
      ? Number(view.getBigUint64(nul + 1, false))
      : view.getUint32(nul + 1, false);
    const size = view.getUint32(nul + 1 + offsetBytes, false);
    cursor = nul + 1 + offsetBytes + 4;
    if (size > 0 && offset + size <= dictBytes.length) {
      const def = decoder.decode(dictBytes.subarray(offset, offset + size)).replace(/\0+/g, '\n').trim();
      const clean = normalizeLookupKey(rawKey);
      if (clean && def) entries[clean] = { word: rawKey, definition: def };
    }
  }
  const entryCount = Object.keys(entries).length;
  if (!entryCount) throw new Error('No entries could be decoded from this StarDict archive.');
  return { id: `dict_${Date.now()}`, name: bookName.slice(0, 80), entryCount, dateAdded: Date.now(), entries };
}

export class DictionaryService {
  static async hydrateUserDictionaries(customRepo?: any): Promise<UserDictionaryPack[]> {
    try {
      const repo = customRepo || (await import('../../repositories/index.ts')).getBookRepository();
      const saved = await repo.getPreference?.(USER_DICTIONARIES_PREF, []) as UserDictionaryPack[];
      if (Array.isArray(saved)) {
        userDictionaryPacks = saved.filter((pack) => pack && typeof pack.id === 'string' && pack.entries && typeof pack.entries === 'object').slice(0, MAX_CUSTOM_DICTIONARIES);
      }
    } catch (err) {
      logger.warn(TAG, 'Unable to hydrate custom dictionaries', err);
    }
    return userDictionaryPacks;
  }

  static getUserDictionaries(): Omit<UserDictionaryPack, 'entries'>[] {
    return userDictionaryPacks.map(({ id, name, entryCount, dateAdded }) => ({ id, name, entryCount, dateAdded }));
  }

  static async importDictionaryPack(fileName: string, bytes: Uint8Array, customRepo?: any): Promise<UserDictionaryPack> {
    const pack = await parseDictionaryPack(fileName, bytes);
    userDictionaryPacks = [pack, ...userDictionaryPacks.filter((p) => p.name !== pack.name)].slice(0, MAX_CUSTOM_DICTIONARIES);
    const repo = customRepo || (await import('../../repositories/index.ts')).getBookRepository();
    await repo.setPreference?.(USER_DICTIONARIES_PREF, userDictionaryPacks);
    return pack;
  }

  static async removeUserDictionary(id: string, customRepo?: any): Promise<void> {
    userDictionaryPacks = userDictionaryPacks.filter((pack) => pack.id !== id);
    const repo = customRepo || (await import('../../repositories/index.ts')).getBookRepository();
    await repo.setPreference?.(USER_DICTIONARIES_PREF, userDictionaryPacks);
  }

  /**
   * Look up a word locally offline.
   */
  static lookup(rawWord: string): WordDefinition {
    const cleanWord = normalizeLookupKey(rawWord);

    const direct = lookupRawEntry(cleanWord);
    if (direct) {
      return direct;
    }

    // Heuristic morphological decomposition (strip plurals, gerunds, past tense)
    const pluralBase = cleanWord.endsWith('s') ? lookupRawEntry(cleanWord.slice(0, -1)) : undefined;
    if (pluralBase) {
      return { ...pluralBase, word: cleanWord, definition: `(Plural) ${pluralBase.definition}` };
    }
    const pastBase = cleanWord.endsWith('ed') ? lookupRawEntry(cleanWord.slice(0, -2)) : undefined;
    if (pastBase) {
      return { ...pastBase, word: cleanWord, definition: `(Past tense) ${pastBase.definition}` };
    }
    const gerundBase = cleanWord.endsWith('ing') ? lookupRawEntry(cleanWord.slice(0, -3)) : undefined;
    if (gerundBase) {
      return { ...gerundBase, word: cleanWord, definition: `(Present participle) ${gerundBase.definition}` };
    }

    // Keep unsupported words explicit; never present a made-up definition as
    // dictionary content.
    return {
      word: cleanWord || rawWord.trim(),
      partOfSpeech: 'not found offline',
      definition: 'No offline definition is available for this word.',
      synonyms: [],
    };
  }

  /**
   * Save a word into the local SQLite database.
   */
  static async saveWord(
    word: string,
    definition: string,
    bookId?: string,
    bookTitle?: string,
    context?: string
  ): Promise<SavedWord> {
    const id = `word_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const savedWord: SavedWord = {
      id,
      word: word.trim(),
      definition: definition.trim(),
      bookId,
      bookTitle,
      context: context ? context.trim() : undefined,
      dateCreated: Date.now(),
    };

    const { getDatabase } = await import('../database/Database.ts');
    const db = await getDatabase();
    if (db) {
      try {
        await db.runAsync(
          `INSERT OR REPLACE INTO saved_words (id, word, definition, bookId, bookTitle, context, dateCreated)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            savedWord.id,
            savedWord.word,
            savedWord.definition,
            savedWord.bookId || null,
            savedWord.bookTitle || null,
            savedWord.context || null,
            savedWord.dateCreated,
          ]
        );
      } catch (err) {
        logger.error(TAG, 'Error saving word to SQLite', err);
      }
    }

    return savedWord;
  }

  /**
   * Get all saved vocabulary words.
   */
  static async getSavedWords(): Promise<SavedWord[]> {
    const { getDatabase } = await import('../database/Database.ts');
    const db = await getDatabase();
    if (!db) return [];
    try {
      const rows = await db.getAllAsync<{
        id: string;
        word: string;
        definition: string;
        bookId: string | null;
        bookTitle: string | null;
        context: string | null;
        dateCreated: number;
      }>('SELECT * FROM saved_words ORDER BY dateCreated DESC');

      return rows.map((r) => ({
        id: r.id,
        word: r.word,
        definition: r.definition,
        bookId: r.bookId || undefined,
        bookTitle: r.bookTitle || undefined,
        context: r.context || undefined,
        dateCreated: r.dateCreated,
      }));
    } catch (err) {
      logger.error(TAG, 'Error loading saved words', err);
      return [];
    }
  }

  /**
   * Delete a saved word from the local database.
   */
  static async deleteSavedWord(id: string): Promise<void> {
    const { getDatabase } = await import('../database/Database.ts');
    const db = await getDatabase();
    if (!db) return;
    try {
      await db.runAsync('DELETE FROM saved_words WHERE id = ?', [id]);
    } catch (err) {
      logger.error(TAG, `Error deleting saved word ${id}`, err);
    }
  }
}
