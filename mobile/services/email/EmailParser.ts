/**
 * Lirune Reader Mobile — Pure TypeScript Email & Web Archive Parser
 * Supports EML (RFC 2822 / MIME), MHT / MHTML (RFC 2557), MBOX (RFC 4155), and MSG.
 * Zero new dependencies.
 *
 * Security:
 * - Sanitizes rendered HTML; strips scripts, event handlers, and iframe elements.
 * - Blocks automatic loading of external images or tracking pixels.
 * - Safely lists attachments without auto-executing them.
 */

import { sanitizeHtml } from '../security/sanitizeHtml.ts';
import { MsgParser, hasOleSignature } from './MsgParser.ts';

export interface EmailHeader {
  from: string;
  to: string;
  subject: string;
  date: string;
  cc?: string;
}

export interface EmailMessage {
  headers: EmailHeader;
  textBody?: string;
  htmlBody?: string;
  attachments: { filename: string; contentType: string; size?: number }[];
}

export interface ParsedEmailArchive {
  title: string;
  messages: EmailMessage[];
  html: string;
}

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeQuotedPrintable(str: string): string {
  const cleaned = str.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(cleaned.charCodeAt(i) & 0xff);
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
}

function decodeBase64Utf8(raw: string): string {
  const bin = atob(raw.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export class EmailParser {
  /**
   * Parse a single RFC 2822 / MIME message (EML or MHT/MHTML).
   */
  static parseMime(rawText: string): EmailMessage {
    const lines = rawText.split(/\r?\n/);
    const headerLines: string[] = [];
    let lineIdx = 0;

    // Header continues until the first empty line
    while (lineIdx < lines.length && lines[lineIdx].trim() !== '') {
      const line = lines[lineIdx];
      if (/^\s/.test(line) && headerLines.length > 0) {
        // Folded header line
        headerLines[headerLines.length - 1] += ' ' + line.trim();
      } else {
        headerLines.push(line);
      }
      lineIdx++;
    }

    // Skip the separator line
    lineIdx++;
    const bodyText = lines.slice(lineIdx).join('\n');

    // Parse header dictionary
    const headersMap: Record<string, string> = {};
    for (const h of headerLines) {
      const colon = h.indexOf(':');
      if (colon > 0) {
        const key = h.slice(0, colon).trim().toLowerCase();
        const val = h.slice(colon + 1).trim();
        headersMap[key] = val;
      }
    }

    const headers: EmailHeader = {
      from: headersMap['from'] || 'Unknown Sender',
      to: headersMap['to'] || '',
      subject: headersMap['subject'] || 'No Subject',
      date: headersMap['date'] || '',
      cc: headersMap['cc'],
    };

    const contentType = headersMap['content-type'] || 'text/plain';
    const contentTransferEncoding = (headersMap['content-transfer-encoding'] || '').toLowerCase();
    const contentDisposition = headersMap['content-disposition'] || '';
    const contentId = (headersMap['content-id'] || '').replace(/[<>]/g, '').trim();

    // Check for multipart boundary
    const boundaryMatch = contentType.match(/boundary="?([^";\s]+)"?/i);
    let textBody: string | undefined;
    let htmlBody: string | undefined;
    const attachments: { filename: string; contentType: string; size?: number }[] = [];
    const cidMap = new Map<string, string>();

    if (boundaryMatch) {
      const boundary = boundaryMatch[1];
      const parts = bodyText.split(`--${boundary}`);

      for (const part of parts) {
        if (!part.trim() || part.trim() === '--') continue;
        const subMsg = EmailParser.parseMime(part.trim()) as EmailMessage & { _cidMap?: Map<string, string> };
        if (subMsg.htmlBody && !htmlBody) htmlBody = subMsg.htmlBody;
        if (subMsg.textBody && !textBody) textBody = subMsg.textBody;
        if (subMsg.attachments.length) attachments.push(...subMsg.attachments);
        if (subMsg._cidMap) {
          for (const [k, v] of subMsg._cidMap) cidMap.set(k, v);
        }
      }
      if (htmlBody && cidMap.size) {
        for (const [cid, uri] of cidMap) {
          htmlBody = htmlBody.split(`cid:${cid}`).join(uri).split(cid).join(uri);
        }
      }
    } else {
      const mimeMatch = contentType.match(/^([^;\s]+)/i);
      const mime = (mimeMatch?.[1] || 'text/plain').toLowerCase();
      const fileMatch = contentDisposition.match(/filename="?([^";\r\n]+)"?/i) || contentType.match(/name="?([^";\r\n]+)"?/i);

      if (/^image\/(jpeg|jpg|png|gif|webp|bmp)$/i.test(mime) && contentTransferEncoding === 'base64') {
        const cleanB64 = bodyText.replace(/\s+/g, '');
        if (cleanB64.length <= 4 * 1024 * 1024) {
          const uri = `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${cleanB64}`;
          if (contentId) cidMap.set(contentId, uri);
          if (headersMap['content-location']) cidMap.set(headersMap['content-location'].trim(), uri);
        }
        if (fileMatch) attachments.push({ filename: fileMatch[1], contentType: mime, size: cleanB64.length });
      } else if (/attachment/i.test(contentDisposition) && fileMatch) {
        attachments.push({ filename: fileMatch[1], contentType: mime });
      } else {
        let decoded = bodyText;
        if (contentTransferEncoding === 'quoted-printable') {
          decoded = decodeQuotedPrintable(decoded);
        } else if (contentTransferEncoding === 'base64') {
          try {
            decoded = decodeBase64Utf8(decoded);
          } catch {
            // keep as is if decode fails
          }
        }

        if (contentType.toLowerCase().includes('text/html')) {
          htmlBody = decoded;
        } else {
          textBody = decoded;
        }
      }
    }

    const msg: EmailMessage & { _cidMap?: Map<string, string> } = { headers, textBody, htmlBody, attachments };
    if (cidMap.size) msg._cidMap = cidMap;
    return msg;
  }

  /**
   * Parse an EML buffer.
   */
  static parseEml(buffer: ArrayBuffer | Uint8Array): ParsedEmailArchive {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const msg = EmailParser.parseMime(text);
    const title = msg.headers.subject || 'Email Message';
    const html = EmailParser.renderHtml([msg], title);
    return { title, messages: [msg], html };
  }

  /**
   * Parse an MHTML / MHT web archive buffer.
   */
  static parseMhtml(buffer: ArrayBuffer | Uint8Array): ParsedEmailArchive {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const msg = EmailParser.parseMime(text);
    const title = msg.headers.subject || 'Web Archive';
    const html = EmailParser.renderHtml([msg], title);
    return { title, messages: [msg], html };
  }

  /**
   * Parse an MBOX buffer containing multiple RFC 2822 messages.
   */
  static parseMbox(buffer: ArrayBuffer | Uint8Array): ParsedEmailArchive {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    // Split messages on "^From " line boundaries
    const rawMessages = text.split(/\n(?=From\s)/);
    const messages: EmailMessage[] = [];

    for (const raw of rawMessages) {
      if (raw.trim().length > 10) {
        messages.push(EmailParser.parseMime(raw));
      }
    }

    const title = messages[0]?.headers.subject ? `MBOX: ${messages[0].headers.subject}` : 'Mailbox Archive';
    const html = EmailParser.renderHtml(messages, title);
    return { title, messages, html };
  }

  /**
   * Parse an MSG (Outlook) buffer using CFBF/MAPI streams with safe fallback.
   */
  static parseMsg(buffer: ArrayBuffer | Uint8Array): ParsedEmailArchive {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let msg: EmailMessage | null = null;
    if (hasOleSignature(bytes)) {
      try {
        const parsed = MsgParser.parse(bytes);
        if (
          parsed.htmlBody ||
          parsed.textBody ||
          parsed.attachments.length > 0 ||
          parsed.headers.subject !== 'Outlook Message'
        ) {
          msg = parsed;
        }
      } catch {
        // Fall back to Unicode stream scan below for truncated/corrupt MSG containers
      }
    }

    if (!msg) {
      const decoder = new TextDecoder('utf-16le', { fatal: false });
      const rawUtf16 = decoder.decode(bytes);
      const chunks = rawUtf16.match(/[\u0020-\u007e\u00a0-\u024f\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0c00-\u0c7f\u4e00-\u9fff\r\n\t]{4,}/g) || [];
      const text = chunks.join('\n').trim();
      const subjectMatch = text.match(/Subject:\s*([^\r\n]+)/i);
      const fromMatch = text.match(/From:\s*([^\r\n]+)/i);
      msg = {
        headers: {
          from: fromMatch ? fromMatch[1].trim() : 'Outlook User',
          to: '',
          subject: subjectMatch ? subjectMatch[1].trim() : 'Outlook Message',
          date: '',
        },
        textBody: text.slice(0, 50000),
        attachments: [],
      };
    }

    const title = msg.headers.subject || 'Outlook Message';
    const html = EmailParser.renderHtml([msg], title);
    return { title, messages: [msg], html };
  }

  /**
   * Render email messages into clean, readable HTML.
   */
  static renderHtml(messages: EmailMessage[], title: string): string {
    const parts: string[] = [
      `<div class="lirune-email-container">`,
      `<h2 class="lirune-email-archive-title">${escapeHtml(title)}</h2>`,
    ];

    messages.forEach((msg, idx) => {
      parts.push(`<div class="lirune-email-message" id="msg-${idx + 1}">`);
      parts.push(`<div class="lirune-email-headers">`);
      parts.push(`<div class="lirune-email-header-row"><strong>Subject:</strong> ${escapeHtml(msg.headers.subject)}</div>`);
      parts.push(`<div class="lirune-email-header-row"><strong>From:</strong> ${escapeHtml(msg.headers.from)}</div>`);
      if (msg.headers.to) parts.push(`<div class="lirune-email-header-row"><strong>To:</strong> ${escapeHtml(msg.headers.to)}</div>`);
      if (msg.headers.cc) parts.push(`<div class="lirune-email-header-row"><strong>Cc:</strong> ${escapeHtml(msg.headers.cc)}</div>`);
      if (msg.headers.date) parts.push(`<div class="lirune-email-header-row"><strong>Date:</strong> ${escapeHtml(msg.headers.date)}</div>`);
      parts.push(`</div>`);

      parts.push(`<div class="lirune-email-body">`);
      if (msg.htmlBody) {
        // Robust parser-based sanitization via sanitizeHtml
        const clean = sanitizeHtml(msg.htmlBody);
        parts.push(clean);
      } else if (msg.textBody) {
        parts.push(`<pre class="lirune-email-text">${escapeHtml(msg.textBody)}</pre>`);
      } else {
        parts.push(`<p><em>(Empty message body)</em></p>`);
      }
      parts.push(`</div>`);

      if (msg.attachments.length > 0) {
        parts.push(`<div class="lirune-email-attachments"><strong>Attachments (${msg.attachments.length}):</strong><ul>`);
        for (const att of msg.attachments) {
          parts.push(`<li>📎 ${escapeHtml(att.filename)} (${escapeHtml(att.contentType)})</li>`);
        }
        parts.push(`</ul></div>`);
      }

      parts.push(`</div><hr class="lirune-message-divider"/>`);
    });

    parts.push(`</div>`);
    return parts.join('\n');
  }
}
