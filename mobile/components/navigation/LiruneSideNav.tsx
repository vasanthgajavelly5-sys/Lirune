/**
 * Lirune Reader Mobile — Lirune Side Navigation System
 * Replaces generic bottom tabs with Lirune's authentic side navigation.
 * Slide-out drawer on phones; persistent side rail on larger screens / tablets.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Animated,
  useWindowDimensions,
  BackHandler,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useThemeContext } from '@/theme/ThemeContext';

import { LiruneBottomTabBar } from '@/components/navigation/LiruneBottomTabBar';
import { AppThemeSwitch } from '@/components/navigation/AppThemeSwitch';
import { ScrollEdgeFade } from '@/components/ScrollEdgeFade';
import { NavigationContext, isNavRouteActive, useLiruneNavigation } from '@/components/navigation/NavigationContext';
import { useTranslation } from '@/i18n/useTranslation';
import { BUY_ME_A_COFFEE_URL, openExternalUrl } from '@/utils/externalLinks';
import { useScrollShadow } from '@/hooks/useScrollShadow';
import {
  SIDE_RAIL_WIDTH,
  WIDE_SCREEN_OFF_DP,
  WIDE_SCREEN_ON_DP,
  getSidePanelWidth,
} from '@/services/layout/responsiveLayout';

export { useLiruneNavigation, isNavRouteActive };

interface NavItem {
  id: string;
  label: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'library',
    label: 'Library',
    route: '/',
    icon: 'book-outline',
    activeIcon: 'book',
  },
  {
    id: 'folders',
    label: 'Folders',
    route: '/folders',
    icon: 'folder-outline',
    activeIcon: 'folder',
  },
  {
    id: 'collections',
    label: 'Collections',
    route: '/collections',
    icon: 'albums-outline',
    activeIcon: 'albums',
  },
  {
    id: 'files',
    label: 'Files',
    route: '/search',
    icon: 'folder-open-outline',
    activeIcon: 'folder-open',
  },
  {
    id: 'annotations',
    label: 'Annotations',
    route: '/annotations',
    icon: 'create-outline',
    activeIcon: 'create',
  },
  {
    id: 'vocabulary',
    label: 'Vocabulary',
    route: '/vocabulary',
    icon: 'language-outline',
    activeIcon: 'language',
  },
  {
    id: 'statistics',
    label: 'Statistics',
    route: '/statistics',
    icon: 'stats-chart-outline',
    activeIcon: 'stats-chart',
  },
  {
    id: 'settings',
    label: 'Settings',
    route: '/settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
  {
    id: 'about',
    label: 'About',
    route: '/about',
    icon: 'sparkles-outline',
    activeIcon: 'sparkles',
  },
];

export function LiruneNavigationProvider({ children }: { children: React.ReactNode }) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { width } = useWindowDimensions();
  const [isWideScreen, setIsWideScreen] = useState(width >= WIDE_SCREEN_ON_DP);

  useEffect(() => {
    setIsDrawerOpen(false);
  }, [width]);

  // Hysteresis: a window sitting between the two thresholds must not flip the
  // navigation between rail and drawer while a rotation animation reports a
  // stream of intermediate widths.
  useEffect(() => {
    setIsWideScreen((previous) =>
      previous ? width >= WIDE_SCREEN_OFF_DP : width >= WIDE_SCREEN_ON_DP
    );
  }, [width]);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => setIsDrawerOpen((prev) => !prev), []);

  // Hardware Android Back button closes drawer first
  useEffect(() => {
    if (!isDrawerOpen) return;

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setIsDrawerOpen(false);
      return true;
    });

    return () => backHandler.remove();
  }, [isDrawerOpen]);

  return (
    <NavigationContext.Provider
      value={{ isDrawerOpen, openDrawer, closeDrawer, toggleDrawer, isWideScreen }}
    >
      <View style={styles.providerContainer}>
        {isWideScreen && <LiruneSideRail />}
        <View style={styles.mainContentArea}>
          {children}
          {!isWideScreen && <LiruneBottomTabBar />}
        </View>
        {!isWideScreen && (
          <LiruneSlideDrawer
            isOpen={isDrawerOpen}
            onClose={closeDrawer}
          />
        )}
      </View>
    </NavigationContext.Provider>
  );
}

/**
 * Top bar burger button for opening the Lirune drawer on mobile.
 * Hidden on tablets (wide screens) where the persistent side rail is visible.
 */
