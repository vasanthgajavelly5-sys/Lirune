/**
 * Lirune Reader - offline adapters for lightweight document families.
 *
 * These adapters intentionally render read-only content through the existing
 * DocumentAdapter surface. They do not execute macros, scripts, formulas, or
 * external resources.
 */
const ExpansionAdapters = (() => {
  const MAX_TEXT_BYTES = 64 * 1024 * 1024;
  const MAX_ROWS = 5000;

  function escape(value) {
    return Utils.escapeHTML(String(value ?? ''));
  }

  function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function formatJsonPrimitive(value) {
    if (value === null) return '<span class="json-val json-val-null">null</span>';
    if (typeof value === 'boolean') return `<span class="json-val json-val-boolean">${String(value)}</span>`;
    if (typeof value === 'number') return `<span class="json-val json-val-number">${String(value)}</span>`;
    return `<span class="json-val json-val-string">${escape(JSON.stringify(value))}</span>`;
  }

  function renderJsonTree(value, key, depth, state, path = '$') {
    state.nodes++;
    const label = `${key}: `;
    const safePath = Utils.escapeAttr(String(path ?? '$'));
    if (state.nodes > 2000 || depth > 8) {
      return `<div class="json-tree-value" data-json-path="${safePath}"><span class="json-tree-key">${escape(label)}</span>${formatJsonPrimitive(value)}</div>`;
    }
    if (value === null || typeof value !== 'object') {
      return `<div class="json-tree-value" data-json-path="${safePath}"><span class="json-tree-key">${escape(label)}</span>${formatJsonPrimitive(value)}</div>`;
    }
    const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);
    if (!entries.length) {
      return `<div class="json-tree-value" data-json-path="${safePath}"><span class="json-tree-key">${escape(label)}</span><span class="json-val json-val-empty">${Array.isArray(value) ? '[]' : '{}'}</span></div>`;
    }
    const kind = Array.isArray(value) ? 'array' : 'object';
    const visible = entries.slice(0, Math.max(0, 2000 - state.nodes));
    const truncated = visible.length < entries.length ? '<div class="json-tree-value">Remaining items omitted for performance.</div>' : '';
    return `<details class="json-tree-node"${depth < 2 ? ' open' : ''}><summary data-json-path="${safePath}"><span class="json-tree-key">${escape(label)}</span><small class="json-meta">${entries.length} ${kind === 'array' ? 'items' : 'keys'}</small></summary><div class="json-tree-children">${visible.map(([childKey, child]) => renderJsonTree(child, childKey, depth + 1, state, `${path}/${String(childKey).replace(/~/g, '~0').replace(/\//g, '~1')}`)).join('')}${truncated}</div></details>`;
  }

  class TextAdapter extends DocumentAdapter.Adapter {
    constructor(host, record, format, label) {
      super(host, record);
      this.format = format;
      this.formatLabel = label;
      this.flow = 'scrolled';
    }

    async readText() {
      const bytes = await this.loadBytes();
      if (bytes.length > MAX_TEXT_BYTES) throw new Error(`This ${this.formatLabel} exceeds the safe 64 MB text limit.`);
      return decode(bytes);
    }

    async buildSections() {
      const text = await this.readText();
      if (!text.trim()) throw new Error(`This ${this.formatLabel} is empty.`);
      return [{
        id: 'section-1',
        label: this.record.title || this.formatLabel,
        depth: 0,
        html: `<pre class="expansion-pre">${escape(text)}</pre>`
      }];
    }
  }

  class CsvAdapter extends TextAdapter {
    constructor(host, record) {
      super(host, record, 'csv', 'spreadsheet');
    }

    async buildSections() {
      const text = await this.readText();
      const delimiter = this.format === 'tsv' || /\.tsv$/i.test(this.record.originalName || '') ? '\t' : detectDelimiter(text);
      const rows = parseDelimited(text, delimiter).slice(0, MAX_ROWS);
      if (!rows.length) throw new Error('This spreadsheet contains no readable rows.');
      const [header, ...body] = rows;
      const headHtml = header.map(cell => `<th>${escape(cell)}</th>`).join('');
      const bodyHtml = body.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('');
      return [{
        id: 'sheet-1',
        label: this.record.title || 'Spreadsheet',
        depth: 0,
        html: `<div class="expansion-table-wrap"><table class="expansion-table"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>`
      }];
    }
  }

  class StructuredAdapter extends TextAdapter {
    constructor(host, record) {
      super(host, record, record.format, 'structured document');
    }

    _mount() {
      super._mount();
      const content = this.element?.querySelector('.json-tree');
      if (!content || this.parsedJson === undefined) return;

      this.viewport?.classList.add('is-page-document', 'is-json-document');
      this.element?.classList.add('is-page-document', 'is-json-document');
      this.jsonViewMode = 'tree';

      const doc = this.element.ownerDocument;
      const toolbar = doc.createElement('div');
      toolbar.className = 'json-page-toolbar';

      const topRow = doc.createElement('div');
      topRow.className = 'json-toolbar-row';

      const modeGroup = doc.createElement('div');
      modeGroup.className = 'json-mode-group';
      const modes = [
        ['tree', 'Tree'],
        ['pretty', 'Pretty'],
        ['minified', 'Minified']
      ];
      const modeButtons = new Map();

      const actionGroup = doc.createElement('div');
      actionGroup.className = 'json-action-group';
      const filterInput = doc.createElement('input');
      filterInput.type = 'search';
      filterInput.className = 'json-filter-input';
      filterInput.placeholder = 'Filter keys or values…';
      filterInput.setAttribute('aria-label', 'Filter JSON keys or values');

      const expandBtn = doc.createElement('button');
      expandBtn.type = 'button';
      expandBtn.className = 'json-tool-btn';
      expandBtn.textContent = 'Expand all';

      const collapseBtn = doc.createElement('button');
      collapseBtn.type = 'button';
      collapseBtn.className = 'json-tool-btn';
      collapseBtn.textContent = 'Collapse all';

      actionGroup.append(filterInput, expandBtn, collapseBtn);
      topRow.append(modeGroup, actionGroup);

      const pathBar = doc.createElement('div');
      pathBar.className = 'json-path-bar';
      const pathLabel = doc.createElement('span');
      pathLabel.className = 'json-path-label';
      pathLabel.textContent = 'Path:';
      const pathCode = doc.createElement('code');
      pathCode.className = 'json-path-value';
      pathCode.textContent = '$';
      const copyPathBtn = doc.createElement('button');
      copyPathBtn.type = 'button';
      copyPathBtn.className = 'json-tool-btn';
      copyPathBtn.textContent = 'Copy path';
      const filterStatus = doc.createElement('span');
      filterStatus.className = 'json-filter-status';
      pathBar.append(pathLabel, pathCode, copyPathBtn, filterStatus);

      toolbar.append(topRow, pathBar);
      content.parentElement?.insertBefore(toolbar, content);

      const applyTreeFilter = (rawQuery) => {
        const query = String(rawQuery || '').trim().toLowerCase();
        const leaves = Array.from(content.querySelectorAll('.json-tree-value'));
        const nodes = Array.from(content.querySelectorAll('.json-tree-node'));
        if (!query) {
          for (const leaf of leaves) leaf.classList.remove('is-filtered-out', 'is-filter-match');
          const rootNode = content.firstElementChild;
          for (const node of nodes) {
            node.classList.remove('is-filtered-out');
            node.open = node === rootNode || node.parentElement?.parentElement === rootNode;
          }
          filterStatus.textContent = '';
          return;
        }
        for (const node of nodes) {
          node.classList.add('is-filtered-out');
          node.open = false;
        }
        let matches = 0;
        for (const leaf of leaves) {
          const text = (leaf.textContent || '').toLowerCase();
          const matched = text.includes(query);
          leaf.classList.toggle('is-filtered-out', !matched);
          leaf.classList.toggle('is-filter-match', matched);
          if (matched) {
            matches++;
            let ancestor = leaf.parentElement?.closest('details.json-tree-node');
            while (ancestor && content.contains(ancestor)) {
              ancestor.classList.remove('is-filtered-out');
              ancestor.open = true;
              ancestor = ancestor.parentElement?.closest('details.json-tree-node');
            }
          }
        }
        for (const node of nodes) {
          const summary = node.querySelector(':scope > summary');
          if (summary && (summary.textContent || '').toLowerCase().includes(query)) {
            matches++;
            let ancestor = node;
            while (ancestor && content.contains(ancestor)) {
              ancestor.classList.remove('is-filtered-out');
              ancestor.open = true;
              ancestor = ancestor.parentElement?.closest('details.json-tree-node');
            }
          }
        }
        filterStatus.textContent = matches ? `${matches} match${matches === 1 ? '' : 'es'}` : 'No matches';
      };

      const renderMode = (mode) => {
        this.jsonViewMode = mode;
        for (const [key, btn] of modeButtons.entries()) {
          const active = key === mode;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        const treeControlsVisible = mode === 'tree';
        filterInput.hidden = !treeControlsVisible;
        expandBtn.hidden = !treeControlsVisible;
        collapseBtn.hidden = !treeControlsVisible;
        if (mode === 'tree') {
          content.innerHTML = renderJsonTree(this.parsedJson, '$', 0, { nodes: 0 });
          applyTreeFilter(filterInput.value);
        } else if (mode === 'pretty') {
          filterStatus.textContent = '';
          content.innerHTML = `<pre class="expansion-code json-raw-pre">${escape(JSON.stringify(this.parsedJson, null, 2))}</pre>`;
        } else {
          filterStatus.textContent = '';
          content.innerHTML = `<pre class="expansion-code json-raw-pre is-minified">${escape(JSON.stringify(this.parsedJson))}</pre>`;
        }
      };

      for (const [key, label] of modes) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = `json-mode-btn${key === 'tree' ? ' is-active' : ''}`;
        btn.dataset.jsonMode = key;
        btn.setAttribute('aria-pressed', key === 'tree' ? 'true' : 'false');
        btn.textContent = label;
        btn.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          renderMode(key);
        });
        modeButtons.set(key, btn);
        modeGroup.appendChild(btn);
      }

      filterInput.addEventListener('input', () => {
        if (this.jsonViewMode !== 'tree') renderMode('tree');
        applyTreeFilter(filterInput.value);
      });

      expandBtn.addEventListener('click', (event) => {
        event.preventDefault();
        for (const node of content.querySelectorAll('details.json-tree-node')) node.open = true;
      });

      collapseBtn.addEventListener('click', (event) => {
        event.preventDefault();
        for (const node of content.querySelectorAll('details.json-tree-node')) {
          node.open = node.parentElement === content;
        }
      });

      content.addEventListener('click', (event) => {
        const target = event.target.closest?.('[data-json-path]');
        if (!target) return;
        const selected = target.getAttribute('data-json-path') || '$';
        pathCode.textContent = selected;
        for (const active of content.querySelectorAll('.is-selected-path')) active.classList.remove('is-selected-path');
        target.classList.add('is-selected-path');
      });

      copyPathBtn.addEventListener('click', async (event) => {
        event.preventDefault();
        const text = pathCode.textContent || '$';
        const desktop = typeof window !== 'undefined' ? (window.liruneDesktop || window.noveraDesktop) : null;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            const res = await desktop?.writeClipboardText?.(text);
            if (!res?.success) throw new Error(res?.error || 'Clipboard unavailable');
          }
          copyPathBtn.textContent = 'Copied';
          setTimeout(() => { copyPathBtn.textContent = 'Copy path'; }, 1400);
        } catch (_err) {
          try {
            const res = await desktop?.writeClipboardText?.(text);
            if (res?.success) {
              copyPathBtn.textContent = 'Copied';
              setTimeout(() => { copyPathBtn.textContent = 'Copy path'; }, 1400);
              return;
            }
          } catch (_fallbackErr) { /* handled below */ }
          if (typeof Utils !== 'undefined' && typeof Utils.toast === 'function') {
            Utils.toast('Could not copy to clipboard', 'error');
          }
          copyPathBtn.textContent = 'Copy failed';
          setTimeout(() => { copyPathBtn.textContent = 'Copy path'; }, 1400);
        }
      });
    }

    async buildSections() {
      const raw = await this.readText();
      let content = raw;
      if (this.format === 'json') {
        try {
          const parsed = JSON.parse(raw);
          this.parsedJson = parsed;
          this.jsonViewMode = 'tree';
          const rootCount = Array.isArray(parsed)
            ? `${parsed.length} items`
            : (parsed && typeof parsed === 'object' ? `${Object.keys(parsed).length} keys` : typeof parsed);
          return [{
            id: 'section-1',
            label: this.record.title || 'JSON',
            depth: 0,
            html: `<article class="doc-page-card json-page-card" data-page-number="1"><div class="doc-page-content"><div class="json-page-header"><span class="json-format-pill">JSON</span><span class="json-doc-summary">${escape(rootCount)}</span></div><div class="json-tree">${renderJsonTree(parsed, '$', 0, { nodes: 0 })}</div></div><div class="doc-page-footer">Page 1 of 1</div></article>`
          }];
        } catch { /* preserve malformed JSON for reading */ }
      }
      return [{
        id: 'section-1',
        label: this.record.title || this.format.toUpperCase(),
        depth: 0,
        html: `<pre class="expansion-code">${escape(content)}</pre>`
      }];
    }
  }

  function decodeQuotedPrintableBytes(raw) {
    const cleaned = String(raw || '').replace(/=\r?\n/g, '');
    const bytes = [];
    for (let i = 0; i < cleaned.length; i++) {
      if (cleaned[i] === '=' && /^[0-9a-f]{2}$/i.test(cleaned.slice(i + 1, i + 3))) {
        bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(cleaned.charCodeAt(i) & 0xff);
      }
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
  }

  function decodeBase64Utf8(raw) {
    try {
      const bin = atob(String(raw || '').replace(/\s+/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } catch {
      return String(raw || '');
    }
  }

  function parseMimePart(rawText, depth = 0) {
    const split = rawText.search(/\r?\n\r?\n/);
    const headerBlock = split >= 0 ? rawText.slice(0, split) : rawText;
    const bodyText = split >= 0 ? rawText.slice(split).replace(/^\r?\n\r?\n/, '') : '';
    const headers = {};
    let lastKey = '';
    for (const line of headerBlock.split(/\r?\n/)) {
      if (/^[ \t]/.test(line) && lastKey) {
        headers[lastKey] = `${headers[lastKey]} ${line.trim()}`;
      } else {
        const match = /^([^:]+):\s*(.*)$/.exec(line);
        if (match) {
          lastKey = match[1].toLowerCase().trim();
          headers[lastKey] = match[2].trim();
        }
      }
    }
    const contentType = headers['content-type'] || 'text/plain';
    const encoding = (headers['content-transfer-encoding'] || '').toLowerCase();
    const boundary = contentType.match(/boundary="?([^";\r\n]+)"?/i)?.[1];
    const result = { headers, text: '', html: '', cidImages: new Map(), attachments: [] };

    if (boundary && depth < 6) {
      for (const part of bodyText.split(`--${boundary}`)) {
        const trimmed = part.trim();
        if (!trimmed || trimmed === '--') continue;
        const sub = parseMimePart(trimmed, depth + 1);
        if (sub.html && !result.html) result.html = sub.html;
        if (sub.text && !result.text) result.text = sub.text;
        for (const [cid, uri] of sub.cidImages) result.cidImages.set(cid, uri);
        result.attachments.push(...sub.attachments);
      }
      return result;
    }

    const disposition = headers['content-disposition'] || '';
    const fileMatch = disposition.match(/filename="?([^";\r\n]+)"?/i) || contentType.match(/name="?([^";\r\n]+)"?/i);
    const mimeMatch = contentType.match(/^([^;\s]+)/i);
    const mime = (mimeMatch?.[1] || 'text/plain').toLowerCase();
    const cid = (headers['content-id'] || '').replace(/[<>]/g, '').trim();

    if (/^image\/(jpeg|jpg|png|gif|webp|bmp)$/i.test(mime) && encoding === 'base64') {
      const cleanB64 = bodyText.replace(/\s+/g, '');
      if (cleanB64.length <= 4 * 1024 * 1024) {
        const uri = `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${cleanB64}`;
        if (cid) result.cidImages.set(cid, uri);
        if (headers['content-location']) result.cidImages.set(headers['content-location'].trim(), uri);
      }
      if (fileMatch) result.attachments.push({ name: fileMatch[1], mime });
      return result;
    }

    if (/attachment/i.test(disposition) && fileMatch) {
      result.attachments.push({ name: fileMatch[1], mime });
      return result;
    }

    let decoded = bodyText;
    if (encoding === 'quoted-printable') decoded = decodeQuotedPrintableBytes(bodyText);
    else if (encoding === 'base64') decoded = decodeBase64Utf8(bodyText);

    if (mime.includes('text/html')) result.html = decoded;
    else if (mime.includes('text/plain') || !mime.includes('/')) result.text = decoded;
    return result;
  }

  class EmailAdapter extends TextAdapter {
    constructor(host, record) {
      super(host, record, record.format, 'email document');
    }

    async buildSections() {
      const raw = await this.readText();
      const rawMessages = this.format === 'mbox'
        ? raw.split(/\r?\n(?=From\s)/).filter(chunk => chunk.trim().length > 10).slice(0, 500)
        : [raw];
      return rawMessages.map((rawMsg, index) => {
        const parsed = parseMimePart(rawMsg);
        const h = parsed.headers;
        const title = h.subject || `${this.record.title || 'Email'} ${rawMessages.length > 1 ? index + 1 : ''}`.trim();
        const headerHtml = ['from', 'to', 'cc', 'date', 'subject']
          .filter(key => h[key])
          .map(key => `<p><strong>${escape(key)}:</strong> ${escape(h[key])}</p>`)
          .join('');
        let htmlBody = parsed.html || '';
        for (const [cid, dataUri] of parsed.cidImages) {
          htmlBody = htmlBody.split(`cid:${cid}`).join(dataUri).split(cid).join(dataUri);
        }
        const safeBody = htmlBody
          ? DocumentAdapter.sanitizeHtml(htmlBody, { allowRemote: false })
          : `<pre>${escape(parsed.text || rawMsg)}</pre>`;
        const attHtml = parsed.attachments.length
          ? `<div class="email-attachments"><strong>Attachments (${parsed.attachments.length}):</strong> ${parsed.attachments.map(a => escape(`${a.name} (${a.mime})`)).join(', ')}</div>`
          : '';
        return {
          id: `message-${index + 1}`,
          label: title,
          depth: 0,
          html: `<article class="expansion-message"><header>${headerHtml}</header>${safeBody}${attHtml}</article>`
        };
      });
    }
  }

  class ContactCalendarAdapter extends TextAdapter {
    constructor(host, record) {
      super(host, record, record.format, record.format === 'ics' ? 'calendar file' : 'contact file');
    }

    async buildSections() {
      const raw = await this.readText();
      const lines = unfoldContactLines(raw);
      if (this.format === 'vcf') {
        let photoBudget = 10 * 1024 * 1024;
        const cards = readContactComponents(lines, 'VCARD').map((properties, index) => {
          const fields = { name: 'Unnamed Contact', organization: '', title: '', phones: [], emails: [], addresses: [], notes: [], photo: '' };
          for (const item of properties) {
            const property = splitContactProperty(item);
            if (!property) continue;
            const value = unescapeContactText(property.value.trim());
            if (property.name === 'FN') fields.name = value;
            else if (property.name === 'ORG') fields.organization = value.replace(/;/g, ', ');
            else if (property.name === 'TITLE') fields.title = value;
            else if (property.name === 'TEL') fields.phones.push(value);
            else if (property.name === 'EMAIL') fields.emails.push(value);
            else if (property.name === 'ADR') fields.addresses.push(value.replace(/;/g, ', '));
            else if (property.name === 'NOTE') fields.notes.push(value);
            else if (property.name === 'PHOTO') {
              const mime = property.params.find(param => /^MEDIATYPE=image\/(?:jpeg|png|gif)$/i.test(param))?.split('=')[1]?.toLowerCase() ||
                (property.params.some(param => /^(?:TYPE=)?JPEG$/i.test(param)) ? 'image/jpeg' : property.params.some(param => /^(?:TYPE=)?PNG$/i.test(param)) ? 'image/png' : '');
              const data = property.value.replace(/[\r\n\t ]/g, '');
              if (mime && data.length <= Math.min(2_800_000, photoBudget) && /^[a-z\d+/]*={0,2}$/i.test(data)) {
                fields.photo = `data:${mime};base64,${data}`;
                photoBudget -= data.length;
              }
            }
          }
          const textField = (label, values) => values.length ? `<p><strong>${label}:</strong> ${values.map(escape).join(', ')}</p>` : '';
          return `<article class="expansion-message"><h3>${index + 1}. ${escape(fields.name)}</h3>${fields.photo ? `<img src="${fields.photo}" alt="" width="88" height="88">` : ''}${fields.title ? `<p>${escape(fields.title)}</p>` : ''}${fields.organization ? `<p>${escape(fields.organization)}</p>` : ''}${textField('Phone', fields.phones)}${textField('Email', fields.emails)}${textField('Address', fields.addresses)}${textField('Notes', fields.notes)}</article>`;
        });
        if (!cards.length) throw new Error('This contact file contains no vCard entries.');
        return [{ id: 'contacts', label: this.record.title || 'Contacts', depth: 0, html: cards.join('') }];
      }
      const events = readContactComponents(lines, 'VEVENT').map((properties, index) => {
        const event = { summary: 'Untitled Event', start: '', end: '', location: '', description: '', status: '', recurrence: '' };
        for (const item of properties) {
          const property = splitContactProperty(item);
          if (!property) continue;
          const value = unescapeContactText(property.value.trim());
          const timezone = property.params.find(param => param.startsWith('TZID='))?.slice(5);
          if (property.name === 'SUMMARY') event.summary = value;
          else if (property.name === 'DTSTART') event.start = timezone ? `${value} (${timezone})` : value;
          else if (property.name === 'DTEND') event.end = timezone ? `${value} (${timezone})` : value;
          else if (property.name === 'LOCATION') event.location = value;
          else if (property.name === 'DESCRIPTION') event.description = value;
          else if (property.name === 'STATUS') event.status = value;
          else if (property.name === 'RRULE') event.recurrence = value;
        }
        return `<article class="expansion-message"><h3>${index + 1}. ${escape(event.summary)}</h3>${event.start || event.end ? `<p><strong>Time:</strong> ${escape(event.start)}${event.end ? ` – ${escape(event.end)}` : ''}</p>` : ''}${event.location ? `<p><strong>Location:</strong> ${escape(event.location)}</p>` : ''}${event.recurrence ? `<p><strong>Repeats:</strong> ${escape(event.recurrence)}</p>` : ''}${event.status ? `<p><strong>Status:</strong> ${escape(event.status)}</p>` : ''}${event.description ? `<pre>${escape(event.description)}</pre>` : ''}</article>`;
      });
      if (!events.length) throw new Error('This calendar file contains no calendar events.');
      return [{ id: 'events', label: this.record.title || 'Calendar', depth: 0, html: events.join('') }];
    }
  }

  function unfoldContactLines(raw) {
    return raw.replace(/\r?\n[ \t]/g, '').split(/\r\n|\n|\r/);
  }

  function splitContactProperty(line) {
    let quoted = false;
    let colon = -1;
    for (let index = 0; index < line.length; index++) {
      if (line[index] === '"' && line[index - 1] !== '\\') quoted = !quoted;
      else if (line[index] === ':' && !quoted) { colon = index; break; }
    }
    if (colon <= 0) return null;
    const [rawName = '', ...params] = line.slice(0, colon).split(';');
    return { name: rawName.split('.').pop().toUpperCase(), params: params.map(value => value.toUpperCase()), value: line.slice(colon + 1).slice(0, 100_000) };
  }

  function unescapeContactText(value) {
    return value.replace(/\\([nN,;\\])/g, (_match, escaped) => escaped.toLowerCase() === 'n' ? '\n' : escaped);
  }

  function readContactComponents(lines, componentName) {
    const components = [];
    let current = null;
    for (const line of lines) {
      if (line.trim().toUpperCase() === `BEGIN:${componentName}`) current = [];
      else if (line.trim().toUpperCase() === `END:${componentName}` && current) {
        components.push(current);
        current = null;
        if (components.length >= 1000) break;
      } else if (current) current.push(line);
    }
    return components;
  }

  class PackageTextAdapter extends DocumentAdapter.Adapter {
    constructor(host, record, format, label) {
      super(host, record);
      this.format = format;
      this.formatLabel = label;
      this.flow = 'scrolled';
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (bytes.length > MAX_TEXT_BYTES) throw new Error(`This ${this.formatLabel} exceeds the safe 64 MB limit.`);
      if (typeof JSZip === 'undefined') throw new Error('ZIP support is unavailable in this build.');
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const files = Object.values(zip.files).filter(file => !file.dir);
      const textFiles = files.filter(file => /\.(xml|rels|txt|html|xhtml)$/i.test(file.name)).slice(0, 100);
      const sections = [];
      for (const file of textFiles) {
        const source = await file.async('text');
        const plain = Utils.stripTagsToText(source);
        if (plain) sections.push({ id: file.name, label: file.name, depth: 0, html: `<h3>${escape(file.name)}</h3><p>${escape(plain)}</p>` });
      }

      if (!sections.length) throw new Error(`This ${this.formatLabel} contains no readable content.`);
      return sections;
    }
  }

  class XlsbAdapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.flow = 'scrolled';
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (bytes.length > MAX_TEXT_BYTES) throw new Error('This binary Excel workbook exceeds the safe 64 MB limit.');
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const workbook = window.liruneDesktop?.parseXlsb
        ? await window.liruneDesktop.parseXlsb(arrayBuffer)
        : await (async () => {
            const { parseXlsb } = await import('../../node_modules/xlsb-parser/dist/index.js');
            return await parseXlsb(bytes, { maxRowsPerSheet: MAX_ROWS, maxZipBytes: MAX_TEXT_BYTES });
          })();
      if (!workbook || !workbook.sheets) throw new Error('Failed to parse binary Excel workbook.');
      const sections = workbook.sheets.map((sheet) => {
        const rows = sheet.rows.map((row) => {
          const indexes = Object.keys(row.cols).map(Number).filter((index) => index >= 0 && index < 100);
          const width = indexes.length ? Math.max(...indexes) + 1 : 0;
          return Array.from({ length: width }, (_, index) => {
            const cell = row.cols[index];
            return escape(cell ? (cell.dateValue ?? cell.v ?? cell.err ?? '') : '');
          });
        });
        const [header = [], ...body] = rows;
        return {
          id: `sheet-${sheet.name}`,
          label: sheet.name,
          depth: 0,
          html: `<h3>${escape(sheet.name)}</h3><div class="expansion-table-wrap"><table class="expansion-table"><thead><tr>${header.map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        };
      });
      if (!sections.length) throw new Error('This binary Excel workbook contains no readable sheets.');
      return sections;
    }
  }

  function detectDelimiter(text) {
    const candidates = [',', '\t', ';', '|'];
    return candidates.reduce((best, candidate) => {
      const current = (text.slice(0, 8192).match(new RegExp(candidate === '\t' ? '\\t' : `\\${candidate}`, 'g')) || []).length;
      const previous = (text.slice(0, 8192).match(new RegExp(best === '\t' ? '\\t' : `\\${best}`, 'g')) || []).length;
      return current > previous ? candidate : best;
    }, ',');
  }

  function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"') quoted = true;
      else if (char === delimiter) { row.push(cell); cell = ''; }
      else if (char === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += char;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  return {
    CsvAdapter: class extends CsvAdapter {},
    TsvAdapter: class extends CsvAdapter {},
    JsonAdapter: class extends StructuredAdapter {},
    XmlAdapter: class extends StructuredAdapter {},
    YamlAdapter: class extends StructuredAdapter {},
    LogAdapter: class extends StructuredAdapter {},
    EmlAdapter: class extends EmailAdapter {},
    MhtAdapter: class extends EmailAdapter {},
    MboxAdapter: class extends EmailAdapter {},
    VcfAdapter: class extends ContactCalendarAdapter {},
    IcsAdapter: class extends ContactCalendarAdapter {},
    SpreadsheetPackageAdapter: class extends PackageTextAdapter {},
    XlsbAdapter,
    PresentationPackageAdapter: class extends PackageTextAdapter {},
    IWorkPackageAdapter: class extends PackageTextAdapter {},
    XpsPackageAdapter: class extends PackageTextAdapter {}
  };
})();
