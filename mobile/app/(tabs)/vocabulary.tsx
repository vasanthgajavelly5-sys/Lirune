import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import { useThemeContext } from '@/theme/ThemeContext';
import { DictionaryService, SavedWord } from '@/services/dictionary/DictionaryService';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

export default function VocabularyScreen() {
  const { colors } = useThemeContext();
  const layout = useResponsiveLayout();
  const [words, setWords] = useState<SavedWord[]>([]);
  const [query, setQuery] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  const loadWords = useCallback(async () => {
    setWords(await DictionaryService.getSavedWords());
  }, []);
  useFocusEffect(useCallback(() => { void loadWords(); }, [loadWords]));

  const filteredWords = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? words.filter((item) => `${item.word} ${item.definition} ${item.bookTitle || ''}`.toLocaleLowerCase().includes(term)) : words;
  }, [query, words]);

  const deleteWord = async (id: string) => {
    await DictionaryService.deleteSavedWord(id);
    await loadWords();
    setCardIndex((index) => Math.max(0, Math.min(index, words.length - 2)));
  };

  const activeCard = words.length ? words[cardIndex % words.length] : null;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.headerStart}>
          <LiruneNavButton />
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Vocabulary</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{words.length} saved {words.length === 1 ? 'word' : 'words'}</Text>
          </View>
        </View>
        {words.length > 0 && (
          <TouchableOpacity
            style={[styles.reviewButton, { backgroundColor: colors.accent }]}
            onPress={() => { setReviewing((value) => !value); setShowAnswer(false); }}
          >
            <Ionicons name={reviewing ? 'close' : 'albums-outline'} size={16} color={colors.accentForeground} />
            <Text style={{ color: colors.accentForeground, fontWeight: '700', fontSize: 12 }}>{reviewing ? 'End review' : 'Review'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {reviewing && activeCard ? (
        <View style={[styles.reviewArea, layout.pageContainerStyle]}>
          <Text style={[styles.reviewProgress, { color: colors.textSecondary }]}>{cardIndex + 1} of {words.length}</Text>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setShowAnswer((value) => !value)}
            style={[styles.flashcard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
          >
            <Text style={[styles.cardWord, { color: colors.text }]}>{activeCard.word}</Text>
            <Text style={[styles.cardDefinition, { color: colors.textSecondary }]}>
              {showAnswer ? activeCard.definition : 'Tap to reveal the definition'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.nextButton, { backgroundColor: colors.accent }]}
            onPress={() => { setCardIndex((index) => (index + 1) % words.length); setShowAnswer(false); }}
          >
            <Text style={{ color: colors.accentForeground, fontWeight: '700' }}>Next word</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.accentForeground} />
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
            <Ionicons name="search-outline" size={17} color={colors.textMuted} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search saved words" placeholderTextColor={colors.textMuted} style={[styles.searchInput, { color: colors.text }]} />
          </View>
          <FlatList
            data={filteredWords}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.wordList, layout.pageContainerStyle]}
            ListEmptyComponent={<Text style={[styles.empty, { color: colors.textSecondary }]}>{words.length ? 'No saved words match your search.' : 'Words you save from the reader will appear here.'}</Text>}
            renderItem={({ item }) => (
              <View style={[styles.wordCard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
                <View style={styles.wordCardTop}>
                  <Text style={[styles.wordTitle, { color: colors.text }]}>{item.word}</Text>
                  <TouchableOpacity onPress={() => void deleteWord(item.id)} accessibilityLabel={`Remove ${item.word}`}>
                    <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
                <Text style={[styles.definition, { color: colors.textSecondary }]}>{item.definition}</Text>
                {item.bookTitle ? <Text style={[styles.context, { color: colors.textMuted }]}>{item.bookTitle}{item.context ? ` · “${item.context}”` : ''}</Text> : null}
              </View>
            )}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 66, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerStart: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 19, fontWeight: '700' },
  subtitle: { marginTop: 2, fontSize: 12 },
  reviewButton: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchBox: { margin: 16, minHeight: 42, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 14 },
  wordList: { paddingHorizontal: 16, paddingBottom: 36, gap: 10 },
  wordCard: { padding: 14, borderRadius: 14, borderWidth: 1 },
  wordCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  wordTitle: { fontSize: 17, fontWeight: '700' },
  definition: { marginTop: 8, lineHeight: 21, fontSize: 14 },
  context: { marginTop: 8, fontSize: 12 },
  empty: { padding: 28, textAlign: 'center', lineHeight: 21 },
  reviewArea: { flex: 1, padding: 20, justifyContent: 'center', gap: 14 },
  reviewProgress: { textAlign: 'center', fontSize: 13 },
  flashcard: { minHeight: 240, borderWidth: 1, borderRadius: 22, padding: 24, justifyContent: 'center', alignItems: 'center', gap: 18 },
  cardWord: { fontSize: 30, fontWeight: '700', textAlign: 'center' },
  cardDefinition: { fontSize: 16, lineHeight: 25, textAlign: 'center' },
  nextButton: { alignSelf: 'center', minHeight: 44, paddingHorizontal: 18, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
