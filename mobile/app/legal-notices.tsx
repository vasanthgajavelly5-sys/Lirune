import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useThemeContext } from '@/theme/ThemeContext';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import {
  MOBILE_THIRD_PARTY_COMPONENTS,
  FULL_LICENSE_DOCUMENTS,
} from '@/services/compliance/thirdPartyNotices';

export default function LegalNoticesScreen() {
  const { colors } = useThemeContext();
  const router = useRouter();
  const [expandedId, setExpandedId] = useState<string | null>('gpl-3.0');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.topBarLeft}>
          <LiruneNavButton />
          <TouchableOpacity
            testID="legal-notices-back-btn"
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back to About"
          >
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topBarTitle, { color: colors.text }]}>Third-Party Legal Notices</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Open-Source & Asset Attribution</Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary }]}>
            Lirune Reader ({Platform.OS === 'ios' ? 'iOS / iPadOS' : 'Android'}) is free, offline open-source software released under the GNU General Public License v3.0 (GPL-3.0-only). Full license texts and notices are bundled offline below.
          </Text>
          <Text style={[styles.bodyText, { color: colors.textSecondary, marginBottom: 0 }]}>
            Dual-licensed JSZip (3.10.2) is redistributed under its MIT license prong. No network access or telemetry is required to inspect these notices.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Distributed Components</Text>
          {MOBILE_THIRD_PARTY_COMPONENTS.map((item) => (
            <View
              key={item.name}
              style={[styles.componentRow, { borderBottomColor: colors.borderSubtle }]}
            >
              <View style={styles.componentHeader}>
                <Text style={[styles.componentName, { color: colors.text }]}>{item.name}</Text>
                <Text style={[styles.licenseBadge, { color: colors.accent, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}>
                  {item.license}
                </Text>
              </View>
              <Text style={[styles.componentMeta, { color: colors.textSecondary }]}>
                Version {item.version} · {item.scope}
              </Text>
            </View>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Complete License Texts</Text>
          {FULL_LICENSE_DOCUMENTS.map((doc) => {
            const isExpanded = expandedId === doc.id;
            return (
              <View
                key={doc.id}
                style={[styles.licenseAccordion, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}
              >
                <TouchableOpacity
                  testID={`license-toggle-${doc.id}`}
                  style={styles.licenseHeader}
                  onPress={() => setExpandedId(isExpanded ? null : doc.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${doc.title} (${doc.license})`}
                >
                  <View style={styles.licenseHeaderText}>
                    <Text style={[styles.componentName, { color: colors.text }]}>{doc.title}</Text>
                    <Text style={[styles.componentMeta, { color: colors.textSecondary }]}>{doc.license}</Text>
                  </View>
                  <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
                </TouchableOpacity>
                {isExpanded && (
                  <View style={[styles.licenseBody, { borderTopColor: colors.borderSubtle }]}>
                    <Text selectable style={[styles.licenseText, { color: colors.textSecondary }]}>
                      {doc.text}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  topBarTitle: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  backButton: { padding: 6 },
  scrollContent: { padding: 16, paddingBottom: 60, maxWidth: 820, width: '100%', alignSelf: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  bodyText: { fontSize: 13, lineHeight: 20, marginBottom: 8 },
  componentRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  componentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  componentName: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  componentMeta: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  licenseBadge: { fontSize: 11, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  licenseAccordion: { borderRadius: 10, borderWidth: 1, marginBottom: 10, overflow: 'hidden' },
  licenseHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, gap: 10 },
  licenseHeaderText: { flex: 1 },
  licenseBody: { padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
  licenseText: { fontSize: 11, lineHeight: 16, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
});
