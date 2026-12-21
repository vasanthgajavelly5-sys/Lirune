/**
 * Lirune Reader - read-only Outlook MSG adapter.
 * Uses msg-parser for Compound File message properties and never writes or
 * executes embedded content.
 */
const MsgAdapter = (() => {
  const escape = value => Utils.escapeHTML(String(value ?? ''));

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.flow = 'scrolled';
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      const desktopApi = typeof window !== 'undefined' ? (window.liruneDesktop || window.noveraDesktop) : null;
      let subject = '';
      let sender = '';
      let recipients = '';
      let cc = '';
      let html = '';
      let body = '';
      let attachments = [];

      if (desktopApi?.parseMsg) {
        const parsed = await desktopApi.parseMsg(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
        subject = parsed?.subject || this.record.title || 'Outlook message';
        sender = parsed?.sender || '';
        recipients = parsed?.recipients || '';
        cc = parsed?.cc || '';
        html = parsed?.html || '';
        body = parsed?.body || '';
        attachments = Array.isArray(parsed?.attachments) ? parsed.attachments : [];
      } else {
        const module = await import('../../node_modules/msg-parser/dist/index.js');
        const properties = await import('../../node_modules/msg-parser/dist/property/KnownProperties.js');
        const message = module.Msg.fromUint8Array(bytes);
        const read = property => {
          try { return message.getProperty(property) || ''; } catch { return ''; }
        };
        subject = read(properties.PidTagSubject) || read(properties.PidTagNormalizedSubject) || this.record.title || 'Outlook message';
        sender = read(properties.PidTagSenderSmtpAddress) || read(properties.PidTagSenderName);
        recipients = read(properties.PidTagDisplayTo);
        cc = read(properties.PidTagDisplayCc);
        html = read(properties.PidTagBodyHtml);
        if (!html && properties.PidTagHtml) {
          const rawHtml = read(properties.PidTagHtml);
          if (rawHtml && typeof rawHtml !== 'string' && rawHtml.length > 0) {
            html = new TextDecoder('utf-8', { fatal: false }).decode(Uint8Array.from(rawHtml));
          } else if (typeof rawHtml === 'string') {
            html = rawHtml;
          }
        }
        body = read(properties.PidTagBody);
        try { attachments = typeof message.attachments === 'function' ? (message.attachments() || []) : (message.getFileData?.attachments || []); } catch {}
      }
      const header = [
        sender && `<p><strong>From:</strong> ${escape(sender)}</p>`,
        recipients && `<p><strong>To:</strong> ${escape(recipients)}</p>`,
        cc && `<p><strong>Cc:</strong> ${escape(cc)}</p>`
      ].filter(Boolean).join('');
      const bodyHtml = html
        ? (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.sanitizeHtml ? DocumentAdapter.sanitizeHtml(html, { allowRemote: false }) : escape(html))
        : `<pre>${escape(body)}</pre>`;
      const attHtml = attachments.length
        ? `<div class="email-attachments"><strong>Attachments (${attachments.length}):</strong> ${attachments.map(a => escape(a.fileName || a.name || 'attachment')).join(', ')}</div>`
        : '';
      return [{
        id: 'message-1',
        label: subject,
        depth: 0,
        html: `<article class="expansion-message"><h2>${escape(subject)}</h2><header>${header}</header>${bodyHtml}${attHtml}</article>`
      }];
    }
  }

  return { Adapter };
})();
