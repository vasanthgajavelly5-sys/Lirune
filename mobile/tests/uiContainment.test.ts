import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOBILE_ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');

test('reader highlight selection bar wraps swatches and action buttons cleanly inside container', () => {
  const src = read('app/reader.tsx');
  assert.match(src, /styles\.highlightSwatchesRow/);
  assert.match(src, /styles\.highlightActionsRow/);
  assert.match(src, /highlightSwatchesRow:\s*\{[\s\S]*?flexWrap:\s*'wrap'/);
  assert.match(src, /highlightActionsRow:\s*\{[\s\S]*?flexWrap:\s*'wrap'[\s\S]*?justifyContent:\s*'flex-end'/);
  assert.match(src, /highlightBar:\s*\{[\s\S]*?flexDirection:\s*'column'/);
  assert.match(src, /maxWidth:\s*520/);
  assert.doesNotMatch(src, /highlightCancel:\s*\{[\s\S]*?marginLeft:\s*'auto'/);
});

test('AnnotationsSheet uses KeyboardAvoidingView, bounded inputs, and wrapped action row', () => {
  const src = read('components/reader/AnnotationsSheet.tsx');
  assert.match(src, /<KeyboardAvoidingView/);
  assert.match(src, /noteActionsRow:\s*\{[\s\S]*?flexWrap:\s*'wrap'/);
  assert.match(src, /noteInput:\s*\{[\s\S]*?maxHeight:\s*150/);
  assert.match(src, /sheetContainer:\s*\{[\s\S]*?maxWidth:\s*680[\s\S]*?maxHeight:\s*'88%'/);
});

test('LiruneSideRail scrolls navigation items cleanly without clipping bottom theme switch in landscape', () => {
  const src = read('components/navigation/LiruneSideNav.tsx');
  assert.match(src, /styles\.railNavScroll/);
  assert.match(src, /railNavScroll:\s*\{[\s\S]*?flex:\s*1[\s\S]*?minHeight:\s*0/);
  assert.match(src, /railBottom:\s*\{[\s\S]*?flexShrink:\s*0/);
});

test('ReaderControls keeps Auto-Scroll badge circular across running and paused states', () => {
  const src = read('components/reader/ReaderControls.tsx');
  assert.match(src, /autoScrollBadge:\s*\{[\s\S]*?borderRadius:\s*18[\s\S]*?overflow:\s*'hidden'/);
  const radiusMatches = src.match(/borderRadius:\s*18/g) || [];
  assert.ok(radiusMatches.length >= 3, 'Expected borderRadius: 18 on base, running, and paused Auto-Scroll badge styles');
});

test('ThemeContext avoids washing out Light mode icons with dark-mode default #EEECF8 accent', () => {
  const src = read('theme/ThemeContext.tsx');
  assert.match(src, /accentColor\.toUpperCase\(\)\s*!==\s*'#EEECF8'/);
});

test('LiruneDialog, BookDetailsModal, and SettingsSheet preserve scrollable bodies and wrapping actions', () => {
  const dialogSrc = read('components/LiruneDialog.tsx');
  const detailsSrc = read('components/BookDetailsModal.tsx');
  const settingsSrc = read('components/reader/SettingsSheet.tsx');

  assert.match(dialogSrc, /ScrollView\s+style=\{styles\.scrollBody\}/);
  assert.match(dialogSrc, /actionsContainer:\s*\{[\s\S]*?flexWrap:\s*'wrap'/);
  assert.match(detailsSrc, /<KeyboardAvoidingView/);
  assert.match(detailsSrc, /footer:\s*\{[\s\S]*?flexWrap:\s*'wrap'/);
  assert.match(settingsSrc, /controlRow:\s*\{[\s\S]*?flexWrap:\s*'wrap'/);
});

test('mobile web layout and EPUB WebView suppress outside tap/input focus outlines', () => {
  const layoutSrc = read('app/_layout.tsx');
  const readerDocSrc = read('services/epub/readerDocument.ts');
  const indexSrc = read('app/(tabs)/index.tsx');
  assert.match(layoutSrc, /lirune-web-focus-reset/);
  assert.match(layoutSrc, /input:focus,\s*input:focus-visible/);
  assert.match(readerDocSrc, /:focus:not\(:focus-visible\)\s*\{\s*outline:\s*none;\s*\}/);
  assert.match(indexSrc, /tabletGreetingRow/);
  assert.match(indexSrc, /tabletLibraryHeader/);
  assert.match(indexSrc, /tabletSearchControlsRow/);
  assert.ok(indexSrc.indexOf('accessibilityLabel="Import book"') < indexSrc.indexOf('accessibilityLabel={`Current view:'));
});

test('AppThemeSwitch supports center PC system theme mode alongside light and dark', () => {
  const switchSrc = read('components/navigation/AppThemeSwitch.tsx');
  assert.match(switchSrc, /desktop-outline/);
  assert.match(switchSrc, /System default theme/);
  assert.match(switchSrc, /onSelectTheme\('system'\)/);
});