export function LiruneNavButton({ style }: { style?: any }) {
  const { toggleDrawer, isWideScreen } = useLiruneNavigation();
  const { colors } = useThemeContext();

  if (isWideScreen) {
    return null;
  }

  return (
    <TouchableOpacity
      style={[styles.menuButton, { backgroundColor: colors.surfaceElevated }, style]}
      onPress={toggleDrawer}
      accessibilityRole="button"
      accessibilityLabel="Open navigation menu"
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      activeOpacity={0.7}
    >
      <Ionicons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );
}

/**
 * Slide-out drawer for phones
 */
function LiruneSlideDrawer({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { colors, scheme, appTheme, setAppThemeMode, toggleScheme } = useThemeContext();
  const { t } = useTranslation();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();

  const [isRendered, setIsRendered] = useState(isOpen);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
    }
    Animated.timing(anim, {
      toValue: isOpen ? 1 : 0,
      duration: 250,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !isOpen) {
        setIsRendered(false);
      }
    });
  }, [isOpen, anim]);

  if (!isRendered && !isOpen) return null;

  const drawerWidth = getSidePanelWidth(windowWidth, 'drawer');

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-drawerWidth, 0],
  });

  const backdropOpacity = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.65],
  });

  const handleNavigate = (route: string) => {
    onClose();
    if (route === '/') {
      router.replace('/(tabs)');
    } else {
      router.replace(`/(tabs)${route}` as any);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={isOpen ? 'auto' : 'none'}>
      {/* Backdrop */}
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Drawer Container */}
      <Animated.View
        style={[
          styles.drawer,
          {
            width: drawerWidth,
            backgroundColor: colors.surface,
            borderRightColor: colors.borderSubtle,
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + 16,
            transform: [{ translateX }],
          },
        ]}
      >
        {/* Brand Header */}
        <View style={styles.brandHeader}>
          <Image source={require('../../assets/icon.png')} style={{ width: 40, height: 40, borderRadius: 11 }} />
          <View style={styles.brandInfo}>
            <Text style={[styles.brandTitle, { color: colors.text }]}>Lirune Reader</Text>
            <Text style={[styles.brandTagline, { color: colors.textMuted }]}>
              A calm home for your books
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

        {/* Separate Rounded Navigation Tiles */}
        <ScrollView
          style={styles.navScroll}
          contentContainerStyle={styles.navList}
          showsVerticalScrollIndicator={false}
          fadingEdgeLength={{ start: 12, end: 16 }}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = isNavRouteActive(item.route, pathname);

            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.navItem,
                  {
                    backgroundColor: isActive ? colors.accentSoft : 'transparent',
                    borderColor: isActive ? colors.accent : 'transparent',
                  },
                ]}
                onPress={() => handleNavigate(item.route)}
                activeOpacity={0.75}
              >
                <View
                  style={[
                    styles.navItemIcon,
                    {
                      backgroundColor: isActive
                        ? colors.accentSoft
                        : isDark
                        ? 'rgba(255,255,255,0.04)'
                        : 'rgba(0,0,0,0.03)',
                    },
                  ]}
                >
                  <Ionicons
                    name={isActive ? item.activeIcon : item.icon}
                    size={20}
                    color={isActive ? colors.text : colors.textSecondary}
                  />
                </View>
                <Text
                  style={[
                    styles.navItemLabel,
                    {
                      color: isActive ? colors.text : colors.textSecondary,
                      fontWeight: isActive ? '700' : '500',
                    },
                  ]}
                >
                  {t(`nav.${item.id}`)}
                </Text>
                {isActive && (
                  <View style={[styles.activePill, { backgroundColor: colors.accent }]} />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Footer Area */}
        <View style={styles.footerArea}>
          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Windows-style Sliding Theme Switch */}
          <View style={[styles.themeSwitchRow, { backgroundColor: colors.surfaceElevated }]}>
            <Text style={[styles.themeRowLabel, { color: colors.textSecondary }]}>
              {appTheme === 'system' ? 'System Theme' : isDark ? 'Dark Theme' : 'Light Theme'}
            </Text>
            <AppThemeSwitch
              isDark={isDark}
              appTheme={appTheme}
              onToggle={toggleScheme}
              onSelectTheme={setAppThemeMode}
              colors={colors}
            />
          </View>

          <TouchableOpacity
            style={[
              styles.coffeeBtn,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accent,
              },
            ]}
            onPress={() => {
              onClose();
              void openExternalUrl(BUY_ME_A_COFFEE_URL);
            }}
            activeOpacity={0.75}
            accessibilityRole="link"
            accessibilityLabel={t('nav.support')}
          >
            <Ionicons name="cafe-outline" size={18} color={colors.accent} />
            <Text style={[styles.coffeeBtnText, { color: colors.accent }]}>
              {t('nav.support')}
            </Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

