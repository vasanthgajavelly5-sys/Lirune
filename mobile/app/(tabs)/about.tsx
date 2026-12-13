import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Linking, Alert, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useThemeContext } from '@/theme/ThemeContext';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';

export default function AboutScreen() {
  const { colors, scheme } = useThemeContext();
  const isDark = scheme === 'dark';
  const router = useRouter();
  const openExternal = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) throw new Error('No browser is available');
      await Linking.openURL(url);
    } catch {
      Alert.alert('Could not open link', 'Please open lirune-reader.web.app in your browser.');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.topBarLeft}>
          <LiruneNavButton />
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topBarTitle, { color: colors.text }]}>About</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={[styles.logoOrb, { backgroundColor: isDark ? 'rgba(238,236,248,0.08)' : 'rgba(76,70,102,0.08)', borderColor: colors.borderSubtle }]}>
            <Ionicons name="book" size={40} color={colors.accent} />
          </View>
          <Text style={[styles.wordmark, { color: colors.text }]}>Lirune Reader</Text>
          <Text style={[styles.tagline, { color: colors.textSecondary }]}>A beautiful home for your books.</Text>
          <View style={[styles.versionBadge, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.versionText, { color: colors.textSecondary }]}>Version {Platform.OS === 'ios' ? '5.1.0' : (Constants.expoConfig?.version ?? '5.1.1')} ({Platform.OS === 'ios' ? 'iOS' : 'Android'})</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Details</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Created by Vasanth Gajavelly</Text>
          <TouchableOpacity onPress={() => { void openExternal('https://lirune-reader.web.app'); }} accessibilityRole="link" accessibilityLabel="Open Lirune website">
            <Text style={[styles.linkText, { color: colors.accent }]}>Website: lirune-reader.web.app</Text>
          </TouchableOpacity>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginTop: 10 }]}>Your books, reading progress and annotations stay on your device.</Text>
          <TouchableOpacity onPress={() => { void openExternal('https://lirune-reader.web.app/privacy'); }} accessibilityRole="link" accessibilityLabel="Open privacy policy">
            <Text style={[styles.linkText, { color: colors.accent }]}>Privacy Policy</Text>
          </TouchableOpacity>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginTop: 10, marginBottom: 0 }]}>
            Licence: GNU General Public License v3.0 (GPL-3.0).
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.coffeeButton, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
          onPress={() => { void openExternal('https://buymeacoffee.com/vasanthgajavelly'); }}
          activeOpacity={0.8}
          accessibilityRole="link"
          accessibilityLabel="Buy Me a Coffee"
        >
          <Ionicons name="cafe-outline" size={18} color={colors.accent} style={{ marginRight: 8 }} />
          <Text style={[styles.coffeeButtonText, { color: colors.text }]}>Buy Me a Coffee</Text>
          <Ionicons name="open-outline" size={15} color={colors.textSecondary} style={{ marginLeft: 8 }} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topBarTitle: { fontSize: 20, fontWeight: '700' },
  backButton: { padding: 6 },
  scrollContent: { padding: 16, paddingBottom: 48 },
  header: { alignItems: 'center', marginTop: 12, marginBottom: 20 },
  logoOrb: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  wordmark: { fontSize: 26, fontWeight: '800', marginBottom: 4 },
  tagline: { fontSize: 14, marginBottom: 14 },
  versionBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, borderWidth: 1 },
  versionText: { fontSize: 12, fontWeight: '600' },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  bodyText: { fontSize: 13, lineHeight: 20, marginBottom: 8 },
  linkText: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  coffeeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
  },
  coffeeButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
