/**
 * Lirune Reader Desktop — Offline i18n Catalog & Localization Helper
 * Starter non-English locales (xx, yy) are clearly marked unreviewed until verified natively.
 */
(function initLiruneI18n(globalScope) {
  'use strict';

  const EN = {
    common: {
      system: 'System default',
      english: 'English',
      starterLtr: 'Español (Preview)',
      starterRtl: 'العربية (Preview RTL)',
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
    },
    nav: {
      library: 'My Library',
      settings: 'Settings',
      about: 'About Lirune Reader',
    },
    library: {
      searchPlaceholder: 'Search title or author...',
      filterAll: 'All',
      filterReading: 'Reading',
      filterFavorites: 'Favorites',
      filterFinished: 'Finished',
      detailsTitle: 'Book Details',
      editDetails: 'Edit details',
      saveDetails: 'Save details',
      markFinished: 'Mark as Finished',
      markUnread: 'Mark as Unread',
      deleteBook: 'Delete from Library',
      bookCount_one: '{{count}} book',
      bookCount_other: '{{count}} books',
    },
    settings: {
      panelTitle: 'Settings',
      generalTitle: 'General',
      generalDesc: 'Application behaviour that applies everywhere.',
      appearanceTitle: 'Appearance',
      appearanceDesc: 'Application theme, accent and the colours used inside books.',
      aboutTitle: 'About',
      aboutDesc: 'Project information and licences.',
      languageLabel: 'Language',
      languageSublabel: 'Choose interface language and text direction (LTR / RTL)',
    },
    reader: {
      print: 'Print',
      printCurrentChapter: 'Print current view',
    },
  };

  // UNREVIEWED MACHINE/PLACEHOLDER LOCALE — Do not publish without native review.
  const XX = {
    common: {
      system: 'Sistema',
      english: 'English',
      starterLtr: 'Español (Preview)',
      starterRtl: 'العربية (Preview RTL)',
      cancel: 'Cancelar',
      save: 'Guardar',
      close: 'Cerrar',
    },
    nav: {
      library: 'Mi biblioteca',
      settings: 'Ajustes',
      about: 'Acerca de Lirune Reader',
    },
    library: {
      searchPlaceholder: 'Buscar título o autor...',
      filterAll: 'Todos',
      filterReading: 'Leyendo',
      filterFavorites: 'Favoritos',
      filterFinished: 'Terminados',
      detailsTitle: 'Detalles del libro',
      editDetails: 'Editar detalles',
      saveDetails: 'Guardar detalles',
      markFinished: 'Marcar terminado',
      markUnread: 'Marcar no leído',
      deleteBook: 'Eliminar de la biblioteca',
      bookCount_one: '{{count}} libro',
      bookCount_other: '{{count}} libros',
    },
    settings: {
      panelTitle: 'Ajustes',
      generalTitle: 'General',
      generalDesc: 'Comportamiento de la aplicación en todas las vistas.',
      appearanceTitle: 'Apariencia',
      appearanceDesc: 'Tema de la aplicación, acento y colores dentro del libro.',
      aboutTitle: 'Acerca de',
      aboutDesc: 'Información del proyecto y licencias.',
      languageLabel: 'Idioma',
      languageSublabel: 'Elegir idioma de interfaz y dirección de texto (LTR / RTL)',
    },
    reader: {
      print: 'Imprimir',
      printCurrentChapter: 'Imprimir vista actual',
    },
  };

  // UNREVIEWED MACHINE/PLACEHOLDER LOCALE — Do not publish without native review.
  const YY = {
    isRTL: true,
    common: {
      system: 'افتراضي النظام',
      english: 'English',
      starterLtr: 'Español (Preview)',
      starterRtl: 'العربية (Preview RTL)',
      cancel: 'إلغاء',
      save: 'حفظ',
      close: 'إغلاق',
    },
    nav: {
      library: 'مكتبتي',
      settings: 'الإعدادات',
      about: 'حول Lirune Reader',
    },
    library: {
      searchPlaceholder: 'ابحث عن العنوان أو المؤلف...',
      filterAll: 'الكل',
      filterReading: 'قيد القراءة',
      filterFavorites: 'المفضلة',
      filterFinished: 'المكتملة',
      detailsTitle: 'تفاصيل الكتاب',
      editDetails: 'تعديل التفاصيل',
      saveDetails: 'حفظ التفاصيل',
      markFinished: 'تحديد كمقروء',
      markUnread: 'تحديد كغير مقروء',
      deleteBook: 'حذف من المكتبة',
      bookCount_one: 'كتاب واحد ({{count}})',
      bookCount_other: '{{count}} كتب',
    },
    settings: {
      panelTitle: 'الإعدادات',
      generalTitle: 'عام',
      generalDesc: 'سلوك التطبيق في جميع الشاشات.',
      appearanceTitle: 'المظهر',
      appearanceDesc: 'مظهر التطبيق واللون الرئيسي وألوان القراءة.',
      aboutTitle: 'حول',
      aboutDesc: 'معلومات المشروع والتراخيص.',
      languageLabel: 'اللغة',
      languageSublabel: 'اختر لغة الواجهة واتجاه النص (LTR / RTL)',
    },
    reader: {
      print: 'طباعة',
      printCurrentChapter: 'طباعة العرض الحالي',
    },
  };

  const LOCALES = { en: EN, xx: XX, yy: YY };
  let activePref = 'system';

  function resolveLocale(pref, navigatorLanguage) {
    const requested = pref || activePref;
    if (requested === 'en' || requested === 'xx' || requested === 'yy') return requested;
    const raw = String(
      navigatorLanguage ||
      (typeof globalScope.navigator !== 'undefined' && globalScope.navigator.language) ||
      'en'
    ).toLowerCase();
    if (raw.startsWith('xx') || raw.startsWith('es')) return 'xx';
    if (raw.startsWith('yy') || raw.startsWith('ar') || raw.startsWith('he') || raw.startsWith('fa')) return 'yy';
    return 'en';
  }

  function isLocaleRTL(locale) {
    return Boolean(LOCALES[locale]?.isRTL);
  }

  function lookup(dict, key) {
    const parts = String(key || '').split('.');
    let cur = dict;
    for (const part of parts) {
      if (!cur || typeof cur !== 'object' || !(part in cur)) return undefined;
      cur = cur[part];
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function format(str, vars) {
    if (!vars) return str;
    return str.replace(/\{\{(\w+)\}\}/g, (_, k) =>
      Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : ''
    );
  }

  function translate(locale, key, vars) {
    const dict = LOCALES[locale] || EN;
    const template = lookup(dict, key) ?? lookup(EN, key) ?? key;
    return format(template, vars);
  }

  function t(key, vars) {
    return translate(resolveLocale(activePref), key, vars);
  }

  function tPlural(baseKey, count, vars, localeOverride) {
    const locale = localeOverride || resolveLocale(activePref);
    const suffix = count === 1 ? '_one' : '_other';
    return translate(locale, `${baseKey}${suffix}`, { ...(vars || {}), count });
  }

  function applyDocumentLocale(doc, pref) {
    if (pref !== undefined) activePref = pref;
    const locale = resolveLocale(activePref);
    const rtl = isLocaleRTL(locale);
    if (doc?.documentElement) {
      doc.documentElement.lang = locale;
      doc.documentElement.dir = rtl ? 'rtl' : 'ltr';
    }
    if (doc?.querySelectorAll) {
      for (const el of doc.querySelectorAll('[data-i18n]')) {
        const key = el.getAttribute?.('data-i18n');
        if (key) el.textContent = translate(locale, key);
      }
      for (const el of doc.querySelectorAll('[data-i18n-placeholder]')) {
        const key = el.getAttribute?.('data-i18n-placeholder');
        if (key && 'placeholder' in el) el.placeholder = translate(locale, key);
      }
    }
    return { locale, isRTL: rtl };
  }

  const api = {
    LOCALES,
    resolveLocale,
    isLocaleRTL,
    translate,
    t,
    tPlural,
    applyDocumentLocale,
    setLanguagePreference(pref) {
      activePref = pref || 'system';
      return resolveLocale(activePref);
    },
    getLanguagePreference() {
      return activePref;
    },
  };

  globalScope.LiruneI18n = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
