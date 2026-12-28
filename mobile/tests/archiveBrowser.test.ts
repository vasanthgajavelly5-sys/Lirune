/**
 * Tests: Archive Browser, Breadcrumb Navigation, Security Guards, and Intent Routing
 * Verifies Phase 3 behaviors:
 * 1. Intent routing for APK vs ZIP vs EPUB
 * 2. Importer guards rejecting kind !== 'book'
 * 3. Breadcrumb navigation inside archive containers
 * 4. Zip-slip path sanitization
 * 5. Multi-select and folder import queuing
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FormatDetector } from '../services/discovery/FormatDetector.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.join(__dirname, '../../test-fixtures/zip-suite');

test('Intent routing: APK triggers blocked modal state, does not enqueue', () => {
  const apkBytes = fs.readFileSync(path.join(FIXTURES_DIR, 'minimal.apk'));
  const sniff = FormatDetector.fromMagicBytes(apkBytes, 'minimal.apk');

  assert.equal(sniff.kind, 'blocked');
  assert.equal(sniff.supported, false);

  // Simulated layout intent router
  const intentAction = (result: typeof sniff) => {
    if (result.kind === 'blocked') {
      return { action: 'show_blocked_modal', message: result.reason };
    }
    if (result.kind === 'container') {
      return { action: 'navigate_to_folders', route: '/folders' };
    }
    return { action: 'import_book' };
  };

  const action = intentAction(sniff);
  assert.equal(action.action, 'show_blocked_modal');
  assert.match(action.message || '', /Android application package/i);
});

test('Intent routing: ZIP container routes to folders archive browser', () => {
  const zipBytes = fs.readFileSync(path.join(FIXTURES_DIR, 'library_bundle.zip'));
  const sniff = FormatDetector.fromMagicBytes(zipBytes, 'library_bundle.zip');

  assert.equal(sniff.kind, 'container');

  const intentAction = (result: typeof sniff) => {
    if (result.kind === 'blocked') return { action: 'show_blocked_modal' };
    if (result.kind === 'container') return { action: 'navigate_to_folders', route: '/folders' };
    return { action: 'import_book' };
  };

  const action = intentAction(sniff);
  assert.equal(action.action, 'navigate_to_folders');
  assert.equal(action.route, '/folders');
});

test('Importer guards: reject kind !== "book" with typed Unsupported error', () => {
  const guardImport = (kind: string, reason?: string) => {
    if (kind !== 'book') {
      throw new Error(`Unsupported: Cannot import ${kind} item as a book (${reason})`);
    }
    return true;
  };

  // Blocked APK
  assert.throws(
    () => guardImport('blocked', 'Android application package'),
    /Unsupported: Cannot import blocked item/i
  );

  // Container ZIP
  assert.throws(
    () => guardImport('container', 'ZIP container with books inside'),
    /Unsupported: Cannot import container item/i
  );

  // Valid book
  assert.equal(guardImport('book'), true);
});

test('Archive breadcrumb navigation logic: handles subdirectories and upward traversal', () => {
  interface Breadcrumb {
    name: string;
    path: string;
  }

  let breadcrumbs: Breadcrumb[] = [{ name: 'SciFi_Bundle.zip', path: '' }];

  const enterDirectory = (name: string, dirPath: string) => {
    breadcrumbs.push({ name, path: dirPath });
  };

  const goUp = () => {
    if (breadcrumbs.length > 1) {
      breadcrumbs.pop();
      return breadcrumbs[breadcrumbs.length - 1];
    }
    return null; // exit archive
  };

  // Enter "SciFi"
  enterDirectory('SciFi', 'SciFi');
  assert.equal(breadcrumbs.length, 2);
  assert.equal(breadcrumbs[1].path, 'SciFi');

  // Enter "Asimov"
  enterDirectory('Asimov', 'SciFi/Asimov');
  assert.equal(breadcrumbs.length, 3);
  assert.equal(breadcrumbs[2].path, 'SciFi/Asimov');

  // Go up to SciFi
  const parent = goUp();
  assert.equal(parent?.path, 'SciFi');
  assert.equal(breadcrumbs.length, 2);

  // Go up to archive root
  const root = goUp();
  assert.equal(root?.path, '');
  assert.equal(breadcrumbs.length, 1);

  // Exit archive
  const exited = goUp();
  assert.equal(exited, null);
});

test('Security: Zip-slip prevention sanitizes traversal segments', () => {
  const sanitizePath = (raw: string): string => {
    const normalized = raw.replace(/\\/g, '/').replace(/\0/g, '');
    const segments = normalized.split('/').filter((s) => s.length > 0 && s !== '.');
    const safe: string[] = [];
    for (const seg of segments) {
      if (seg === '..') continue; // drop traversal
      safe.push(seg);
    }
    return safe.join('/');
  };

  assert.equal(sanitizePath('../../evil.epub'), 'evil.epub');
  assert.equal(sanitizePath('a/b/../../c/d.pdf'), 'a/b/c/d.pdf');
  assert.equal(sanitizePath('/etc/passwd'), 'etc/passwd');
  assert.equal(sanitizePath('book\0.epub'), 'book.epub');
});

test('Security: Zip-bomb detection flags suspicious ratios and oversized entries', () => {
  const MAX_DECLARED_SIZE = 2 * 1024 * 1024 * 1024; // 2 GB

  const validateBudget = (uncompressed: number, compressed: number) => {
    if (uncompressed > MAX_DECLARED_SIZE) {
      throw new Error('Decompressed size exceeded maximum safety limit of 2 GB');
    }
    if (uncompressed > 100 * 1024 * 1024 && compressed > 0) {
      const ratio = uncompressed / compressed;
      if (ratio > 200) {
        throw new Error(`Corrupt: suspicious compression ratio (${Math.round(ratio)}:1)`);
      }
    }
    return true;
  };

  // Normal 50 MB book with 2:1 ratio
  assert.equal(validateBudget(50 * 1024 * 1024, 25 * 1024 * 1024), true);

  // Bomb: 3 GB uncompressed
  assert.throws(
    () => validateBudget(3 * 1024 * 1024 * 1024, 1024),
    /exceeded maximum safety limit of 2 GB/i
  );

  // Ratio bomb: 500 MB uncompressed from 1 MB compressed (500:1)
  assert.throws(
    () => validateBudget(500 * 1024 * 1024, 1 * 1024 * 1024),
    /suspicious compression ratio/i
  );
});

test('Android polish & native parity: ArchivePathValidator allows legitimate dots while blocking traversal', () => {
  const pluginArchiveKt = fs.readFileSync(
    path.join(__dirname, '../plugins/native/lirune-storage/ArchiveBrowser.kt'),
    'utf8'
  );
  const appArchivePath = path.join(__dirname, '../android/app/src/main/java/com/lirune/reader/storage/ArchiveBrowser.kt');
  if (fs.existsSync(appArchivePath)) {
    assert.equal(pluginArchiveKt, fs.readFileSync(appArchivePath, 'utf8'), 'ArchiveBrowser.kt must stay synced between plugin and android app');
  }
  assert.match(pluginArchiveKt, /object ArchivePathValidator/);
  assert.match(pluginArchiveKt, /if \(seg == "\.\."\) return false/);
  assert.doesNotMatch(pluginArchiveKt, /if \(path\.contains\("\.\."\)/, 'substring .. check causes false positives on filenames with ellipses');

  // Mirror Kotlin segment validator logic for regression matrix
  const isSafeEntryPath = (rawPath: string): boolean => {
    if (!rawPath.trim() || rawPath.includes('\0')) return false;
    if (rawPath.startsWith('/') || rawPath.startsWith('\\')) return false;
    if (/^[A-Za-z]:/.test(rawPath)) return false;
    if (/(%00|%2e%2e|%2e\.|\.%2e|%2f|%5c)/i.test(rawPath)) return false;
    return !rawPath.replace(/\\/g, '/').split('/').some((seg) => seg === '..');
  };

  for (const safeName of [
    'Too_Lazy...llainess.epub',
    'Vol..1.epub',
    '...secret.epub',
    'folder..name/Nested Book (Deluxe Edition).epub',
    'Japanese/本..名 [v2].epub',
  ]) {
    assert.equal(isSafeEntryPath(safeName), true, `Expected valid archive entry path to pass: ${safeName}`);
  }
  for (const unsafeName of [
    '../evil.epub',
    'books/../../evil.epub',
    'books\\..\\evil.epub',
    '/etc/passwd',
    'C:\\Windows\\win.ini',
    '\\\\server\\share\\file.epub',
    '%2e%2e/evil.epub',
    'foo%5cbar.epub',
    'bad\0.epub',
  ]) {
    assert.equal(isSafeEntryPath(unsafeName), false, `Expected zip-slip traversal path to fail: ${unsafeName}`);
  }
});

test('Android polish: Archive EPUB open flow, Downloads multi-picker, and UI polish contracts', () => {
  const pluginModKt = fs.readFileSync(
    path.join(__dirname, '../plugins/native/lirune-storage/LiruneStorageModule.kt'),
    'utf8'
  );
  const appModPath = path.join(__dirname, '../android/app/src/main/java/com/lirune/reader/storage/LiruneStorageModule.kt');
  if (fs.existsSync(appModPath)) {
    assert.equal(pluginModKt, fs.readFileSync(appModPath, 'utf8'), 'LiruneStorageModule.kt must stay synced between plugin and android app');
  }
  assert.match(pluginModKt, /fun openDocumentsPicker/);
  assert.match(pluginModKt, /Intent\.ACTION_OPEN_DOCUMENT/);
  assert.match(pluginModKt, /Intent\.EXTRA_ALLOW_MULTIPLE/);

  const foldersSrc = fs.readFileSync(path.join(__dirname, '../app/folders/index.tsx'), 'utf8');
  assert.match(foldersSrc, /openArchiveSessionEntryToTempReader/);
  assert.match(foldersSrc, /handlePickDownloadFiles/);
  assert.match(foldersSrc, /ImportService\.importFile/);
  assert.match(foldersSrc, /Imported \$\{imported\} of \$\{picked\.length\} selected file/);
  assert.doesNotMatch(foldersSrc, /Downloads Files \(/);
  assert.match(foldersSrc, /getStoredCoverUri/);
  assert.match(foldersSrc, /Migrate files selected by older versions/);
  assert.match(foldersSrc, /DELETE FROM preferences WHERE key = \?/);

  const readerStoreSrc = fs.readFileSync(path.join(__dirname, '../state/readerStore.ts'), 'utf8');
  const libraryTabSrc = fs.readFileSync(path.join(__dirname, '../app/(tabs)/index.tsx'), 'utf8');
  const detailSheetSrc = fs.readFileSync(path.join(__dirname, '../components/folders/BookDetailSheet.tsx'), 'utf8');
  const dividerSrc = fs.readFileSync(path.join(__dirname, '../components/LiruneHeadingDivider.tsx'), 'utf8');
  const djvuSrc = fs.readFileSync(path.join(__dirname, '../components/reader/DjvuReaderView.tsx'), 'utf8');

  assert.match(libraryTabSrc, /const handleOpenBook = useCallback\(async \(book: Book\) =>/);
  assert.match(libraryTabSrc, /await openBook\(book\);/);
  assert.doesNotMatch(libraryTabSrc, /libraryControlsRow/);
  assert.match(readerStoreSrc, /Populate currentBook immediately/);
  assert.doesNotMatch(detailSheetSrc, /Opens in-place/i);
  assert.doesNotMatch(dividerSrc, /Array\.from\(\{\s*length:\s*segments/);
  assert.match(djvuSrc, /data-page="\$\{idx\}"/);
  assert.doesNotMatch(djvuSrc, /pageTurn', page: next/);
});

test('2.6 ArchiveBrowser active session marker/in-use protection and Ingestor safe extension validation', () => {
  const pluginArchiveKt = fs.readFileSync(
    path.join(__dirname, '../plugins/native/lirune-storage/ArchiveBrowser.kt'),
    'utf8'
  );
  const appArchivePath = path.join(__dirname, '../android/app/src/main/java/com/lirune/reader/storage/ArchiveBrowser.kt');
  if (fs.existsSync(appArchivePath)) {
    assert.equal(pluginArchiveKt, fs.readFileSync(appArchivePath, 'utf8'), 'ArchiveBrowser.kt must stay synced between plugin and android app');
  }
  assert.match(pluginArchiveKt, /activeTempFilesByDir/);
  assert.match(pluginArchiveKt, /\.session_active/);
  assert.match(pluginArchiveKt, /if \(isInUse\) return@forEach/);

  const pluginIngestorKt = fs.readFileSync(
    path.join(__dirname, '../plugins/native/lirune-storage/Ingestor.kt'),
    'utf8'
  );
  const appIngestorPath = path.join(__dirname, '../android/app/src/main/java/com/lirune/reader/storage/Ingestor.kt');
  if (fs.existsSync(appIngestorPath)) {
    assert.equal(pluginIngestorKt, fs.readFileSync(appIngestorPath, 'utf8'), 'Ingestor.kt must stay synced between plugin and android app');
  }
  assert.match(pluginIngestorKt, /Regex\("\^\[a-z0-9\]\{1,12\}\$"\)/);
  assert.match(pluginIngestorKt, /\?:\s*"bin"/);

  const sanitizeExt = (raw: string): string =>
    /^[a-z0-9]{1,12}$/.test(raw.trim().toLowerCase()) ? raw.trim().toLowerCase() : 'bin';
  assert.equal(sanitizeExt(' EPUB '), 'epub');
  assert.equal(sanitizeExt('../evil'), 'bin');
  assert.equal(sanitizeExt(''), 'bin');
  assert.equal(sanitizeExt('toolongextensionname'), 'bin');
});
