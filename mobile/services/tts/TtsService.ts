/**
 * Lirune Reader Mobile — Offline Text-To-Speech (TTS) Service
 * Uses Android local on-device TextToSpeech via expo-speech.
 * 100% offline, private, zero cloud or internet dependency.
 */

import * as Speech from 'expo-speech';
import { getBookRepository } from '@/repositories';
import { logger } from '@/utils/logger';
import { sanitizeHtml } from '../security/sanitizeHtml';
import { nativeStorage } from '@/services/storage/NativeStorageBridge';

const TAG = 'TtsService';
const VOICE_PREFERENCE_KEY = 'ttsVoiceIdentifier';
const AUTO_ADVANCE_PREFERENCE_KEY = 'ttsAutoAdvance';
const HIGHLIGHT_PREFERENCE_KEY = 'ttsHighlightSpeech';

export type TtsSleepTimerMode = 'off' | 'timed' | 'end_of_chapter';

export function formatSleepCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface TtsState {
  isPlaying: boolean;
  isPaused: boolean;
  rate: number; // 0.5 - 2.0
  pitch: number; // 0.5 - 1.5
  volume: number; // 0.0 - 1.0
  autoAdvance: boolean;
  highlightSpeech: boolean;
  currentSentenceIndex: number;
  currentCharIndex: number;
  currentCharLength: number;
  totalSentences: number;
  currentText: string;
  availableVoices: Speech.Voice[];
  networkRequiredByVoice: Record<string, boolean>;
  selectedVoiceIdentifier?: string;
  sleepTimerMode: TtsSleepTimerMode;
  sleepTimerEndsAt: number | null;
}

export type TtsListener = (state: TtsState) => void;

export class TtsService {
  private static instance: TtsService;

  private sentences: string[] = [];
  private currentIndex = 0;
  private currentCharIndex = 0;
  private currentCharLength = 0;
  private utteranceVersion = 0;
  private isPlaying = false;
  private isPaused = false;
  private rate = 1.0;
  private pitch = 1.0;
  private volume = 1.0;
  private autoAdvance = true;
  private highlightSpeech = true;
  private autoAdvanceHandler?: () => boolean;
  private availableVoices: Speech.Voice[] = [];
  private networkRequiredByVoice: Record<string, boolean> = {};
  private selectedVoiceIdentifier?: string;
  private sleepTimerMode: TtsSleepTimerMode = 'off';
  private sleepTimerEndsAt: number | null = null;
  private sleepTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private sleepExpireHandler?: () => void;
  private voiceSaveChain: Promise<void> = Promise.resolve();
  private listeners: Set<TtsListener> = new Set();

  private constructor() {
    this.initVoices();
  }

  static getInstance(): TtsService {
    if (!TtsService.instance) {
      TtsService.instance = new TtsService();
    }
    return TtsService.instance;
  }

  async queryAvailableVoices(): Promise<Speech.Voice[]> {
    try {
      const [voices, networkStatuses] = await Promise.all([
        Speech.getAvailableVoicesAsync(),
        nativeStorage.getTtsVoiceNetworkStatuses(),
      ]);
      if (voices && Array.isArray(voices)) {
        this.availableVoices = voices;
        this.networkRequiredByVoice = Object.fromEntries(networkStatuses.map((status) => [status.name, status.networkRequired]));
        this.notify();
      }
    } catch (err) {
      logger.warn(TAG, 'Unable to query available offline TTS voices', err);
    }
    return this.availableVoices;
  }

  private async initVoices() {
    await this.queryAvailableVoices();
  }

  async hydrateVoiceSelection(): Promise<void> {
    try {
      await this.queryAvailableVoices();
      const voiceIdentifier = await getBookRepository().getPreference<string | null>(
        VOICE_PREFERENCE_KEY,
        null
      );
      this.selectedVoiceIdentifier = voiceIdentifier || undefined;
      this.autoAdvance = await getBookRepository().getPreference<boolean>(AUTO_ADVANCE_PREFERENCE_KEY, true);
      this.highlightSpeech = await getBookRepository().getPreference<boolean>(HIGHLIGHT_PREFERENCE_KEY, true);
      this.notify();
    } catch (err) {
      logger.warn(TAG, 'Unable to hydrate offline TTS voice selection', err);
    }
  }

