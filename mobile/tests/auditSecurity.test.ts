/**
 * Lirune Mobile - Security & Audit Regression Test Suite
 *
 * Covers:
 * - SEC-01: Shared hardened WebView policy (READER_WEBVIEW_PROPS, allowReaderNavigation)
 * - SEC-04: Production logging filtering and sensitive path/URI redaction
 * - Sanitization: foreignObject, script injection, and active SVG/SMIL stripping
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import fs from 'node:fs';
import path from 'node:path';
import {
  READER_WEBVIEW_PROPS,
  allowReaderNavigation,
  createReaderNonce,
  readerScript,
  withReaderCsp,
} from '../services/security/webviewPolicy.ts';
import { logger, redactSensitive } from '../utils/logger.ts';
import { sanitizeHtml } from '../services/security/sanitizeHtml.ts';

// ---------------------------------------------------------------------------
// SEC-01: Hardened WebView Policy
// ---------------------------------------------------------------------------

test('READER_WEBVIEW_PROPS enforces strict originWhitelist and sandbox flags', () => {
  // Must NOT contain wildcard '*'
  assert.equal(READER_WEBVIEW_PROPS.originWhitelist.includes('*'), false, 'originWhitelist must never contain wildcard');
  assert.ok(READER_WEBVIEW_PROPS.originWhitelist.includes('about:blank'));
  assert.ok(READER_WEBVIEW_PROPS.originWhitelist.includes('data:*'));
  assert.ok(READER_WEBVIEW_PROPS.originWhitelist.includes('blob:*'));

  // File access and multi-window must be explicitly disabled
  assert.equal(READER_WEBVIEW_PROPS.allowFileAccess, false);
  assert.equal(READER_WEBVIEW_PROPS.allowFileAccessFromFileURLs, false);
  assert.equal(READER_WEBVIEW_PROPS.allowUniversalAccessFromFileURLs, false);
  assert.equal(READER_WEBVIEW_PROPS.setSupportMultipleWindows, false);
  assert.equal(typeof READER_WEBVIEW_PROPS.onShouldStartLoadWithRequest, 'function');
});

test('allowReaderNavigation rejects untrusted and malicious navigation requests', () => {
  // Reject external web and malicious schemes
  assert.equal(allowReaderNavigation({ url: 'http://malicious-site.com' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'https://phishing.example.org' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'javascript:alert(document.cookie)' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'JAVASCRIPT:alert(1)' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'intent://scan/#Intent;scheme=zxing;package=com.google.zxing.client.android;end' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'content://com.android.providers.media.documents/document/1234' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'file:///android_asset/something.html' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'file:///sdcard/book.epub' } as any), false);

  // Reject scheme-relative and network path attempts
  assert.equal(allowReaderNavigation({ url: '//malicious-site.com/test' } as any), false);
  assert.equal(allowReaderNavigation({ url: '//phishing.example.org' } as any), false);

  // Allow legitimate in-memory / about:blank reader document lifecycles
  assert.equal(allowReaderNavigation({ url: 'about:blank' } as any), true);
  assert.equal(allowReaderNavigation({ url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA' } as any), true);
  assert.equal(allowReaderNavigation({ url: 'data:text/html,<script>alert(1)</script>' } as any), false);
  assert.equal(allowReaderNavigation({ url: 'blob:http://localhost/uuid-1234' } as any), true);
  assert.equal(allowReaderNavigation({ url: '' } as any), true);
});

test('2.1: withReaderCsp injects per-document nonce CSP even when book text mentions Content-Security-Policy', () => {
  const nonce = createReaderNonce();
  const chapterHtml = `<!DOCTYPE html><html><head>${readerScript('window.__ok=1;', nonce)}</head>` +
    `<body><p>Example header: http-equiv="Content-Security-Policy"</p>` +
    `<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'">` +
    `<meta name="lirune-csp" content="spoofed">` +
    `<script>alert('untrusted')</script></body></html>`;

  const secured = withReaderCsp(chapterHtml, nonce);
  assert.match(secured, /<meta name="lirune-csp" content="[^"]+"/);
  assert.match(secured, new RegExp(`script-src 'nonce-${nonce}' blob:`));
  assert.doesNotMatch(secured, /script-src[^"]*unsafe-inline/);
  assert.doesNotMatch(secured, /content="spoofed"/);
  assert.ok(secured.includes(`<script nonce="${nonce}">window.__ok=1;</script>`));

  // Verify untrusted script without nonce does not match the policy nonce and script-src excludes unsafe-inline
  const scriptSrcMatch = secured.match(/script-src\s+([^;"]+)/i);
  assert.ok(scriptSrcMatch, 'CSP must contain script-src directive');
  assert.ok(scriptSrcMatch[1].includes(`'nonce-${nonce}'`));
  assert.ok(!scriptSrcMatch[1].includes("'unsafe-inline'"), 'script-src must not permit unsafe-inline');
});

test('2.1: every mobile reader view and readerDocument uses readerScript helper with zero raw <script> tags or inline body onclick', () => {
  const readerDir = path.resolve(import.meta.dirname, '../components/reader');
  const files = fs.readdirSync(readerDir).filter((f) => f.endsWith('.tsx')).map((f) => path.join(readerDir, f));
  files.push(path.resolve(import.meta.dirname, '../services/epub/readerDocument.ts'));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/<script\b/i.test(src), false, `${path.basename(file)} must use readerScript() instead of raw <script>`);
    assert.equal(/<body\b[^>]*\bonclick=/i.test(src), false, `${path.basename(file)} must not use inline <body onclick=...> under strict nonce CSP`);
  }
});

test('2.4: AppState background handler flushes progress before session deactivation and omits dead %2F split', () => {
  const layoutSrc = fs.readFileSync(path.resolve(import.meta.dirname, '../app/_layout.tsx'), 'utf8');
  const flushIdx = layoutSrc.indexOf('store.flushPendingProgress()');
  const inactiveIdx = layoutSrc.indexOf('store.setReadingSessionActive(false)');
  assert.ok(flushIdx > 0 && inactiveIdx > flushIdx, 'flushPendingProgress must be invoked before setReadingSessionActive(false)');
  assert.equal(layoutSrc.includes("split('%2F')"), false, 'Dead %2F branch must be removed');
});

// ---------------------------------------------------------------------------
// SEC-04: Production Logger & Sensitive Data Redaction
// ---------------------------------------------------------------------------

test('redactSensitive strips local paths, Android content/file URIs, and user paths', () => {
  const sample1 = 'Failed to open file: /data/user/0/com.lirune.reader/files/secret_diary.epub in reader';
  const redacted1 = redactSensitive(sample1);
  assert.ok(!redacted1.includes('secret_diary.epub'), 'Private filename must be redacted');
  assert.ok(redacted1.includes('[REDACTED_PATH]'));

  const sample2 = 'Importing content://com.android.providers.media.documents/document/book%20title.mobi';
  const redacted2 = redactSensitive(sample2);
  assert.ok(!redacted2.includes('book%20title.mobi'));
  assert.ok(redacted2.includes('[REDACTED_PATH]'));

  const sample3 = 'Storage target file:///storage/emulated/0/Download/MyPrivateBook.pdf';
  const redacted3 = redactSensitive(sample3);
  assert.ok(!redacted3.includes('MyPrivateBook.pdf'));
  assert.ok(redacted3.includes('[REDACTED_PATH]'));

  const sample4 = 'Loaded from C:\\Users\\Administrator\\Documents\\Secret.fb2';
  const redacted4 = redactSensitive(sample4);
  assert.ok(!redacted4.includes('Secret.fb2'));
  assert.ok(redacted4.includes('[REDACTED_PATH]'));

  const sample5 = 'Error in /home/user/books/PrivateNovel.epub';
  const redacted5 = redactSensitive(sample5);
  assert.ok(!redacted5.includes('PrivateNovel.epub'));
  assert.ok(redacted5.includes('[REDACTED_PATH]'));

  const sample6 = 'Error in /Users/john/Documents/PrivateJournal.docx';
  const redacted6 = redactSensitive(sample6);
  assert.ok(!redacted6.includes('PrivateJournal.docx'));
  assert.ok(redacted6.includes('[REDACTED_PATH]'));

  const sampleUrl = 'Failed to fetch from https://cloud.example.com/api?token=secret12345&user=john';
  const redactedUrl = redactSensitive(sampleUrl);
  assert.ok(!redactedUrl.includes('token=secret12345'));
  assert.ok(redactedUrl.includes('[REDACTED_URL]'));

  const sampleAuthUrl = 'Request to https://admin:password123@internal.example.com/books';
  const redactedAuthUrl = redactSensitive(sampleAuthUrl);
  assert.ok(!redactedAuthUrl.includes('password123'));
  assert.ok(redactedAuthUrl.includes('[REDACTED_URL]'));
});

test('Logger level configuration controls emission', () => {
  logger.setLogLevel('warn');
  assert.equal(logger.getLogLevel(), 'warn');

  logger.setLogLevel('error');
  assert.equal(logger.getLogLevel(), 'error');

  // Verify logger does not crash with various arguments
  logger.error('TestTag', 'An error occurred', new Error('Test error'));
  logger.info('TestTag', 'Info message that should be filtered in error level');
  logger.debug('TestTag', 'Debug message that should be filtered in error level');
});

// ---------------------------------------------------------------------------
// SVG & foreignObject Sanitization
// ---------------------------------------------------------------------------

test('sanitizeHtml: strips SVG foreignObject and nested active HTML while preserving static SVG', () => {
  const maliciousSvg = `
    <svg width="200" height="200">
      <circle cx="50" cy="50" r="40" fill="teal" />
      <foreignObject width="100%" height="100%">
        <script>alert("foreignObject-xss")</script>
        <div onclick="evil()">Untrusted HTML inside foreignObject</div>
        <iframe src="https://evil.com"></iframe>
        <foreignObject><p>Nested foreignObject</p></foreignObject>
      </foreignObject>
      <use xlink:href="data:image/svg+xml,<svg onload=alert(1)></svg>" />
      <a href="&#x09;j&#97;vascript:alert(1)">Link</a>
      <text onclick="steal()">Visible SVG text</text>
    </svg>
  `;

  const clean = sanitizeHtml(maliciousSvg);
  assert.ok(clean.includes('<svg'), 'Outer static SVG must survive');
  assert.ok(clean.includes('<circle'), 'Safe static SVG geometry must survive');
  assert.ok(clean.includes('Visible SVG text'), 'Safe SVG text must survive');
  assert.ok(!clean.includes('alert'), 'Scripts inside foreignObject must be purged');
  assert.ok(!clean.includes('onclick'), 'Event handlers inside SVG must be purged');
  assert.ok(!clean.includes('<iframe'), 'iframes inside foreignObject must be purged');
  assert.ok(!/<foreignObject/i.test(clean), 'foreignObject elements must be removed');
  assert.ok(!clean.includes('Untrusted HTML inside foreignObject'), 'foreignObject body must be removed');
  assert.ok(!clean.includes('Nested foreignObject'), 'Nested foreignObject body must be removed');
  assert.ok(!clean.includes('data:image/svg+xml'), 'data: URI must be stripped from use xlink:href');
  assert.ok(!/javascript:/i.test(clean), 'Entity/control-char obfuscated javascript: scheme must be stripped');
});

test('LiruneStorageModule enforces canonical app-private destination validation for copyContentUriToStorage and createThumbnail', () => {
  const pluginKt = fs.readFileSync(path.resolve(import.meta.dirname, '../plugins/native/lirune-storage/LiruneStorageModule.kt'), 'utf8');
  const androidKtPath = path.resolve(import.meta.dirname, '../android/app/src/main/java/com/lirune/reader/storage/LiruneStorageModule.kt');
  if (fs.existsSync(androidKtPath)) {
    const androidKt = fs.readFileSync(androidKtPath, 'utf8');
    assert.equal(pluginKt, androidKt, 'Plugin and Android LiruneStorageModule.kt must remain synced');
  }
  assert.match(pluginKt, /private fun resolveSafeAppStorageTarget\(rawDestPath: String\): File/);
  assert.match(pluginKt, /canonicalFile/);
  assert.match(pluginKt, /filesDir\.canonicalFile/);
  assert.match(pluginKt, /cacheDir\.canonicalFile/);
  assert.match(pluginKt, /isSymbolicLink/);
  assert.match(pluginKt, /val destFile = resolveSafeAppStorageTarget\(destPath\)/);
  assert.match(pluginKt, /val outFile = resolveSafeAppStorageTarget\(targetPath\)/);
});
