const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');

const root = path.resolve(__dirname, '..');
const CoverPreview = require('../js/library/coverPreview.js');

test('Reader toolbar keeps .toolbar-center inside flex bounds without overlapping .toolbar-actions', () => {
  const readerCss = fs.readFileSync(path.join(root, 'css/reader.css'), 'utf8');
  const centerBlock = readerCss.slice(
    readerCss.indexOf('.toolbar-center {'),
    readerCss.indexOf('.toolbar-right')
  );
  assert.ok(!centerBlock.includes('position: absolute'), '.toolbar-center must participate in flex flow, not position: absolute');
  assert.ok(centerBlock.includes('flex: 1 1 0'), '.toolbar-center must flex between left and right toolbars');
  assert.ok(centerBlock.includes('overflow: hidden'), '.toolbar-center must clip overflow cleanly');
});

test('Settings nav tabs are centered with symmetric spacing', () => {
  const panelsCss = fs.readFileSync(path.join(root, 'css/panels.css'), 'utf8');
  const navBlock = panelsCss.slice(
    panelsCss.indexOf('.full-settings-nav {'),
    panelsCss.indexOf('.full-settings-nav-item {')
  );
  assert.ok(navBlock.includes('justify-content: center'), '.full-settings-nav must center items horizontally');
});

test('Library search row and modals hide scroll shadows on idle and reveal only while scrolling', () => {
  const libraryCss = fs.readFileSync(path.join(root, 'css/library.css'), 'utf8');
  const compCss = fs.readFileSync(path.join(root, 'css/components.css'), 'utf8');
  const utilsJs = fs.readFileSync(path.join(root, 'js/utils.js'), 'utf8');

  assert.ok(libraryCss.includes('.library-search-row {') && libraryCss.includes('box-shadow: none;'), 'Idle .library-search-row must not show shadow');
  assert.ok(libraryCss.includes('#library-view.is-scrolling .library-search-row'), 'Shadow must reveal only when #library-view.is-scrolling');
  const libFadeBlock = libraryCss.slice(
    libraryCss.indexOf('#lib-content:not(.is-empty-library)::before'),
    libraryCss.indexOf('#lib-content.is-loading')
  );
  assert.ok(libFadeBlock.includes('opacity: 0;'), 'Idle #lib-content scroll edge fade must stay hidden');
  assert.ok(libFadeBlock.includes('#library-view.is-scrolling #lib-content:not(.is-empty-library)::before') && libFadeBlock.includes('opacity: 1;'), '#lib-content scroll edge fade must reveal only while scrolling');
  assert.ok(compCss.includes('.modal.is-scrolling .modal-header') && compCss.includes('.modal.is-scrolling .modal-footer'), 'Modal scroll shadow must only show while .modal.is-scrolling');
  assert.ok(utilsJs.includes('bindScrollShadow'), 'Utils must expose shared bindScrollShadow helper');
});

test('CoverPreview extracts first-page snippets for Markdown, JSON, XLSX, and DOCX', async () => {
  const mdBuf = Buffer.from('---\ntitle: Field Notes\nauthor: Ada\n---\n# Opening Chapter\nFirst paragraph of the document.\nSecond line here.', 'utf8');
  const mdSnippet = await CoverPreview.extractPreviewSnippet(mdBuf, 'md', { originalName: 'notes.md' });
  assert.equal(mdSnippet.extracted.title, 'Field Notes');
  assert.equal(mdSnippet.extracted.author, 'Ada');
  assert.ok(mdSnippet.lines.some(line => line.includes('First paragraph of the document.')));

  const jsonBuf = Buffer.from('{"basics":{"name":"Lirune Reader","role":"Offline Library"}}', 'utf8');
  const jsonSnippet = await CoverPreview.extractPreviewSnippet(jsonBuf, 'json', { originalName: 'resume.json' });
  assert.equal(jsonSnippet.kind, 'code');
  assert.ok(jsonSnippet.lines.length >= 3 && jsonSnippet.lines.some(l => l.includes('"name": "Lirune Reader"')));

  const xlsxZip = new JSZip();
  xlsxZip.file('xl/workbook.xml', '<workbook><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/></sheets></workbook>');
  xlsxZip.file('xl/sharedStrings.xml', '<sst><si><t>Category</t></si><si><t>Amount</t></si><si><t>Books</t></si></sst>');
  xlsxZip.file('xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>42</v></c></row></sheetData></worksheet>');
  const xlsxBuf = await xlsxZip.generateAsync({ type: 'nodebuffer' });
  const xlsxSnippet = await CoverPreview.extractPreviewSnippet(xlsxBuf, 'xlsx', { originalName: 'planning.xlsx' });
  assert.equal(xlsxSnippet.kind, 'sheet');
  assert.equal(xlsxSnippet.subtitle, 'Budget');
  assert.deepEqual(xlsxSnippet.tableRows[0].slice(0, 2), ['Category', 'Amount']);
  assert.deepEqual(xlsxSnippet.tableRows[1].slice(0, 2), ['Books', '42']);

  const docxZip = new JSZip();
  docxZip.file('word/media/watermark.png', Buffer.from('iVBORw0KGgo=', 'base64'));
  docxZip.file('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Annual Report Summary</w:t></w:r></w:p></w:body></w:document>');
  const docxBuf = await docxZip.generateAsync({ type: 'nodebuffer' });
  const zipLoaded = await JSZip.loadAsync(docxBuf);
  assert.equal(await CoverPreview.extractZipThumbnail(zipLoaded), null, 'word/media watermarks must not masquerade as document covers');
  const docxSnippet = await CoverPreview.extractPreviewSnippet(docxBuf, 'docx', { originalName: 'report.docx' });
  assert.equal(docxSnippet.kind, 'document');
  assert.ok(docxSnippet.lines.includes('Annual Report Summary'));

  const previewSrc = fs.readFileSync(path.join(root, 'js/library/coverPreview.js'), 'utf8');
  assert.ok(previewSrc.includes('whiteBg = true'), 'JPEG cover canvas encoding must composite onto white paper instead of black alpha');
});

test('Standalone image viewer CSS centers image inside viewport with safe overflow', () => {
  const readerCss = fs.readFileSync(path.join(root, 'css/reader.css'), 'utf8');
  assert.ok(readerCss.includes('.image-host {') && readerCss.includes('.image-viewport {'), 'reader.css must style .image-host and .image-viewport');
  const imgBlock = readerCss.slice(readerCss.indexOf('.image-viewport img {'));
  assert.ok(imgBlock.includes('margin: auto') && imgBlock.includes('object-fit: contain'), 'Standalone image must center safely via margin: auto and object-fit: contain');
});

test('CoverPreview strips tags safely and decodes XML entities in a single pass without double-unescaping', async () => {
  const html = Buffer.from('<script >ignored</script ><p>&amp;lt;b&amp;gt;Safe Title&amp;lt;/b&amp;gt;</p>', 'utf8');
  const snippet = await CoverPreview.extractPreviewSnippet(html, 'html', { originalName: 'note.html' });
  assert.equal(snippet.lines[0], '&lt;b&gt;Safe Title&lt;/b&gt;');
});