  async saveVoiceSelection(): Promise<void> {
    const selectedVoiceIdentifier = this.selectedVoiceIdentifier || null;
    this.voiceSaveChain = this.voiceSaveChain
      .catch(() => undefined)
      .then(async () => {
        try {
          await getBookRepository().setPreference(
            VOICE_PREFERENCE_KEY,
            selectedVoiceIdentifier
          );
        } catch (err) {
          logger.warn(TAG, 'Unable to persist offline TTS voice selection', err);
        }
      });
    await this.voiceSaveChain;
  }

  subscribe(listener: TtsListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  getState(): TtsState {
    return {
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      rate: this.rate,
      pitch: this.pitch,
      volume: this.volume,
      autoAdvance: this.autoAdvance,
      highlightSpeech: this.highlightSpeech,
      currentSentenceIndex: this.currentIndex,
      currentCharIndex: this.currentCharIndex,
      currentCharLength: this.currentCharLength,
      totalSentences: this.sentences.length,
      currentText: this.sentences[this.currentIndex] || '',
      availableVoices: this.availableVoices,
      networkRequiredByVoice: this.networkRequiredByVoice,
      selectedVoiceIdentifier: this.selectedVoiceIdentifier,
      sleepTimerMode: this.sleepTimerMode,
      sleepTimerEndsAt: this.sleepTimerEndsAt,
    };
  }

  /**
   * Loads clean plain text or chapter content and splits it into sentences.
   */
  loadText(content: string, startIndex = 0) {
    this.stop();

    // Strip scripts, styles and unsafe elements via security sanitizer
    let text = sanitizeHtml(content);
    let prev = '';
    while (text !== prev) {
      prev = text;
      text = text.replace(/<[^>]*>/g, ' ');
    }

    const cleanText = text
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();

    // Split on sentence boundaries (period, question mark, exclamation, or newline)
    const rawSentences = cleanText.split(/(?<=[.?!])\s+/);
    this.sentences = rawSentences.filter((s) => s.trim().length > 0);
    this.currentIndex = Math.min(Math.max(0, startIndex), this.sentences.length - 1);
    this.currentCharIndex = 0;
    this.currentCharLength = 0;
    this.notify();
  }

  async play() {
    if (this.sentences.length === 0) return;

    if (this.isPaused) {
      this.isPaused = false;
      this.isPlaying = true;
      this.speakCurrent();
      return;
    }

    this.isPlaying = true;
    this.isPaused = false;
    this.speakCurrent();
  }

  private speakCurrent() {
    if (!this.isPlaying || this.currentIndex >= this.sentences.length) {
      this.stop();
      return;
    }

    const textToSpeak = this.sentences[this.currentIndex];
    if (!textToSpeak || textToSpeak.trim().length === 0) {
      this.next();
      return;
    }

    this.currentCharIndex = 0;
    this.currentCharLength = 0;
    const version = ++this.utteranceVersion;
    this.notify();

    Speech.speak(textToSpeak, {
      rate: this.rate,
      pitch: this.pitch,
      volume: this.volume,
      voice: this.selectedVoiceIdentifier,
      onBoundary: (event: { charIndex: number; charLength: number }) => {
        if (version !== this.utteranceVersion || !this.isPlaying || this.isPaused) return;
        if (this.checkSleepTimerExpired()) return;
        this.currentCharIndex = Math.max(0, event.charIndex);
        this.currentCharLength = Math.max(0, event.charLength);
        this.notify();
      },
      onDone: () => {
        if (version !== this.utteranceVersion) return;
        if (this.checkSleepTimerExpired()) return;
        if (this.isPlaying && !this.isPaused) {
          if (this.currentIndex < this.sentences.length - 1) {
            this.currentIndex++;
            this.speakCurrent();
          } else if (this.sleepTimerMode === 'end_of_chapter') {
            this.clearSleepTimerHandle();
            this.sleepTimerMode = 'off';
            this.sleepTimerEndsAt = null;
            this.sleepExpireHandler?.();
            this.stop();
          } else if (this.autoAdvance && this.autoAdvanceHandler?.()) {
            this.currentCharIndex = 0;
            this.currentCharLength = 0;
            this.notify();
          } else {
            this.stop();
          }
        }
      },
      onStopped: () => {
        // Paused or stopped
      },
      onError: (err) => {
        if (version !== this.utteranceVersion) return;
        logger.warn(TAG, 'TTS speak error', err);
        if (this.isPlaying && !this.isPaused) {
          this.next();
        }
      },
    });
  }

  pause() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.isPaused = true;
    this.utteranceVersion++;
    Speech.stop();
    this.notify();
  }

