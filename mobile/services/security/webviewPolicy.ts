/**
 * Lirune Reader Mobile — WebView Navigation Policy
 *
 * Every reader WebView renders untrusted third-party documents. Without an
 * explicit navigation delegate, react-native-webview's default behaviour (with
 * `originWhitelist={['*']}`) is to allow ANY url to load, which lets a crafted
 * EPUB/HTML/FB2 chapter navigate the reader off the book with no prompt.
 *
 * This policy is deny-by-default: it permits only the in-memory document
 * origins the reader itself creates, and blocks everything else.
 */

import type { WebViewNavigation } from 'react-native-webview/lib/WebViewTypes';
import { getCustomFontCssForHtml } from '../fonts/customFontCss.ts';

/** Schemes the reader legitimately needs in its own generated documents. */
const ALLOWED_SCHEMES = ['about:', 'data:', 'blob:', 'about:blank'];

/** The reader never navigates anywhere; it re-renders instead. */
export const READER_HTML_SOURCE = { html: '' } as const;

/** Generates a random alphanumeric CSP nonce for reader-owned inline scripts. */
export function createReaderNonce(): string {
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
}

// Per-process marker token so untrusted chapter markup can never spoof our marker.
const LIRUNE_CSP_SESSION_TOKEN = createReaderNonce();
const LIRUNE_CSP_MARKER = `<meta name="lirune-csp" content="${LIRUNE_CSP_SESSION_TOKEN}">`;

/** Wraps reader-owned inline JS in a nonce-authorized script element. */
export function readerScript(code: string, nonce: string): string {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeNonce) {
    throw new Error('readerScript requires a valid nonce');
  }
  return `<script nonce="${safeNonce}">${code}</script>`;
}

/** Strips any untrusted CSP meta or spoofed lirune-csp meta before injection. */
export function stripForeignCspMeta(html: string): string {
  return html
    .replace(/<meta\b[^>]*http-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'|Content-Security-Policy\b)[^>]*>/gi, '')
    .replace(/<meta\b[^>]*name\s*=\s*(?:"lirune-csp"|'lirune-csp'|lirune-csp\b)[^>]*>/gi, (tag) =>
      tag === LIRUNE_CSP_MARKER ? tag : ''
    );
}

function buildOfflineCspMeta(nonce: string): string {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    LIRUNE_CSP_MARKER +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline' data:; script-src 'nonce-${safeNonce}' blob:; worker-src blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'">`
  );
}

/** Adds the subresource boundary that WebView navigation callbacks do not enforce. */
export function withReaderCsp(html: string, nonce?: string): string {
  const customFontCss = getCustomFontCssForHtml(html);
  const resolvedNonce = nonce ? String(nonce).replace(/[^a-zA-Z0-9_-]/g, '') : createReaderNonce();

  if (html.includes(LIRUNE_CSP_MARKER)) {
    if (!customFontCss || !/<head\b[^>]*>/i.test(html)) return html;
    return html.replace(/<head\b[^>]*>/i, (head) => `${head}${customFontCss}`);
  }

  const sanitizedHtml = stripForeignCspMeta(html);
  const cspHeader = buildOfflineCspMeta(resolvedNonce);

  if (/<head\b[^>]*>/i.test(sanitizedHtml)) {
    return sanitizedHtml.replace(/<head\b[^>]*>/i, (head) => `${head}${customFontCss}${cspHeader}`);
  }
  if (/<html\b[^>]*>/i.test(sanitizedHtml)) {
    return sanitizedHtml.replace(/<html\b[^>]*>/i, (root) => `${root}<head>${customFontCss}${cspHeader}</head>`);
  }
  return `${customFontCss}${cspHeader}${sanitizedHtml}`;
}

/**
 * Returns true only for the document origins the reader itself creates.
 *
 * All reader WebViews load via Android/iOS `loadDataWithBaseURL` (`{ html }`)
 * rather than top-level `data:text/html` navigations; `data:image/` remains
 * allowed for inline image previews while `data:text/html` links are blocked.
 */
export function allowReaderNavigation(request: WebViewNavigation): boolean {
  const url = request.url ?? '';
  if (!url) return true; // initial about:blank handshake
  const lower = url.toLowerCase();
  // Strictly reject hostile external, executable, top-level HTML data URIs, scheme-relative, or system-level navigation
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    (lower.startsWith('data:') && !lower.startsWith('data:image/')) ||
    lower.startsWith('intent:') ||
    lower.startsWith('content:') ||
    lower.startsWith('file:') ||
    lower.startsWith('http:') ||
    lower.startsWith('https:') ||
    lower.startsWith('//')
  ) {
    return false;
  }
  return ALLOWED_SCHEMES.some((scheme) => lower.startsWith(scheme));
}

/**
 * The subset of props that makes a reader WebView safe. Spread onto every
 * reader WebView so the policy cannot be forgotten on a new view.
 */
export const READER_WEBVIEW_PROPS = {
  originWhitelist: ['about:blank', 'data:*', 'blob:*'],
  onShouldStartLoadWithRequest: allowReaderNavigation,
  allowFileAccess: false,
  allowFileAccessFromFileURLs: false,
  allowUniversalAccessFromFileURLs: false,
  domStorageEnabled: false,
  cacheEnabled: false,
  cacheMode: 'LOAD_NO_CACHE' as const,
  mixedContentMode: 'never' as const,
  setSupportMultipleWindows: false,
};
