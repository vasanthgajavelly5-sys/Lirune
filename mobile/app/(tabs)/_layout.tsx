/**
 * Lirune Reader Mobile — Main Navigation Layout
 * Powered by Lirune's Side Navigation System (slide drawer on phone, persistent rail on tablet)
 */

import React from 'react';
import { Tabs } from 'expo-router';
import { LiruneNavigationProvider } from '@/components/navigation/LiruneSideNav';
import { useThemeContext } from '@/theme/ThemeContext';
import { useTranslation } from '@/i18n/useTranslation';

export default function TabLayout() {
  const { colors } = useThemeContext();
  const { t } = useTranslation();
  return (
    <LiruneNavigationProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: { display: 'none' }, // Generic bottom tab bar completely removed
          freezeOnBlur: true,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t('nav.library'),
          }}
        />
        <Tabs.Screen
          name="library"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="collections"
          options={{
            title: t('nav.collections'),
          }}
        />
        <Tabs.Screen
          name="folders"
          options={{
            title: t('nav.folders'),
          }}
        />
        <Tabs.Screen
          name="search"
          options={{
            title: t('nav.files'),
          }}
        />
        <Tabs.Screen
          name="annotations"
          options={{
            title: t('nav.annotations'),
          }}
        />
        <Tabs.Screen
          name="vocabulary"
          options={{ title: t('nav.vocabulary') }}
        />
        <Tabs.Screen
          name="statistics"
          options={{ title: t('nav.statistics') }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: t('nav.settings'),
          }}
        />
        <Tabs.Screen
          name="about"
          options={{
            title: t('nav.about'),
          }}
        />
      </Tabs>
    </LiruneNavigationProvider>
  );
}
