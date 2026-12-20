'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function flattenStrings(obj, prefix = '') {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'isRTL') continue;
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[full] = v;
    } else if (v && typeof v === 'object') {
      Object.assign(out, flattenStrings(v, full));
    }
  }
  return out;
}

function extractPlaceholders(str) {
  return [...String(str).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
}

function loadTsDict(filePath, exportName) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const marker = `export const ${exportName}`;
  const start = raw.indexOf(marker);
  if (start === -1) throw new Error(`Missing ${marker} in ${filePath}`);
  const eqIdx = raw.indexOf('=', start);
  const body = raw.slice(eqIdx + 1).replace(/;\s*$/, '');
  const sandbox = {};
  return vm.runInNewContext(`(${body})`, sandbox);
}

function compareLocaleDictionaries(baseName, baseDict, targetName, targetDict, errors) {
  const baseFlat = flattenStrings(baseDict);
  const targetFlat = flattenStrings(targetDict);

  for (const [key, baseVal] of Object.entries(baseFlat)) {
    if (!(key in targetFlat)) {
      errors.push(`${targetName} is missing key "${key}" (present in ${baseName})`);
      continue;
    }
    const targetVal = targetFlat[key];
    if (!targetVal || !targetVal.trim()) {
      errors.push(`${targetName} has empty string for "${key}"`);
      continue;
    }
    const expectedVars = extractPlaceholders(baseVal).join(',');
    const actualVars = extractPlaceholders(targetVal).join(',');
    if (expectedVars !== actualVars) {
      errors.push(`${targetName}.${key} placeholder mismatch: expected [${expectedVars}], got [${actualVars}]`);
    }
  }
}

function runI18nAudit(rootDir = path.resolve(__dirname, '..')) {
  const errors = [];

  const desktopI18n = require(path.join(rootDir, 'js', 'i18n.js'));
  compareLocaleDictionaries('desktop.en', desktopI18n.LOCALES.en, 'desktop.xx', desktopI18n.LOCALES.xx, errors);
  compareLocaleDictionaries('desktop.en', desktopI18n.LOCALES.en, 'desktop.yy', desktopI18n.LOCALES.yy, errors);

  const mobileDir = path.join(rootDir, 'mobile', 'i18n');
  const mobileEn = loadTsDict(path.join(mobileDir, 'en.ts'), 'en');
  const mobileXx = loadTsDict(path.join(mobileDir, 'xx.ts'), 'xx');
  const mobileYy = loadTsDict(path.join(mobileDir, 'yy.ts'), 'yy');

  compareLocaleDictionaries('mobile.en', mobileEn, 'mobile.xx', mobileXx, errors);
  compareLocaleDictionaries('mobile.en', mobileEn, 'mobile.yy', mobileYy, errors);

  const pluralFailures = [];
  for (const [key, val] of Object.entries(flattenStrings(mobileEn))) {
    if (key.endsWith('_one') && /\bbooks\b|\bdays\b/i.test(val)) {
      pluralFailures.push(`mobile.en.${key} uses plural noun in singular key: "${val}"`);
    }
  }
  errors.push(...pluralFailures);

  return {
    ok: errors.length === 0,
    errors,
    mobileKeyCount: Object.keys(flattenStrings(mobileEn)).length,
    desktopKeyCount: Object.keys(flattenStrings(desktopI18n.LOCALES.en)).length,
  };
}

if (require.main === module) {
  const result = runI18nAudit();
  if (!result.ok) {
    console.error('i18n audit failed:\n' + result.errors.map((e) => ` - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log(
    `i18n audit passed (${result.mobileKeyCount} mobile keys, ${result.desktopKeyCount} desktop keys, all locales verified).`
  );
}

module.exports = { runI18nAudit, flattenStrings };
