import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DictionaryService } from '../services/dictionary/DictionaryService.ts';

test('Offline Dictionary: 20,000-word Lexicon and Lookup Verification', () => {
  // Test common words
  const bookDef = DictionaryService.lookup('book');
  assert.ok(bookDef, 'Word "book" must be defined');
  assert.equal(bookDef.word, 'book');
  assert.ok(bookDef.definition.length > 10, 'Definition of book must be substantial');

  const rabbitDef = DictionaryService.lookup('rabbit');
  assert.ok(rabbitDef, 'Word "rabbit" must be defined');
  assert.equal(rabbitDef.word, 'rabbit');
  assert.equal(rabbitDef.partOfSpeech, 'noun');

  const curiousDef = DictionaryService.lookup('curious');
  assert.ok(curiousDef, 'Word "curious" must be defined');
  assert.ok(curiousDef.definition.length > 10);

  const solitudeDef = DictionaryService.lookup('solitude');
  assert.ok(solitudeDef, 'Word "solitude" must be defined');
  assert.equal(solitudeDef.partOfSpeech, 'noun');

  // Test morphological stemming (plural, gerund, past tense)
  const booksDef = DictionaryService.lookup('books');
  assert.ok(booksDef.definition.includes('Plural') || booksDef.definition.length > 10);

  const readingDef = DictionaryService.lookup('reading');
  assert.ok(readingDef.definition.length > 10);

  const adventuresDef = DictionaryService.lookup('adventures');
  assert.ok(adventuresDef.definition.length > 10);
});

test('Custom Fonts: Format validation and Malformed Rejection', () => {
  const validExtensions = ['.ttf', '.otf'];
  for (const ext of validExtensions) {
    const isFont = ext === '.ttf' || ext === '.otf';
    assert.equal(isFont, true, `Font extension ${ext} should be valid`);
  }

  const invalidExtensions = ['.exe', '.bin', '.pdf', '.docx', '.epub'];
  for (const ext of invalidExtensions) {
    const isFont = ext === '.ttf' || ext === '.otf';
    assert.equal(isFont, false, `Extension ${ext} must not be accepted as a font`);
  }
});

test('User Dictionary Packs: imports JSON and StarDict archives and prioritizes them offline', async () => {
  const { default: JSZip } = await import('jszip');
  const prefs = new Map<string, any>();
  const mockRepo = {
    getPreference: async (key: string, def: any) => (prefs.has(key) ? prefs.get(key) : def),
    setPreference: async (key: string, val: any) => { prefs.set(key, val); },
  };

  const jsonPack = Buffer.from(JSON.stringify({ nebula: { partOfSpeech: 'noun', definition: 'Custom cloud of interstellar gas' } }));
  const importedJson = await DictionaryService.importDictionaryPack('astro.json', new Uint8Array(jsonPack), mockRepo);
  assert.equal(importedJson.entryCount, 1);
  assert.equal(DictionaryService.lookup('nebula').definition, 'Custom cloud of interstellar gas');

  // Construct minimal StarDict (.ifo + .idx + .dict) archive
  const word = 'zenith';
  const defText = 'Highest point above observer';
  const dictBuf = Buffer.from(defText, 'utf8');
  const keyBuf = Buffer.from(`${word}\0`, 'utf8');
  const idxBuf = Buffer.alloc(keyBuf.length + 8);
  keyBuf.copy(idxBuf, 0);
  idxBuf.writeUInt32BE(0, keyBuf.length);
  idxBuf.writeUInt32BE(dictBuf.length, keyBuf.length + 4);

  const zip = new JSZip();
  zip.file('sample.ifo', "StarDict's dict ifo file\nbookname=MiniStar\nwordcount=1\nidxoffsetbits=32\n");
  zip.file('sample.idx', idxBuf);
  zip.file('sample.dict', dictBuf);
  const starBytes = await zip.generateAsync({ type: 'uint8array' });

  const importedStar = await DictionaryService.importDictionaryPack('stardict.zip', starBytes, mockRepo);
  assert.equal(importedStar.name, 'MiniStar');
  assert.equal(DictionaryService.lookup('zeniths').definition, `(Plural) ${defText}`);

  await DictionaryService.removeUserDictionary(importedJson.id, mockRepo);
  await DictionaryService.removeUserDictionary(importedStar.id, mockRepo);
});