  stop() {
    this.utteranceVersion++;
    this.isPlaying = false;
    this.isPaused = false;
    Speech.stop();
    this.notify();
  }

  next() {
    this.utteranceVersion++;
    if (this.currentIndex < this.sentences.length - 1) {
      Speech.stop();
      this.currentIndex++;
      if (this.isPlaying) {
        this.speakCurrent();
      } else {
        this.notify();
      }
    } else {
      this.stop();
    }
  }

  previous() {
    this.utteranceVersion++;
    if (this.currentIndex > 0) {
      Speech.stop();
      this.currentIndex--;
      if (this.isPlaying) {
        this.speakCurrent();
      } else {
        this.notify();
      }
    }
  }

  setRate(newRate: number) {
    this.rate = Math.max(0.5, Math.min(2.5, newRate));
    if (this.isPlaying) {
      Speech.stop();
      this.speakCurrent();
    } else {
      this.notify();
    }
  }

  setPitch(newPitch: number) {
    this.pitch = Math.max(0.5, Math.min(2.0, newPitch));
    if (this.isPlaying) {
      Speech.stop();
      this.speakCurrent();
    } else {
      this.notify();
    }
  }

  setVolume(newVolume: number) {
    this.volume = Math.max(0, Math.min(1, newVolume));
    if (this.isPlaying) {
      Speech.stop();
      this.speakCurrent();
    } else {
      this.notify();
    }
  }

  setAutoAdvance(enabled: boolean) {
    this.autoAdvance = Boolean(enabled);
    this.notify();
    void getBookRepository().setPreference(AUTO_ADVANCE_PREFERENCE_KEY, this.autoAdvance).catch((err) => {
      logger.warn(TAG, 'Could not save auto-advance preference', err);
    });
  }

  setAutoAdvanceHandler(handler?: () => boolean) {
    this.autoAdvanceHandler = handler;
  }

  setHighlightSpeech(enabled: boolean) {
    this.highlightSpeech = Boolean(enabled);
    this.notify();
    void getBookRepository().setPreference(HIGHLIGHT_PREFERENCE_KEY, this.highlightSpeech).catch((err) => {
      logger.warn(TAG, 'Could not save speech highlighting preference', err);
    });
  }

  setVoice(voiceId?: string) {
    this.selectedVoiceIdentifier = voiceId;
    void this.saveVoiceSelection();
    if (this.isPlaying) {
      Speech.stop();
      this.speakCurrent();
    } else {
      this.notify();
    }
  }

  jumpToSentence(index: number) {
    this.utteranceVersion++;
    Speech.stop();
    this.currentIndex = Math.max(0, Math.min(index, this.sentences.length - 1));
    if (this.isPlaying) {
      this.speakCurrent();
    } else {
      this.notify();
    }
  }

  private clearSleepTimerHandle() {
    if (this.sleepTimeoutHandle !== null) {
      clearTimeout(this.sleepTimeoutHandle);
      this.sleepTimeoutHandle = null;
    }
  }

  setSleepExpireHandler(handler?: () => void) {
    this.sleepExpireHandler = handler;
  }

  setSleepTimerMinutes(minutes: number | null) {
    this.clearSleepTimerHandle();
    if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) {
      this.sleepTimerMode = 'off';
      this.sleepTimerEndsAt = null;
      this.notify();
      return;
    }
    const clampedMs = Math.round(minutes * 60_000);
    this.sleepTimerMode = 'timed';
    this.sleepTimerEndsAt = Date.now() + clampedMs;
    this.sleepTimeoutHandle = setTimeout(() => {
      this.checkSleepTimerExpired();
    }, clampedMs);
    this.notify();
  }

  setSleepTimerEndOfChapter() {
    this.clearSleepTimerHandle();
    this.sleepTimerMode = 'end_of_chapter';
    this.sleepTimerEndsAt = null;
    this.notify();
  }

  clearSleepTimer() {
    this.clearSleepTimerHandle();
    this.sleepTimerMode = 'off';
    this.sleepTimerEndsAt = null;
    this.notify();
  }

  checkSleepTimerExpired(now: number = Date.now()): boolean {
    if (this.sleepTimerMode !== 'timed' || this.sleepTimerEndsAt === null) {
      return false;
    }
    if (now < this.sleepTimerEndsAt) {
      return false;
    }
    this.clearSleepTimerHandle();
    this.sleepTimerMode = 'off';
    this.sleepTimerEndsAt = null;
    this.sleepExpireHandler?.();
    this.stop();
    return true;
  }
}

export const ttsService = TtsService.getInstance();
