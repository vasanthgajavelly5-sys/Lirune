/**
 * Lirune Reader Mobile — Pure TypeScript vCard and iCalendar Parser
 * Supports VCF (RFC 6350 vCard) and ICS (RFC 5545 iCalendar).
 * Zero new dependencies.
 */

export interface VCardContact {
  fullName: string;
  name?: string;
  organization?: string;
  title?: string;
  phones: string[];
  emails: string[];
  addresses: string[];
  birthday?: string;
  notes: string[];
  photoDataUrl?: string;
}

export interface CalendarEvent {
  summary: string;
  dtStart?: string;
  dtEnd?: string;
  location?: string;
  description?: string;
  status?: string;
  recurrence?: string;
}

export interface ParsedContactOrCalendar {
  title: string;
  type: 'vcf' | 'ics';
  itemCount: number;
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

function unfoldLines(rawText: string): string[] {
  return rawText.replace(/\r?\n[ \t]/g, '').split(/\r\n|\n|\r/);
}

function splitProperty(line: string): { name: string; params: string[]; value: string } | null {
  let quote = false;
  let colon = -1;
  for (let index = 0; index < line.length; index++) {
    if (line[index] === '"' && line[index - 1] !== '\\') quote = !quote;
    else if (line[index] === ':' && !quote) { colon = index; break; }
  }
  if (colon <= 0) return null;
  const [rawName = '', ...params] = line.slice(0, colon).split(';');
  return { name: rawName.split('.').pop()!.toUpperCase(), params: params.map((item) => item.toUpperCase()), value: line.slice(colon + 1).slice(0, 100_000) };
}

function unescapeText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_match, escaped: string) => {
    if (escaped.toLowerCase() === 'n') return '\n';
    return escaped;
  });
}

function components(lines: string[], name: 'VCARD' | 'VEVENT'): string[][] {
  const result: string[][] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    if (line.trim().toUpperCase() === `BEGIN:${name}`) current = [];
    else if (line.trim().toUpperCase() === `END:${name}` && current) {
      result.push(current);
      current = null;
      if (result.length >= 1000) break;
    } else if (current) current.push(line);
  }
  return result;
}

export class VCardCalendarParser {
  /**
   * Parse a VCF (vCard) file into structured contacts and HTML view.
   */
  static parseVcf(rawText: string, title = 'Contacts'): ParsedContactOrCalendar {
    const rawCards = components(unfoldLines(rawText), 'VCARD');
    const contacts: VCardContact[] = [];

    for (const lines of rawCards) {
      const contact: VCardContact = {
        fullName: 'Unnamed Contact',
        phones: [],
        emails: [],
        addresses: [],
        notes: [],
      };

      for (const line of lines) {
        const property = splitProperty(line);
        if (!property) continue;
        const { name: baseKey, params } = property;
        const val = unescapeText(property.value.trim());

        if (baseKey === 'FN') contact.fullName = val;
        else if (baseKey === 'N') contact.name = val.replace(/;/g, ' ').trim();
        else if (baseKey === 'ORG') contact.organization = val.replace(/;/g, ' ').trim();
        else if (baseKey === 'TITLE') contact.title = val;
        else if (baseKey === 'TEL') contact.phones.push(val);
        else if (baseKey === 'EMAIL') contact.emails.push(val);
        else if (baseKey === 'ADR') contact.addresses.push(val.replace(/;/g, ', ').replace(/^,\s*/, ''));
        else if (baseKey === 'BDAY') contact.birthday = val;
        else if (baseKey === 'NOTE') contact.notes.push(val);
        else if (baseKey === 'PHOTO') {
          const mime = params.find((param) => /^MEDIATYPE=image\/(?:jpeg|png|gif)$/i.test(param))?.split('=')[1]?.toLowerCase() ||
            (params.some((param) => /^(?:TYPE=)?JPEG$/i.test(param)) ? 'image/jpeg' : params.some((param) => /^(?:TYPE=)?PNG$/i.test(param)) ? 'image/png' : '');
          const base64 = property.value.replace(/[\r\n\t ]/g, '');
          if (mime && base64.length <= 2_800_000 && /^[a-z\d+/]*={0,2}$/i.test(base64)) contact.photoDataUrl = `data:${mime};base64,${base64}`;
        }
      }

      contacts.push(contact);
    }

    const docTitle = contacts[0]?.fullName ? `Contacts: ${contacts[0].fullName}` : title;
    const parts: string[] = [
      `<div class="lirune-vcard-container">`,
      `<h2 class="lirune-section-title">${escapeHtml(docTitle)}</h2>`,
    ];

    contacts.forEach((c, idx) => {
      parts.push(`<div class="lirune-contact-card" id="contact-${idx + 1}">`);
      parts.push(`<h3 class="lirune-contact-name">👤 ${escapeHtml(c.fullName)}</h3>`);
      if (c.photoDataUrl) parts.push(`<img class="lirune-contact-photo" src="${c.photoDataUrl}" alt="">`);
      if (c.title || c.organization) {
        parts.push(`<p class="lirune-contact-org">${escapeHtml([c.title, c.organization].filter(Boolean).join(' • '))}</p>`);
      }
      if (c.phones.length) {
        parts.push(`<div class="lirune-contact-field"><strong>Phone:</strong> ${c.phones.map(escapeHtml).join(', ')}</div>`);
      }
      if (c.emails.length) {
        parts.push(`<div class="lirune-contact-field"><strong>Email:</strong> ${c.emails.map(escapeHtml).join(', ')}</div>`);
      }
      if (c.addresses.length) {
        parts.push(`<div class="lirune-contact-field"><strong>Address:</strong> ${c.addresses.map(escapeHtml).join('; ')}</div>`);
      }
      if (c.birthday) {
        parts.push(`<div class="lirune-contact-field"><strong>Birthday:</strong> ${escapeHtml(c.birthday)}</div>`);
      }
      if (c.notes.length) {
        parts.push(`<div class="lirune-contact-field"><strong>Notes:</strong> ${c.notes.map(escapeHtml).join(' ')}</div>`);
      }
      parts.push(`</div>`);
    });

    parts.push(`</div>`);
    return { title: docTitle, type: 'vcf', itemCount: contacts.length, html: parts.join('\n') };
  }

