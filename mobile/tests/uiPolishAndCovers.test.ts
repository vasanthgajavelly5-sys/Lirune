import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Android ScrollEdgeFade stays hidden when idle and wires useScrollShadow across screens', () => {
  const fadeSrc = fs.readFileSync(path.join(mobileRoot, 'components/ScrollEdgeFade.tsx'), 'utf8');
  assert.ok(fadeSrc.includes('visible = false'), 'ScrollEdgeFade must default visible to false');
  assert.ok(fadeSrc.includes('Animated.View'), 'ScrollEdgeFade must animate opacity');

  const hookSrc = fs.readFileSync(path.join(mobileRoot, 'hooks/useScrollShadow.ts'), 'utf8');
  assert.ok(hookSrc.includes('setIsScrolling(false)') && hookSrc.includes('offsetY <= 2'), 'useScrollShadow must clear at rest and idle');

  for (const rel of [
    'app/(tabs)/index.tsx',
    'app/(tabs)/collections.tsx',
    'app/(tabs)/settings.tsx',
    'app/(tabs)/about.tsx',
    'app/collection/[id].tsx',
    'components/collections/CollectionBooksModal.tsx',
    'components/navigation/LiruneSideNav.tsx',
  ]) {
    const src = fs.readFileSync(path.join(mobileRoot, rel), 'utf8');
    assert.ok(src.includes('useScrollShadow'), `${rel} must use useScrollShadow`);
  }
});

test('Android BookCard renders paper preview for text/doc formats and checks previewText memoization', () => {
  const cardSrc = fs.readFileSync(path.join(mobileRoot, 'components/BookCard.tsx'), 'utf8');
  assert.ok(cardSrc.includes('paperPreviewCard'), 'BookCard must render paperPreviewCard when previewText exists');
  assert.ok(cardSrc.includes('paddingTop: 44'), 'BookCard paperPreviewCard must clear top badge and favorite controls');
  assert.ok(cardSrc.includes('pb.metadata?.previewText !== nb.metadata?.previewText'), 'areBookCardPropsEqual must compare metadata.previewText');
});

test('Android native module provides PdfRenderer page-1 thumbnail helper synced across plugin and android project', () => {
  const pluginKt = fs.readFileSync(path.join(mobileRoot, 'plugins/native/lirune-storage/LiruneStorageModule.kt'), 'utf8').replace(/\r\n/g, '\n');
  const androidKtPath = path.join(mobileRoot, 'android/app/src/main/java/com/lirune/reader/storage/LiruneStorageModule.kt');
  if (fs.existsSync(androidKtPath)) {
    const androidKt = fs.readFileSync(androidKtPath, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(pluginKt, androidKt, 'Plugin and Android LiruneStorageModule.kt must stay identical');
  }
  assert.ok(pluginKt.includes('fun renderPdfThumbnail('), 'Native module must expose renderPdfThumbnail');

  const metaSrc = fs.readFileSync(path.join(mobileRoot, 'services/metadata/MetadataExtractor.ts'), 'utf8');
  assert.ok(metaSrc.includes('extractImage(') && metaSrc.includes('extractMarkdown('), 'MetadataExtractor must handle images and markdown previews');
  assert.ok(metaSrc.includes('renderPdfThumbnail('), 'MetadataExtractor must render PDF cover thumbnail natively');
  assert.ok(metaSrc.includes('stripTagsSafely('), 'MetadataExtractor must sanitize markup via fixed-point stripTagsSafely');
});

test('Android highlight selection bar clears ReaderControls bottom bar when controls are visible', () => {
  const readerSrc = fs.readFileSync(path.join(mobileRoot, 'app/reader.tsx'), 'utf8');
  assert.ok(
    readerSrc.includes('isControlsVisible ? insets.bottom + 68'),
    'Highlight bar must offset above ReaderControls bottom bar when controls are visible',
  );
});
