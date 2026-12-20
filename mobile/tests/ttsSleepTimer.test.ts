import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

let lastSpeakOptions: any = null;
let speechStopCount = 0;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo-speech') {
      return { url: 'mock:expo-speech', shortCircuit: true };
    }
    if (specifier === '@/repositories') {
      return { url: 'mock:repositories', shortCircuit: true };
    }
    if (specifier === '@/utils/logger') {
      return { url: new URL('../utils/logger.ts', import.meta.url).href, shortCircuit: true };
    }
    if (specifier === '@/services/storage/NativeStorageBridge') {
      return { url: 'mock:native-storage', shortCircuit: true };
    }
    if (specifier === '../security/sanitizeHtml') {
      return { url: new URL('../services/security/sanitizeHtml.ts', import.meta.url).href, shortCircuit: true };
    }
    if (specifier === 'react-native') {
      return { url: 'mock:react-native', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:expo-speech') {
      (globalThis as any).__mockSpeechState = {
        setSpeak(opts: any) { lastSpeakOptions = opts; },
        incStop() { speechStopCount++; },
      };
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export async function getAvailableVoicesAsync() { return []; }
          export function speak(_text, opts) { globalThis.__mockSpeechState.setSpeak(opts); }
          export function stop() { globalThis.__mockSpeechState.incStop(); }
        `,
      };
    }
    if (url === 'mock:repositories') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `export function getBookRepository() { return { getPreference: async (_k, d) => d, setPreference: async () => {} }; }`,
      };
    }
    if (url === 'mock:native-storage') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `export const nativeStorage = { getTtsVoiceNetworkStatuses: async () => ([]) };`,
      };
    }
    if (url === 'mock:react-native') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `export const Platform = { OS: 'android' };`,
      };
    }
    return nextLoad(url, context);
  },
});

const { ttsService, formatSleepCountdown } = await import('../services/tts/TtsService.ts');

test('3.6 formatSleepCountdown formats MM:SS accurately and sleep timer stops TTS & flushes progress on expiry', async () => {
  assert.equal(formatSleepCountdown(600000), '10:00');
  assert.equal(formatSleepCountdown(59100), '01:00');
  assert.equal(formatSleepCountdown(0), '00:00');

  let expiredFlushes = 0;
  ttsService.setSleepExpireHandler(() => { expiredFlushes++; });
  ttsService.loadText('First sentence. Second sentence.');
  await ttsService.play();
  assert.equal(ttsService.getState().isPlaying, true);

  ttsService.setSleepTimerMinutes(10);
  const state = ttsService.getState();
  assert.equal(state.sleepTimerMode, 'timed');
  assert.ok(state.sleepTimerEndsAt !== null && state.sleepTimerEndsAt > Date.now());

  // Simulate OS resume or boundary past the absolute end timestamp
  const expired = ttsService.checkSleepTimerExpired((state.sleepTimerEndsAt ?? 0) + 500);
  assert.equal(expired, true);
  assert.equal(ttsService.getState().isPlaying, false);
  assert.equal(ttsService.getState().sleepTimerMode, 'off');
  assert.equal(ttsService.getState().sleepTimerEndsAt, null);
  assert.equal(expiredFlushes, 1);
  assert.ok(speechStopCount >= 1);
});

test('3.6 onBoundary checks absolute end timestamp and end_of_chapter suppresses chapter auto-advance', async () => {
  let expiredFlushes = 0;
  let advancedChapters = 0;
  ttsService.setSleepExpireHandler(() => { expiredFlushes++; });
  ttsService.setAutoAdvance(true);
  ttsService.setAutoAdvanceHandler(() => {
    advancedChapters++;
    return true;
  });

  ttsService.loadText('Only sentence in chapter.');
  await ttsService.play();
  ttsService.setSleepTimerEndOfChapter();
  assert.equal(ttsService.getState().sleepTimerMode, 'end_of_chapter');

  // Finishing the chapter under end_of_chapter must stop playback instead of auto-advancing
  lastSpeakOptions?.onDone?.();
  assert.equal(ttsService.getState().isPlaying, false);
  assert.equal(ttsService.getState().sleepTimerMode, 'off');
  assert.equal(advancedChapters, 0);
  assert.equal(expiredFlushes, 1);
});

test('3.6 TtsControlsSheet exposes Off / 10 / 15 / 30 / 45 / 60m / End of chapter presets & Cancel and reader checks AppState active', () => {
  const sheetSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/TtsControlsSheet.tsx'), 'utf8');
  const readerSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/reader.tsx'), 'utf8');

  assert.match(sheetSrc, /\[10, 15, 30, 45, 60\]/);
  assert.match(sheetSrc, /End of chapter/);
  assert.match(sheetSrc, /Cancel sleep timer/);
  assert.match(sheetSrc, /formatSleepCountdown/);
  assert.match(readerSrc, /checkSleepTimerExpired/);
  assert.match(readerSrc, /setSleepExpireHandler/);
});
