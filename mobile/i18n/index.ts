import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';
import { en, type TranslationDictionary } from './en';
import { xx } from './xx';
import { yy } from './yy';
import { ui } from './ui';

export type SupportedLocale = 'en' | 'xx' | 'yy';
export type LanguagePreference = 'system' | SupportedLocale;

export const LANGUAGE_OPTIONS: { id: LanguagePreference; labelKey: keyof TranslationDictionary['common'] }[] = [
  { id: 'system', labelKey: 'system' },
  { id: 'en', labelKey: 'english' },
  { id: 'xx', labelKey: 'starterLtr' },
  { id: 'yy', labelKey: 'starterRtl' },
];

const LOCALES: Record<SupportedLocale, TranslationDictionary & { isRTL?: boolean }> = {
  en,
  xx,
  yy,
};

let currentPreference: LanguagePreference = 'system';
const listeners = new Set<() => void>();

export function normalizeLanguagePreference(raw: unknown): LanguagePreference {
  if (raw === 'en' || raw === 'xx' || raw === 'yy' || raw === 'system') return raw;
  return 'system';
}

export function resolveLocale(
  pref: LanguagePreference = currentPreference,
  systemLocales?: { languageCode?: string | null; languageTag?: string | null; textDirection?: 'ltr' | 'rtl' | null }[]
): SupportedLocale {
  if (pref === 'en' || pref === 'xx' || pref === 'yy') return pref;
  let locales = systemLocales;
  if (!locales) {
    try {
      locales = getLocales();
    } catch {
      locales = [];
    }
  }
  const primary = locales[0];
  const code = (primary?.languageCode || primary?.languageTag || 'en').toLowerCase();
  if (code.startsWith('xx') || code.startsWith('es')) return 'xx';
  if (code.startsWith('yy') || code.startsWith('ar') || primary?.textDirection === 'rtl') return 'yy';
  return 'en';
}

export function isLocaleRTL(locale: SupportedLocale): boolean {
  return Boolean(LOCALES[locale]?.isRTL);
}

export interface RtlManagerLike {
  isRTL?: boolean;
  allowRTL?: (allow: boolean) => void;
  forceRTL?: (force: boolean) => void;
}

export function applyLayoutDirection(
  locale: SupportedLocale,
  manager: RtlManagerLike | undefined = I18nManager
): boolean {
  const rtl = isLocaleRTL(locale);
  if (!manager) return false;
  const changed = Boolean(manager.isRTL) !== rtl;
  try {
    manager.allowRTL?.(rtl);
    manager.forceRTL?.(rtl);
  } catch {
    // Non-native test runtimes may not implement I18nManager methods
  }
  return changed;
}

export function getActiveLocale(): SupportedLocale {
  return resolveLocale(currentPreference);
}

export function getLanguagePreference(): LanguagePreference {
  return currentPreference;
}

export function setLanguagePreference(pref: LanguagePreference): SupportedLocale {
  currentPreference = normalizeLanguagePreference(pref);
  const resolved = resolveLocale(currentPreference);
  applyLayoutDirection(resolved);
  for (const listener of listeners) listener();
  return resolved;
}

export function subscribeLocaleChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function lookupKey(dict: TranslationDictionary, key: string): string | undefined {
  const parts = key.split('.');
  let node: unknown = dict;
  for (const part of parts) {
    if (!node || typeof node !== 'object' || !(part in node)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : ''
  );
}

export function translate(
  locale: SupportedLocale,
  key: string,
  vars?: Record<string, string | number>
): string {
  if (key.startsWith('ui.')) {
    const name = key.slice(3);
    const localized = ui[locale] as Record<string, string>;
    return interpolate(localized[name] ?? (ui.en as Record<string, string>)[name] ?? key, vars);
  }
  const dict = LOCALES[locale] || en;
  const value = lookupKey(dict, key) ?? lookupKey(en, key) ?? key;
  return interpolate(value, vars);
}

export function t(key: string, vars?: Record<string, string | number>): string {
  return translate(getActiveLocale(), key, vars);
}

export function translatePlural(
  locale: SupportedLocale,
  baseKey: string,
  count: number,
  vars?: Record<string, string | number>
): string {
  const suffix = count === 1 ? '_one' : '_other';
  return translate(locale, `${baseKey}${suffix}`, { ...vars, count });
}

export function tPlural(
  baseKey: string,
  count: number,
  vars?: Record<string, string | number>
): string {
  return translatePlural(getActiveLocale(), baseKey, count, vars);
}

export { en, xx, yy };
export type { TranslationDictionary };
