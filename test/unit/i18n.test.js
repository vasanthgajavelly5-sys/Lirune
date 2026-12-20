'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const LiruneI18n = require('../../js/i18n.js');
const { runI18nAudit } = require('../../scripts/check-i18n.js');

test('desktop LiruneI18n resolves locales and formats plural rules correctly', () => {
  assert.equal(LiruneI18n.resolveLocale('system', 'en-US'), 'en');
  assert.equal(LiruneI18n.resolveLocale('system', 'es-ES'), 'xx');
  assert.equal(LiruneI18n.resolveLocale('system', 'ar-SA'), 'yy');
  assert.equal(LiruneI18n.tPlural('library.bookCount', 1, {}, 'en'), '1 book');
  assert.equal(LiruneI18n.tPlural('library.bookCount', 3, {}, 'en'), '3 books');
});

test('desktop applyDocumentLocale updates document dir/lang and [data-i18n] nodes cleanly', () => {
  const heading = {
    getAttribute: (name) => (name === 'data-i18n' ? 'settings.panelTitle' : null),
    textContent: 'Settings',
  };
  const searchInput = {
    getAttribute: (name) => (name === 'data-i18n-placeholder' ? 'library.searchPlaceholder' : null),
    placeholder: '',
  };
  const fakeDoc = {
    documentElement: { lang: 'en', dir: 'ltr' },
    querySelectorAll: (sel) => (sel === '[data-i18n]' ? [heading] : [searchInput]),
  };

  const rtlResult = LiruneI18n.applyDocumentLocale(fakeDoc, 'yy');
  assert.equal(rtlResult.locale, 'yy');
  assert.equal(rtlResult.isRTL, true);
  assert.equal(fakeDoc.documentElement.lang, 'yy');
  assert.equal(fakeDoc.documentElement.dir, 'rtl');
  assert.equal(heading.textContent, LiruneI18n.LOCALES.yy.settings.panelTitle);
  assert.equal(searchInput.placeholder, LiruneI18n.LOCALES.yy.library.searchPlaceholder);

  const ltrResult = LiruneI18n.applyDocumentLocale(fakeDoc, 'en');
  assert.equal(ltrResult.isRTL, false);
  assert.equal(fakeDoc.documentElement.dir, 'ltr');
});

test('scripts/check-i18n verifies full locale parity and valid placeholders across desktop and mobile', () => {
  const audit = runI18nAudit();
  assert.equal(audit.ok, true, `i18n audit errors: ${audit.errors.join('; ')}`);
  assert.ok(audit.mobileKeyCount > 20);
  assert.ok(audit.desktopKeyCount > 15);
});
