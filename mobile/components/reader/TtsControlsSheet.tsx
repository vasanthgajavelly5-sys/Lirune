/**
 * Lirune Reader Mobile — Offline TTS Reader Controls Sheet
 * Floating player bar and bottom drawer for listening to books offline.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatSleepCountdown, ttsService, TtsState } from '@/services/tts/TtsService';
import { READER_THEMES, isDarkReaderTheme } from '@/theme/Colors';
import { useThemeContext } from '@/theme/ThemeContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

interface TtsControlsSheetProps {
  visible: boolean;
  themeName: string;
  bookTitle: string;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5, 2.0];
const SLEEP_PRESET_MINUTES = [10, 15, 30, 45, 60];

export function TtsControlsSheet({
  visible,
  themeName,
  bookTitle,
  onClose,
}: TtsControlsSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useThemeContext();
  const layout = useResponsiveLayout();
  const palette = READER_THEMES[themeName] || READER_THEMES.neutral;
  const isDark = isDarkReaderTheme(themeName);

  const [ttsState, setTtsState] = useState<TtsState>(ttsService.getState());
  const [showVoicePicker, setShowVoicePicker] = useState(false);
  const [sleepRemainingMs, setSleepRemainingMs] = useState<number>(0);

  useEffect(() => {
    ttsService.hydrateVoiceSelection();
    ttsService.queryAvailableVoices();
    const unsubscribe = ttsService.subscribe((state) => {
      setTtsState(state);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (ttsState.sleepTimerMode !== 'timed' || ttsState.sleepTimerEndsAt === null) {
      setSleepRemainingMs(0);
      return;
    }
    const updateRemaining = () => {
      const endsAt = ttsState.sleepTimerEndsAt;
      if (endsAt === null) return;
      const remaining = Math.max(0, endsAt - Date.now());
      setSleepRemainingMs(remaining);
      if (remaining <= 0) {
        ttsService.checkSleepTimerExpired(Date.now());
      }
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [ttsState.sleepTimerMode, ttsState.sleepTimerEndsAt]);

  if (!visible) return null;

  return (
    <View
      style={[
        styles.container,
        layout.sheetContainerStyle,
        {
          backgroundColor: palette.surface,
          borderTopColor: palette.border || 'rgba(128,128,128,0.2)',
          paddingBottom: Math.max(insets.bottom, 12),
        },
      ]}
    >
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.titleArea}>
          <View style={styles.speakingBadge}>
            <Ionicons name="volume-high" size={14} color={palette.link} style={{ marginRight: 4 }} />
            <Text style={[styles.speakingText, { color: palette.link }]}>Device TTS</Text>
          </View>
          <Text style={[styles.bookTitle, { color: palette.text }]} numberOfLines={1}>
            {bookTitle}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => {
            ttsService.stop();
            onClose();
          }}
          style={styles.closeBtn}
          accessibilityLabel="Close TTS player"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="close" size={22} color={palette.muted} />
        </TouchableOpacity>
      </View>

      {/* Current Sentence Excerpt */}
      <View style={[styles.excerptBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }]}>
        <Text
          style={[styles.excerptText, { color: palette.text }]}
          numberOfLines={3}
          accessibilityLabel={ttsState.currentText || 'No readable text loaded.'}
        >
          {ttsState.currentText && ttsState.highlightSpeech
            ? <>
                {ttsState.currentText.slice(0, ttsState.currentCharIndex)}
                <Text style={{ backgroundColor: palette.link, color: isDark ? colors.background : '#FFFFFF', fontWeight: '800' }}>
                  {ttsState.currentText.slice(ttsState.currentCharIndex, ttsState.currentCharIndex + ttsState.currentCharLength)}
                </Text>
                {ttsState.currentText.slice(ttsState.currentCharIndex + ttsState.currentCharLength)}
              </>
            : ttsState.currentText || 'No readable text loaded.'}
        </Text>
        <Text style={[styles.counterText, { color: palette.muted }]}>
          {ttsState.totalSentences > 0
            ? `${ttsState.currentSentenceIndex + 1} of ${ttsState.totalSentences}`
            : '0 / 0'}
        </Text>
      </View>

      {/* Playback Controls */}
      <View style={styles.controlsRow}>
        <TouchableOpacity
          onPress={() => ttsService.previous()}
          style={styles.navButton}
          disabled={ttsState.currentSentenceIndex <= 0}
        >
          <Ionicons
            name="play-back"
            size={22}
            color={ttsState.currentSentenceIndex > 0 ? palette.text : palette.muted}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            if (ttsState.isPlaying) {
              ttsService.pause();
            } else {
              ttsService.play();
            }
          }}
          style={[styles.playButton, { backgroundColor: palette.link || colors.accent }]}
          activeOpacity={0.85}
        >
          <Ionicons
            name={ttsState.isPlaying ? 'pause' : 'play'}
            size={28}
            color={isDark ? colors.background : '#FFFFFF'}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => ttsService.next()}
          style={styles.navButton}
          disabled={ttsState.currentSentenceIndex >= ttsState.totalSentences - 1}
        >
          <Ionicons
            name="play-forward"
            size={22}
            color={ttsState.currentSentenceIndex < ttsState.totalSentences - 1 ? palette.text : palette.muted}
          />
        </TouchableOpacity>
      </View>

      {/* Speed & Voice Options */}
      <View style={styles.optionsRow}>
        {/* Speed Chips */}
        <View style={styles.speedGroup}>
          <Text style={[styles.optionLabel, { color: palette.muted }]}>Speed:</Text>
          {SPEED_OPTIONS.map((spd) => {
            const isSelected = Math.abs(ttsState.rate - spd) < 0.05;
            return (
              <TouchableOpacity
                key={spd}
                style={[
                  styles.speedChip,
                  {
                    backgroundColor: isSelected ? palette.link : isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                  },
                ]}
                onPress={() => ttsService.setRate(spd)}
              >
                <Text
                  style={[
                    styles.speedChipText,
                    { color: isSelected ? (isDark ? colors.background : '#FFFFFF') : palette.text },
                  ]}
                >
                  {spd}x
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Voice Selector */}
        <TouchableOpacity
          style={[styles.voiceBtn, { borderColor: palette.border || 'rgba(128,128,128,0.2)' }]}
          onPress={() => {
            ttsService.queryAvailableVoices();
            setShowVoicePicker(true);
          }}
        >
          <Ionicons name="mic-outline" size={14} color={palette.text} style={{ marginRight: 4 }} />
          <Text style={[styles.voiceBtnText, { color: palette.text }]} numberOfLines={1}>
            {ttsState.availableVoices.length > 0 ? 'Voice' : 'Voice (System)'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.voiceTuningRow}>
        <Text style={[styles.optionLabel, { color: palette.muted }]}>Pitch</Text>
        <TouchableOpacity
          hitSlop={8}
          style={[styles.tuningButton, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
          onPress={() => ttsService.setPitch(ttsState.pitch - 0.1)}
          accessibilityLabel="Decrease voice pitch"
        >
          <Ionicons name="remove" size={16} color={palette.text} />
        </TouchableOpacity>
        <Text style={[styles.tuningValue, { color: palette.text }]}>{ttsState.pitch.toFixed(1)}</Text>
        <TouchableOpacity
          hitSlop={8}
          style={[styles.tuningButton, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
          onPress={() => ttsService.setPitch(ttsState.pitch + 0.1)}
          accessibilityLabel="Increase voice pitch"
        >
          <Ionicons name="add" size={16} color={palette.text} />
        </TouchableOpacity>
        <Text style={[styles.optionLabel, { color: palette.muted, marginLeft: 12 }]}>Volume</Text>
        <TouchableOpacity
          hitSlop={8}
          style={[styles.tuningButton, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
          onPress={() => ttsService.setVolume(ttsState.volume - 0.1)}
          accessibilityLabel="Decrease speech volume"
        >
          <Ionicons name="remove" size={16} color={palette.text} />
        </TouchableOpacity>
        <Text style={[styles.tuningValue, { color: palette.text }]}>{Math.round(ttsState.volume * 100)}%</Text>
        <TouchableOpacity
          hitSlop={8}
          style={[styles.tuningButton, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
          onPress={() => ttsService.setVolume(ttsState.volume + 0.1)}
          accessibilityLabel="Increase speech volume"
        >
          <Ionicons name="add" size={16} color={palette.text} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 10 }}
        onPress={() => ttsService.setHighlightSpeech(!ttsState.highlightSpeech)}
        accessibilityRole="switch"
        accessibilityState={{ checked: ttsState.highlightSpeech }}
      >
        <Ionicons name={ttsState.highlightSpeech ? 'checkbox' : 'square-outline'} size={18} color={ttsState.highlightSpeech ? palette.link : palette.muted} />
        <Text style={{ color: palette.text, fontSize: 12 }}>Highlight the spoken word</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 8 }}
        onPress={() => ttsService.setAutoAdvance(!ttsState.autoAdvance)}
        accessibilityRole="switch"
        accessibilityState={{ checked: ttsState.autoAdvance }}
      >
        <Ionicons name={ttsState.autoAdvance ? 'checkbox' : 'square-outline'} size={18} color={ttsState.autoAdvance ? palette.link : palette.muted} />
        <Text style={{ color: palette.text, fontSize: 12 }}>Continue into the next EPUB chapter</Text>
      </TouchableOpacity>

      {/* Sleep Timer */}
      <View style={styles.sleepTimerSection}>
        <View style={styles.sleepHeaderRow}>
          <View style={styles.sleepTitleRow}>
            <Ionicons name="moon-outline" size={14} color={palette.muted} />
            <Text style={[styles.optionLabel, { color: palette.muted }]}>Sleep Timer</Text>
          </View>
          {ttsState.sleepTimerMode !== 'off' ? (
            <View style={styles.sleepCountdownRow}>
              <Text style={[styles.sleepCountdownText, { color: palette.link }]}>
                {ttsState.sleepTimerMode === 'end_of_chapter'
                  ? 'End of chapter'
                  : formatSleepCountdown(sleepRemainingMs)}
              </Text>
              <TouchableOpacity
                onPress={() => ttsService.clearSleepTimer()}
                accessibilityRole="button"
                accessibilityLabel="Cancel sleep timer"
                style={[styles.sleepCancelBtn, { borderColor: palette.border || 'rgba(128,128,128,0.25)' }]}
              >
                <Text style={[styles.sleepCancelText, { color: palette.text }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sleepChipsRow}>
          <TouchableOpacity
            style={[
              styles.speedChip,
              {
                backgroundColor:
                  ttsState.sleepTimerMode === 'off'
                    ? palette.link
                    : isDark
                    ? 'rgba(255,255,255,0.08)'
                    : 'rgba(0,0,0,0.06)',
              },
            ]}
            onPress={() => ttsService.clearSleepTimer()}
          >
            <Text
              style={[
                styles.speedChipText,
                { color: ttsState.sleepTimerMode === 'off' ? (isDark ? colors.background : '#FFFFFF') : palette.text },
              ]}
            >
              Off
            </Text>
          </TouchableOpacity>
          {SLEEP_PRESET_MINUTES.map((mins) => (
            <TouchableOpacity
              key={mins}
              style={[
                styles.speedChip,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                },
              ]}
              onPress={() => ttsService.setSleepTimerMinutes(mins)}
            >
              <Text style={[styles.speedChipText, { color: palette.text }]}>{mins}m</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[
              styles.speedChip,
              {
                backgroundColor:
                  ttsState.sleepTimerMode === 'end_of_chapter'
                    ? palette.link
                    : isDark
                    ? 'rgba(255,255,255,0.08)'
                    : 'rgba(0,0,0,0.06)',
              },
            ]}
            onPress={() => ttsService.setSleepTimerEndOfChapter()}
          >
            <Text
              style={[
                styles.speedChipText,
                {
                  color:
                    ttsState.sleepTimerMode === 'end_of_chapter'
                      ? (isDark ? colors.background : '#FFFFFF')
                      : palette.text,
                },
              ]}
            >
              End of chapter
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Voice Selection Modal */}
      <Modal visible={showVoicePicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.voiceModalContent, layout.sheetContainerStyle, { backgroundColor: palette.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Select Local Voice</Text>
              <TouchableOpacity onPress={() => setShowVoicePicker(false)}>
                <Ionicons name="close" size={24} color={palette.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {/* Default System Voice option */}
              <TouchableOpacity
                style={[
                  styles.voiceItem,
                  {
                    backgroundColor: !ttsState.selectedVoiceIdentifier
                      ? (isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)')
                      : 'transparent',
                  },
                ]}
                onPress={() => {
                  ttsService.setVoice(undefined);
                  setShowVoicePicker(false);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.voiceName, { color: palette.text }]}>System Default Voice</Text>
                  <Text style={[styles.voiceLang, { color: palette.muted }]}>Device native TTS</Text>
                </View>
                {!ttsState.selectedVoiceIdentifier && (
                  <Ionicons name="checkmark" size={18} color={palette.link} />
                )}
              </TouchableOpacity>

              {ttsState.availableVoices.map((voice) => {
                const isSelected = voice.identifier === ttsState.selectedVoiceIdentifier;
                return (
                  <TouchableOpacity
                    key={voice.identifier}
                    style={[
                      styles.voiceItem,
                      {
                        backgroundColor: isSelected ? (isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)') : 'transparent',
                      },
                    ]}
                    onPress={() => {
                      ttsService.setVoice(voice.identifier);
                      setShowVoicePicker(false);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.voiceName, { color: palette.text }]}>{voice.name}</Text>
                      <Text style={[styles.voiceLang, { color: palette.muted }]}>
                        {voice.language} · {ttsState.networkRequiredByVoice[voice.identifier] === false
                          ? 'On-device'
                          : ttsState.networkRequiredByVoice[voice.identifier] === true
                          ? 'Requires network'
                          : 'Network status unavailable'}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark" size={18} color={palette.link} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 150,
    borderTopWidth: 1,
    paddingTop: 12,
    paddingHorizontal: 16,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  titleArea: {
    flex: 1,
    marginRight: 8,
  },
  speakingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  speakingText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  bookTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  closeBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  excerptBox: {
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  excerptText: {
    fontSize: 13,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  counterText: {
    fontSize: 11,
    marginTop: 4,
    textAlign: 'right',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    marginVertical: 4,
  },
  navButton: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.2)',
  },
  voiceTuningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 10,
  },
  tuningButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tuningValue: {
    minWidth: 32,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  speedGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optionLabel: {
    fontSize: 11,
    marginRight: 2,
  },
  speedChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  speedChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  voiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  voiceBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  voiceModalContent: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  voiceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  voiceName: {
    fontSize: 14,
    fontWeight: '600',
  },
  voiceLang: {
    fontSize: 12,
    marginTop: 2,
  },
  sleepTimerSection: {
    marginTop: 12,
    gap: 8,
  },
  sleepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sleepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sleepCountdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sleepCountdownText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  sleepCancelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  sleepCancelText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  sleepChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
