import { useCallback, useSyncExternalStore } from 'react';
import {
  getActiveLocale,
  getLanguagePreference,
  isLocaleRTL,
  subscribeLocaleChange,
  t,
  tPlural,
  type LanguagePreference,
} from './index';

export function useTranslation() {
  const locale = useSyncExternalStore(
    subscribeLocaleChange,
    getActiveLocale,
    getActiveLocale
  );
  const language = useSyncExternalStore(
    subscribeLocaleChange,
    getLanguagePreference,
    getLanguagePreference
  );

  const translateFn = useCallback(
    (key: string, vars?: Record<string, string | number>) => t(key, vars),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const translatePluralFn = useCallback(
    (baseKey: string, count: number, vars?: Record<string, string | number>) =>
      tPlural(baseKey, count, vars),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  return {
    locale,
    language: language as LanguagePreference,
    isRTL: isLocaleRTL(locale),
    t: translateFn,
    tPlural: translatePluralFn,
  };
}