/**
 * Persistent Side Rail for wide screens / tablets
 */
function LiruneSideRail() {
  const { colors, scheme, appTheme, setAppThemeMode, toggleScheme } = useThemeContext();
  const { t } = useTranslation();
  const { isScrolling, scrollProps } = useScrollShadow();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();

  const handleNavigate = (route: string) => {
    if (route === '/') {
      router.replace('/(tabs)');
    } else {
      router.replace(`/(tabs)${route}` as any);
    }
  };

  return (
    <View
      style={[
        styles.sideRail,
        {
          backgroundColor: colors.surface,
          borderRightColor: colors.borderSubtle,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 16,
        },
      ]}
    >
      {/* Top Brand Logo */}
      <Image
        source={require('../../assets/icon.png')}
        style={{ width: 40, height: 40, borderRadius: 11, marginBottom: 18, flexShrink: 0 }}
      />

      {/* Nav Buttons */}
      <View style={styles.railNavScroll}>
        <ScrollView
          style={{ flex: 1, width: '100%' }}
          contentContainerStyle={styles.railNavList}
          showsVerticalScrollIndicator={false}
          fadingEdgeLength={isScrolling ? { start: 12, end: 18 } : 0}
          {...scrollProps}
        >
        {NAV_ITEMS.map((item) => {
          const isActive = isNavRouteActive(item.route, pathname);

          return (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.railNavItem,
                {
                  backgroundColor: isActive ? colors.accentSoft : 'transparent',
                  borderColor: isActive ? colors.accent : 'transparent',
                },
              ]}
              onPress={() => handleNavigate(item.route)}
              activeOpacity={0.7}
              accessibilityLabel={t(`nav.${item.id}`)}
            >
              <Ionicons
                name={isActive ? item.activeIcon : item.icon}
                size={22}
                color={isActive ? colors.text : colors.textSecondary}
              />
              <Text
                style={[
                  styles.railNavText,
                  {
                    color: isActive ? colors.text : colors.textMuted,
                    fontWeight: isActive ? '700' : '500',
                  },
                ]}
              >
                {t(`nav.${item.id}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
        </ScrollView>
        <ScrollEdgeFade edge="bottom" color={colors.surface} height={16} visible={isScrolling} />
      </View>

      {/* Bottom Rail Actions */}
      <View style={styles.railBottom}>
        <TouchableOpacity
          style={[
            styles.railIconBtn,
            {
              backgroundColor: colors.accentSoft,
              borderWidth: 1,
              borderColor: colors.accent,
            },
          ]}
          onPress={() => { void openExternalUrl(BUY_ME_A_COFFEE_URL); }}
          activeOpacity={0.75}
          accessibilityRole="link"
          accessibilityLabel={t('nav.support')}
        >
          <Ionicons name="cafe-outline" size={19} color={colors.accent} />
        </TouchableOpacity>
        <AppThemeSwitch
          isDark={isDark}
          appTheme={appTheme}
          onToggle={toggleScheme}
          onSelectTheme={setAppThemeMode}
          colors={colors}
          compact
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  providerContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  mainContentArea: {
    flex: 1,
  },
  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000',
    zIndex: 900,
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRightWidth: 1,
    zIndex: 950,
    paddingHorizontal: 16,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  brandInfo: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  brandTagline: {
    fontSize: 11,
    marginTop: 1,
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  navScroll: {
    flex: 1,
    minHeight: 0,
  },
  navList: {
    gap: 8,
    paddingTop: 4,
    paddingBottom: 8,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  navItemIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navItemLabel: {
    fontSize: 15,
    flex: 1,
  },
  activePill: {
    width: 4,
    height: 18,
    borderRadius: 2,
  },
  footerArea: {
    gap: 10,
    paddingHorizontal: 4,
  },
  themeSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  themeRowLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    gap: 8,
  },
  footerActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  coffeeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  coffeeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  versionText: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },

  // Side Rail (Tablets)
  sideRail: {
    width: SIDE_RAIL_WIDTH,
    borderRightWidth: 1,
    alignItems: 'center',
    zIndex: 100,
  },
  railNavScroll: {
    flex: 1,
    minHeight: 0,
    width: '100%',
  },
  railNavList: {
    gap: 10,
    paddingBottom: 12,
    alignItems: 'center',
  },
  railNavItem: {
    width: 64,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  railNavText: {
    fontSize: 10,
    textAlign: 'center',
  },
  railBottom: {
    gap: 12,
    paddingTop: 8,
    flexShrink: 0,
    alignItems: 'center',
  },
  railIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
