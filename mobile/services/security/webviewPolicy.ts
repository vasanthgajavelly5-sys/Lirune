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

const OFFLINE_CSP =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline' data:; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'\">";

/** Adds the subresource boundary that WebView navigation callbacks do not enforce. */
export function withReaderCsp(html: string): string {
  const customFontCss = getCustomFontCssForHtml(html);
  if (/http-equiv\s*=\s*["']?Content-Security-Policy/i.test(html)) {
    if (!customFontCss || !/<head\b[^>]*>/i.test(html)) return html;
    return html.replace(/<head\b[^>]*>/i, (head) => `${head}${customFontCss}`);
  }
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (head) => `${head}${customFontCss}${OFFLINE_CSP}`);
  if (/<html\b[^>]*>/i.test(html)) return html.replace(/<html\b[^>]*>/i, (root) => `${root}<head>${customFontCss}${OFFLINE_CSP}</head>`);
  return `${customFontCss}${OFFLINE_CSP}${html}`;
}

/**
 * Returns true only for the document origins the reader itself creates.
 *
 * Because the source is always an in-memory `{ html }` string it resolves to
 * `about:blank` or `data:`, so an external `https://` (or `file://`, `intent://`) request
 * from inside a book is always rejected.
 */
export function allowReaderNavigation(request: WebViewNavigation): boolean {
  const url = request.url ?? '';
  if (!url) return true; // initial about:blank handshake
  const lower = url.toLowerCase();
  // Strictly reject hostile external, executable, scheme-relative, or system-level navigation attempts
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    (lower.startsWith('data:') && !lower.startsWith('data:text/html') && !lower.startsWith('data:image/')) ||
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