  /**
   * Parse an ICS (iCalendar) file into structured events and HTML view.
   */
  static parseIcs(rawText: string, title = 'Calendar'): ParsedContactOrCalendar {
    const rawEvents = components(unfoldLines(rawText), 'VEVENT');
    const events: CalendarEvent[] = [];

    for (const lines of rawEvents) {
      const event: CalendarEvent = { summary: 'Untitled Event' };

      for (const line of lines) {
        const property = splitProperty(line);
        if (!property) continue;
        const { name: baseKey, params } = property;
        const val = unescapeText(property.value.trim());

        if (baseKey === 'SUMMARY') event.summary = val;
        else if (baseKey === 'DTSTART') event.dtStart = `${val}${params.find((param) => param.startsWith('TZID=')) ? ` (${params.find((param) => param.startsWith('TZID='))!.slice(5)})` : ''}`;
        else if (baseKey === 'DTEND') event.dtEnd = `${val}${params.find((param) => param.startsWith('TZID=')) ? ` (${params.find((param) => param.startsWith('TZID='))!.slice(5)})` : ''}`;
        else if (baseKey === 'LOCATION') event.location = val;
        else if (baseKey === 'DESCRIPTION') event.description = val;
        else if (baseKey === 'STATUS') event.status = val;
        else if (baseKey === 'RRULE') event.recurrence = val;
      }

      events.push(event);
    }

    const docTitle = events[0]?.summary ? `Calendar: ${events[0].summary}` : title;
    const parts: string[] = [
      `<div class="lirune-calendar-container">`,
      `<h2 class="lirune-section-title">${escapeHtml(docTitle)}</h2>`,
    ];

    events.forEach((e, idx) => {
      parts.push(`<div class="lirune-event-card" id="event-${idx + 1}">`);
      parts.push(`<h3 class="lirune-event-title">📅 ${escapeHtml(e.summary)}</h3>`);
      if (e.dtStart || e.dtEnd) {
        parts.push(`<p class="lirune-event-time"><strong>Time:</strong> ${escapeHtml(e.dtStart || '')} ${e.dtEnd ? '— ' + escapeHtml(e.dtEnd) : ''}</p>`);
      }
      if (e.location) {
        parts.push(`<p class="lirune-event-location"><strong>Location:</strong> 📍 ${escapeHtml(e.location)}</p>`);
      }
      if (e.recurrence) parts.push(`<p class="lirune-event-time"><strong>Repeats:</strong> ${escapeHtml(e.recurrence)}</p>`);
      if (e.description) {
        parts.push(`<div class="lirune-event-desc"><pre>${escapeHtml(e.description)}</pre></div>`);
      }
      parts.push(`</div>`);
    });

    parts.push(`</div>`);
    return { title: docTitle, type: 'ics', itemCount: events.length, html: parts.join('\n') };
  }
}
