import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useThemeContext } from '@/theme/ThemeContext';
import { useReaderStore } from '@/state/readerStore';
import { hasActiveExternalIntent } from '@/utils/initGating';

export default function NotFoundScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { colors } = useThemeContext();

  useEffect(() => {
    const check = () => {
      if (hasActiveExternalIntent()) {
        return;
      }
      const openBook = useReaderStore.getState().currentBook;
      if (openBook) {
        router.replace({
          pathname: '/reader',
          params: { bookId: openBook.id },
        });
        return;
      }
      if (pathname !== '/reader' && pathname !== '/folders') {
        router.replace('/(tabs)');
      }
    };

    const timer = setTimeout(check, 350);
    const retry = setTimeout(check, 1200);
    return () => {
      clearTimeout(timer);
      clearTimeout(retry);
    };
  }, [pathname, router]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="large" color={colors.accent} />
    </View>
  );
}
