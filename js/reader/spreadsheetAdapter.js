/**
 * Lirune Reader - bounded, read-only spreadsheet adapter.
 * Parses XLSX-family Open XML workbooks and ODS tables without executing
 * formulas, macros, relationships, or embedded active content.
 */
const SpreadsheetAdapter = (() => {
  const MAX_ROWS = 5000;
  const MAX_COLS = 100;
  const MAX_BYTES = 64 * 1024 * 1024;

  const escape = value => Utils.escapeHTML(String(value ?? ''));
  const decodeXml = value => Utils.decodeXmlEntities(value);

  function spreadsheetColumnIndex(reference) {
    const letters = String(reference || '').match(/[A-Z]+/i)?.[0]?.toUpperCase();
    if (!letters) return -1;
    let index = 0;
    for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
    return index - 1;
  }

  function rowsToHtml(name, rows) {
    const [header = [], ...body] = rows;
    return `<section class="spreadsheet-sheet"><h3>${escape(name)}</h3><div class="expansion-table-wrap"><table class="expansion-table"><thead><tr>${header.map((cell, index) => `<th>${escape(cell || `Col ${index + 1}`)}</th>`).join('')}</tr></thead><tbody>${body.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  }

  function parseRows(xml, sharedStrings) {
    const rows = [];
    const rowMatches = xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/gi);
    for (const rowMatch of rowMatches) {
      const rowNumber = Number(rowMatch[1].match(/\br="(\d+)"/i)?.[1]) || rows.length + 1;
      if (rowNumber > MAX_ROWS) break;
      const rowIndex = rowNumber - 1;
      const row = rows[rowIndex] || [];
      let nextColumn = 0;
      for (const cellMatch of rowMatch[2].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
        const attrs = cellMatch[1];
        const referencedColumn = spreadsheetColumnIndex(attrs.match(/\br="([A-Z]+\d+)"/i)?.[1]);
        const columnIndex = referencedColumn >= 0 ? referencedColumn : nextColumn;
        nextColumn = columnIndex + 1;
        if (columnIndex >= MAX_COLS) continue;
        const content = cellMatch[2];
        const value = content.match(/<v>([\s\S]*?)<\/v>/i)?.[1];
        const inline = content.match(/<t\b[^>]*>([\s\S]*?)<\/t>/i)?.[1];
        let cell = inline === undefined ? decodeXml(value) : decodeXml(inline);
        if (attrs.includes('t="s"') && value !== undefined) cell = sharedStrings[Number(value)] || '';
        row[columnIndex] = cell.trim();
      }
      rows[rowIndex] = row;
    }
    return Array.from({ length: rows.length }, (_, index) => rows[index] || []);
  }

  async function parseOpenXml(zip) {
    const sharedStrings = [];
    const sharedFile = zip.file('xl/sharedStrings.xml');
    if (sharedFile) {
      const xml = await sharedFile.async('text');
      for (const item of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)) {
        sharedStrings.push([...item[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)]
          .map(match => decodeXml(match[1])).join(''));
      }
    }
    const names = [];
    const workbook = zip.file('xl/workbook.xml');
    if (workbook) {
      const xml = await workbook.async('text');
      for (const match of xml.matchAll(/<sheet\b[^>]*\bname="([^"]+)"/gi)) names.push(decodeXml(match[1]));
    }
    const sheetFiles = Object.keys(zip.files)
      .filter(name => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
      .sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
    const sheets = [];
    for (let index = 0; index < sheetFiles.length; index++) {
      const file = zip.file(sheetFiles[index]);
      if (!file) continue;
      sheets.push({ name: names[index] || `Sheet ${index + 1}`, rows: parseRows(await file.async('text'), sharedStrings) });
    }
    return sheets;
  }

  async function parseOds(zip) {
    const file = zip.file('content.xml');
    if (!file) throw new Error('Invalid ODS: missing content.xml.');
    const xml = await file.async('text');
    const sheets = [];
    for (const table of xml.matchAll(/<table:table\b[^>]*\btable:name="([^"]+)"[^>]*>([\s\S]*?)<\/table:table>/gi)) {
      const rows = [];
      for (const rowMatch of table[2].matchAll(/<table:table-row\b([^>]*)>([\s\S]*?)<\/table:table-row>/gi)) {
        if (rows.length >= MAX_ROWS) break;
        const row = [];
        const repeatRows = Math.min(MAX_ROWS - rows.length, Math.max(1, Number(rowMatch[1].match(/table:number-rows-repeated="(\d+)"/)?.[1]) || 1));
        for (const cell of rowMatch[2].matchAll(/<table:table-cell\b([^>]*)>([\s\S]*?)<\/table:table-cell>/gi)) {
          if (row.length >= MAX_COLS) break;
          const repeatColumns = Math.min(MAX_COLS - row.length, Math.max(1, Number(cell[1].match(/table:number-columns-repeated="(\d+)"/)?.[1]) || 1));
          const value = decodeXml(Utils.stripTagsToText(cell[2].match(/<text:p[^>]*>([\s\S]*?)<\/text:p>/i)?.[1]));
          for (let repeat = 0; repeat < repeatColumns; repeat++) row.push(value);
        }
        for (let repeat = 0; repeat < repeatRows; repeat++) rows.push([...row]);
      }
      sheets.push({ name: decodeXml(table[1]), rows });
    }
    return sheets;
  }

  class Adapter extends DocumentAdapter.Adapter {
    constructor(host, record) {
      super(host, record);
      this.format = record.format;
      this.flow = 'scrolled';
      this.capabilities = { ...this.capabilities, paginate: false };
      this.sheetsData = [];
      this.activeSheetIndex = 0;
    }

    _mount() {
      super._mount();
      if (!this.sheetsData?.length || !this.element) return;
      const toolbar = document.createElement('div');
      toolbar.className = 'spreadsheet-toolbar';
      const tabsHtml = this.sheetsData.map((sheet, idx) =>
        `<button type="button" class="sheet-tab-btn${idx === 0 ? ' active' : ''}" data-sheet-index="${idx}">${escape(sheet.name)}</button>`
      ).join('');
      toolbar.innerHTML = `<div class="sheet-tabs">${tabsHtml}</div><div class="sheet-tools"><input type="search" class="sheet-filter-input" placeholder="Filter rows…"><button type="button" class="sheet-export-csv">Export CSV</button></div>`;
      this.element.prepend(toolbar);

      const syncActiveSheet = (filter = '') => {
        const needle = filter.trim().toLowerCase();
        this.element.querySelectorAll('.spreadsheet-sheet').forEach((sheetEl, idx) => {
          const isCurrent = idx === this.activeSheetIndex;
          sheetEl.hidden = !isCurrent;
          if (!isCurrent) return;
          sheetEl.querySelectorAll('tbody tr').forEach(tr => {
            tr.hidden = Boolean(needle && !(tr.textContent || '').toLowerCase().includes(needle));
          });
        });
      };
      syncActiveSheet();

      toolbar.addEventListener('click', event => {
        const tab = event.target instanceof Element ? event.target.closest('.sheet-tab-btn') : null;
        if (tab) {
          this.activeSheetIndex = Number(tab.dataset.sheetIndex) || 0;
          toolbar.querySelectorAll('.sheet-tab-btn').forEach(btn => btn.classList.toggle('active', btn === tab));
          syncActiveSheet(toolbar.querySelector('.sheet-filter-input')?.value || '');
          return;
        }
        if (event.target instanceof Element && event.target.closest('.sheet-export-csv')) {
          const sheet = this.sheetsData[this.activeSheetIndex];
          if (!sheet) return;
          const csv = sheet.rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${String(sheet.name || 'sheet').replace(/[^\w.-]/g, '_')}.csv`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      });

      toolbar.querySelector('.sheet-filter-input')?.addEventListener('input', event => {
        syncActiveSheet(event.target.value || '');
      });
    }

    async buildSections() {
      const bytes = await this.loadBytes();
      if (bytes.length > MAX_BYTES) throw new Error('This spreadsheet exceeds the safe 64 MB limit.');
      if (typeof JSZip === 'undefined') throw new Error('Spreadsheet ZIP support is unavailable.');
      const zip = await JSZip.loadAsync(bytes);
      if (typeof DocumentAdapter !== 'undefined' && DocumentAdapter.validateZipBudget) {
        await DocumentAdapter.validateZipBudget(zip);
      }
      const sheets = this.format === 'ods' ? await parseOds(zip) : await parseOpenXml(zip);
      this.sheetsData = sheets.filter(sheet => sheet.rows.length);
      const sections = this.sheetsData.map(sheet => ({
        id: `sheet-${sheet.name}`,
        label: sheet.name,
        depth: 0,
        html: rowsToHtml(sheet.name, sheet.rows)
      }));
      if (!sections.length) throw new Error('This spreadsheet contains no readable sheets.');
      return sections;
    }
  }

  return { Adapter };
})();
