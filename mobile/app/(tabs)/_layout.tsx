/**
 * Lirune Reader Mobile — Main Navigation Layout
 * Powered by Lirune's Side Navigation System (slide drawer on phone, persistent rail on tablet)
 */

import React from 'react';
import { Tabs } from 'expo-router';
import { LiruneNavigationProvider } from '@/components/navigation/LiruneSideNav';
import { useThemeContext } from '@/theme/ThemeContext';

export default function TabLayout() {
  const { colors } = useThemeContext();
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
            title: 'Library',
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
            title: 'Collections',
          }}
        />
        <Tabs.Screen
          name="folders"
          options={{
            title: 'Folders',
          }}
        />
        <Tabs.Screen
          name="search"
          options={{
            title: 'Files',
          }}
        />
        <Tabs.Screen
          name="annotations"
          options={{
            title: 'Annotations',
          }}
        />
        <Tabs.Screen
          name="vocabulary"
          options={{ title: 'Vocabulary' }}
        />
        <Tabs.Screen
          name="statistics"
          options={{ title: 'Statistics' }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
          }}
        />
        <Tabs.Screen
          name="about"
          options={{
            title: 'About',
          }}
        />
      </Tabs>
    </LiruneNavigationProvider>
  );
}
