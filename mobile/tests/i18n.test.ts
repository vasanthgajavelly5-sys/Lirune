import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let mockRtlState = false;
const rtlCalls: { method: string; value: boolean }[] = [];
let mockLocales: { languageCode?: string; languageTag?: string; textDirection?: 'ltr' | 'rtl' }[] = [
  { languageCode: 'en', languageTag: 'en-US', textDirection: 'ltr' },
];

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native' || specifier === 'expo-localization') {
      return { url: `mock:${specifier}`, shortCircuit: true };
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
      const parentPath = context.parentURL ? new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, '$1') : path.resolve(import.meta.dirname, '..', 'i18n', 'index.ts');
      const target = path.resolve(path.dirname(parentPath), `${specifier}.ts`);
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:react-native') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `export const I18nManager = {
          get isRTL() { return globalThis.__mockI18nIsRTL ?? false; },
          allowRTL(v) { globalThis.__mockI18nAllow?.(Boolean(v)); },
          forceRTL(v) { globalThis.__mockI18nForce?.(Boolean(v)); },
        };`,
      };
    }
    if (url === 'mock:expo-localization') {
      return {
        format: 'module',
        shortCircuit: true,
        source: 'export function getLocales() { return globalThis.__mockExpoLocales || []; }',
      };
    }
    return nextLoad(url, context);
  },
});

(globalThis as Record<string, unknown>).__mockExpoLocales = mockLocales;
(globalThis as Record<string, unknown>).__mockI18nIsRTL = false;
(globalThis as Record<string, unknown>).__mockI18nAllow = (v: boolean) => {
  rtlCalls.push({ method: 'allowRTL', value: v });
};
(globalThis as Record<string, unknown>).__mockI18nForce = (v: boolean) => {
  mockRtlState = v;
  (globalThis as Record<string, unknown>).__mockI18nIsRTL = v;
  rtlCalls.push({ method: 'forceRTL', value: v });
};

const {
  applyLayoutDirection,
  isLocaleRTL,
  resolveLocale,
  setLanguagePreference,
  t,
  translate,
  translatePlural,
} = await import('../i18n/index.ts');

test('resolveLocale resolves system locales via expo-localization and explicit overrides', () => {
  assert.equal(resolveLocale('system', [{ languageCode: 'es', textDirection: 'ltr' }]), 'xx');
  assert.equal(resolveLocale('system', [{ languageCode: 'ar', textDirection: 'rtl' }]), 'yy');
  assert.equal(resolveLocale('system', [{ languageCode: 'fr', textDirection: 'ltr' }]), 'en');
  assert.equal(resolveLocale('xx', [{ languageCode: 'ar', textDirection: 'rtl' }]), 'xx');
  assert.equal(resolveLocale('en', [{ languageCode: 'yy', textDirection: 'rtl' }]), 'en');
});

test('translatePlural formats singular and plural book/day strings accurately and falls back cleanly', () => {
  assert.equal(translatePlural('en', 'library.bookCount', 0), '0 books');
  assert.equal(translatePlural('en', 'library.bookCount', 1), '1 book');
  assert.equal(translatePlural('en', 'library.bookCount', 5), '5 books');
  assert.equal(translatePlural('en', 'statistics.dayStreak', 1), '1 day');
  assert.equal(translatePlural('en', 'statistics.dayStreak', 4), '4 days');
  assert.equal(translate('xx', 'settings.title'), 'Ajustes');
  assert.equal(translate('xx', 'nonexistent.key'), 'nonexistent.key');
});

test('RTL layout handling switches I18nManager cleanly when switching between LTR and RTL locales', () => {
  rtlCalls.length = 0;
  assert.equal(isLocaleRTL('en'), false);
  assert.equal(isLocaleRTL('xx'), false);
  assert.equal(isLocaleRTL('yy'), true);

  setLanguagePreference('yy');
  assert.equal(mockRtlState, true);
  assert.equal(t('nav.library'), 'المكتبة');
  assert.ok(rtlCalls.some((c) => c.method === 'allowRTL' && c.value === true));
  assert.ok(rtlCalls.some((c) => c.method === 'forceRTL' && c.value === true));

  const changedBack = applyLayoutDirection('en', {
    isRTL: mockRtlState,
    allowRTL: (v) => rtlCalls.push({ method: 'allowRTL', value: v }),
    forceRTL: (v) => {
      mockRtlState = v;
      rtlCalls.push({ method: 'forceRTL', value: v });
    },
  });
  assert.equal(changedBack, true);
  assert.equal(mockRtlState, false);

  setLanguagePreference('system');
});

test('all library filter and settings UI labels resolve non-English translations for xx and yy', () => {
  for (const key of ['ui.themeDark', 'ui.themeLight', 'ui.themeSystem', 'ui.flowPage', 'ui.flowScroll', 'library.filterAll', 'library.filterReading', 'library.filterFavorites']) {
    const enVal = translate('en', key);
    const xxVal = translate('xx', key);
    const yyVal = translate('yy', key);
    assert.notEqual(xxVal, key);
    assert.notEqual(yyVal, key);
    assert.notEqual(xxVal, enVal);
    assert.notEqual(yyVal, enVal);
  }
});
