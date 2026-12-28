import { View, Text, Image, ScrollView, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useThemeContext } from '@/theme/ThemeContext';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import { ScrollEdgeFade } from '@/components/ScrollEdgeFade';
import { openExternalUrl } from '@/utils/externalLinks';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useScrollShadow } from '@/hooks/useScrollShadow';

export default function AboutScreen() {
  const { colors } = useThemeContext();
  const router = useRouter();
  const layout = useResponsiveLayout();
  const { isScrolling, scrollProps } = useScrollShadow();
  const openExternal = (url: string) => openExternalUrl(url);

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

      <View style={styles.scrollViewport}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, layout.pageContainerStyle]}
          showsVerticalScrollIndicator={false}
          fadingEdgeLength={isScrolling ? { start: 16, end: 20 } : 0}
          {...scrollProps}
        >
          <View style={styles.header}>
            <Image source={require('../../assets/icon.png')} style={styles.logoIcon} />
            <Text style={[styles.wordmark, { color: colors.text }]}>Lirune Reader</Text>
          <Text style={[styles.tagline, { color: colors.textSecondary }]}>A beautiful home for your books.</Text>
          <View style={[styles.versionBadge, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.versionText, { color: colors.textSecondary }]}>Version {Platform.OS === 'ios' ? '5.1.0' : (Constants.expoConfig?.version ?? '5.1.4')} ({Platform.OS === 'ios' ? 'iOS' : 'Android'})</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>About Lirune Reader</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginBottom: 0 }]}>
            Lirune Reader is a calm, offline-first reading space built by Lirune Dev for long-form books, comics, PDFs, and everyday documents—without accounts, tracking, or distractions.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>What you can do</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>• Read supported ebooks, PDFs, comics, spreadsheets, and documents in one personal library.</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>• Browse ZIP, RAR, and 7z archives as folders and open books without full extraction.</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>• Customize themes, typefaces, spacing, margins, and continuous reading comfort.</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>• Navigate chapters, search supported documents, and preserve reading progress and annotations.</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginBottom: 0 }]}>• Add local visual image signatures onto a separate PDF copy while keeping the original intact.</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Designed for reading</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginBottom: 0 }]}>
            All library metadata, books, reading statistics, highlights, and notes remain offline on your device, with zero network permissions in release builds and full local backup/restore.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Supported platforms</Text>
          <View style={styles.platformRow}>
            <View style={[styles.platformChip, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.platformChipText, { color: colors.text }]}>Windows 10 / 11</Text>
            </View>
            <View style={[styles.platformChip, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.platformChipText, { color: colors.text }]}>Android 7.0+</Text>
            </View>
          </View>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginTop: 8, marginBottom: 0 }]}>
            Built for Windows desktop reading workflows and Android phones and tablets.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Details &amp; Useful Links</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Created by Vasanth Gajavelly</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Licence: GNU General Public License v3.0 (GPL-3.0)</Text>
          <View style={styles.linksList}>
            <TouchableOpacity style={[styles.linkRow, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]} onPress={() => { void openExternal('https://lirune-reader.web.app'); }} accessibilityRole="link" accessibilityLabel="Open Lirune Dev website">
              <Text style={[styles.linkText, { color: colors.accent }]}>Lirune Dev Website ↗</Text>
              <Text style={[styles.linkSub, { color: colors.textMuted }]}>Official home &amp; downloads</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.linkRow, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]} onPress={() => { void openExternal('https://github.com/vasanthgajavelly5-sys/Lirune'); }} accessibilityRole="link" accessibilityLabel="Open GitHub repository">
              <Text style={[styles.linkText, { color: colors.accent }]}>GitHub Repository ↗</Text>
              <Text style={[styles.linkSub, { color: colors.textMuted }]}>Source code &amp; Android releases</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.linkRow, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]} onPress={() => { void openExternal('https://lirune-reader.web.app/changelog'); }} accessibilityRole="link" accessibilityLabel="Open release notes">
              <Text style={[styles.linkText, { color: colors.accent }]}>Release Notes &amp; Changelog ↗</Text>
              <Text style={[styles.linkSub, { color: colors.textMuted }]}>Version history &amp; updates</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.linkRow, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]} onPress={() => { void openExternal('https://lirune-reader.web.app/licenses'); }} accessibilityRole="link" accessibilityLabel="Open third-party licences">
              <Text style={[styles.linkText, { color: colors.accent }]}>Open-Source Licences ↗</Text>
              <Text style={[styles.linkSub, { color: colors.textMuted }]}>Third-party notices &amp; GPL-3.0</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
            onPress={() => { void openExternal('https://buymeacoffee.com/vasanthgajavelly'); }}
            activeOpacity={0.8}
            accessibilityRole="link"
            accessibilityLabel="Buy Me a Coffee"
          >
            <Ionicons name="cafe-outline" size={18} color={colors.accentForeground} style={{ marginRight: 6 }} />
            <Text style={[styles.coffeeButtonText, { color: colors.accentForeground }]}>Buy Me a Coffee</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
            onPress={() => { void openExternal('https://lirune-reader.web.app/privacy'); }}
            activeOpacity={0.8}
            accessibilityRole="link"
            accessibilityLabel="Open privacy policy"
          >
            <Ionicons name="shield-checkmark-outline" size={17} color={colors.accent} style={{ marginRight: 6 }} />
            <Text style={[styles.coffeeButtonText, { color: colors.text }]}>Privacy Policy</Text>
          </TouchableOpacity>
        </View>
        </ScrollView>
        <ScrollEdgeFade edge="top" color={colors.background} height={16} visible={isScrolling} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topBarTitle: { fontSize: 20, fontWeight: '700' },
  backButton: { padding: 6 },
  scrollViewport: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 48 },
  header: { alignItems: 'center', marginTop: 12, marginBottom: 20 },
  logoIcon: { width: 72, height: 72, borderRadius: 18, marginBottom: 14 },
  wordmark: { fontSize: 26, fontWeight: '800', marginBottom: 4 },
  tagline: { fontSize: 14, marginBottom: 14 },
  versionBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, borderWidth: 1 },
  versionText: { fontSize: 12, fontWeight: '600' },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  bodyText: { fontSize: 13, lineHeight: 20, marginBottom: 8 },
  linkText: { fontSize: 13.5, lineHeight: 19, fontWeight: '700' },
  linkSub: { fontSize: 11.5, marginTop: 2 },
  platformRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  platformChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  platformChipText: { fontSize: 12, fontWeight: '600' },
  linksList: { gap: 8, marginTop: 6 },
  linkRow: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  coffeeButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
