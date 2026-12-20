const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');

const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
globalThis.DOMParser = DOMParser;
globalThis.XMLSerializer = XMLSerializer;
globalThis.JSZip = JSZip;
globalThis.ZipSafety = require('../../shared/zipSafety');

// Load DocumentAdapter
const docAdapterSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/documentAdapter.js'), 'utf8');
const DocumentAdapter = new Function(`
  const DOMParser = globalThis.DOMParser;
  const XMLSerializer = globalThis.XMLSerializer;
  const JSZip = globalThis.JSZip;
  ${docAdapterSrc}
  return DocumentAdapter;
`)();
globalThis.DocumentAdapter = DocumentAdapter;

// Load Formats
const BookFormat = require('../../js/formats.js');

// Load MobiAdapter
const mobiSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/mobiAdapter.js'), 'utf8');
const MobiAdapter = new Function(`
  const DocumentAdapter = globalThis.DocumentAdapter;
  ${mobiSrc}
  return MobiAdapter;
`)();

// Load LegacySpreadsheetAdapter
const xlsSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/legacySpreadsheetAdapter.js'), 'utf8');
const xlsModule = new Function(`
  ${xlsSrc}
  return LegacySpreadsheetAdapter;
`)();

// ─────────────────────────────────────────────────────────────────────────────
// WIN-SEC-01 & WIN-SEC-02: HTML Sanitization & Remote Resource Blocking
// ─────────────────────────────────────────────────────────────────────────────
test('WIN-SEC-01 & WIN-SEC-02: DocumentAdapter.sanitizeHtml with allowRemote: false', () => {
  const dirty = `
    <html>
      <head>
        <script>alert("exploit")</script>
        <style>body { background: url('https://evil.com/leak.png'); behavior: url(x); }</style>
      </head>
      <body>
        <a href="javascript:alert(1)" onclick="steal()">Click me</a>
        <a href="file:///etc/passwd">Local file link</a>
        <a href="https://example.com/legit">External link</a>
        <img src="https://tracking.com/beacon.gif" onerror="evil()" />
        <img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" />
        <iframe src="https://evil.com"></iframe>
        <object data="evil.swf"></object>
        <embed src="evil.pdf"></embed>
        <form action="https://evil.com"><input type="text" /></form>
        <p style="color: red; expression(alert(1));">Safe text content</p>
      </body>
    </html>
  `;

  const cleaned = DocumentAdapter.sanitizeHtml(dirty, { allowRemote: false });

  assert.ok(!cleaned.includes('<script'), 'Must drop script tag');
  assert.ok(!cleaned.includes('alert("exploit")'), 'Must drop script body');
  assert.ok(!cleaned.includes('<iframe'), 'Must drop iframe tag');
  assert.ok(!cleaned.includes('<object'), 'Must drop object tag');
  assert.ok(!cleaned.includes('<embed'), 'Must drop embed tag');
  assert.ok(!cleaned.includes('<form'), 'Must drop form tag');
  assert.ok(!cleaned.includes('onclick='), 'Must strip onclick attribute');
  assert.ok(!cleaned.includes('onerror='), 'Must strip onerror attribute');
  assert.ok(!cleaned.includes('javascript:'), 'Must strip javascript: URI');
  assert.ok(!cleaned.includes('file:///etc/passwd'), 'Must strip file: URI');
  assert.ok(!cleaned.includes('https://tracking.com/beacon.gif'), 'Must strip remote image URL when allowRemote is false');
  assert.ok(cleaned.includes('href="https://example.com/legit"'), 'Must keep safe external link target');
  assert.ok(cleaned.includes('rel="noopener noreferrer"'), 'Must add noopener noreferrer to external link');
  assert.ok(!cleaned.includes('expression('), 'Must strip CSS expression');
  assert.ok(!cleaned.includes('behavior:'), 'Must strip CSS behavior');
  assert.ok(cleaned.includes('Safe text content'), 'Must preserve safe paragraph text');
  assert.ok(cleaned.includes('data:image/png;base64,'), 'Must preserve safe raster data URI');
});

// ─────────────────────────────────────────────────────────────────────────────
// FIX 14: ZIP Archive Budget & Decompression Bomb Protection
// ─────────────────────────────────────────────────────────────────────────────
test('FIX 14: validateZipBudget enforces entry count, entry byte limit, and aggregate byte limit via streamed bytes', async () => {
  const makeFakeStreamEntry = (name, chunkSize, chunkCount) => ({
    name,
    dir: false,
    internalStream: () => {
      const handlers = {};
      return {
        on: (evt, fn) => { handlers[evt] = fn; },
        pause: () => {},
        resume: () => {
          queueMicrotask(() => {
            for (let i = 0; i < chunkCount; i++) {
              handlers.data?.(new Uint8Array(chunkSize));
            }
            handlers.end?.();
          });
        },
      };
    },
  });

  // Test entry count bound (> 20,000 entries)
  const fakeFiles = {};
  for (let i = 0; i < 20005; i++) {
    fakeFiles[`file_${i}.txt`] = { dir: false };
  }
  await assert.rejects(
    async () => DocumentAdapter.validateZipBudget({ files: fakeFiles }),
    /The archive contains too many entries/
  );

  // Test single entry size bound (> 64MB)
  await assert.rejects(
    async () => DocumentAdapter.validateZipBudget({
      files: { 'giant.txt': makeFakeStreamEntry('giant.txt', 16 * 1024 * 1024, 5) },
    }),
    /exceeds the maximum allowed size/
  );

  // Test total uncompressed size bound (> 512MB)
  const totalFiles = {};
  for (let i = 0; i < 9; i++) {
    totalFiles[`chunk_${i}.bin`] = makeFakeStreamEntry(`chunk_${i}.bin`, 30 * 1024 * 1024, 2);
  }
  await assert.rejects(
    async () => DocumentAdapter.validateZipBudget({ files: totalFiles }),
    /exceeds maximum size limit/
  );

  // Normal safe zip passes
  const safeZip = new JSZip();
  safeZip.file('doc.xml', '<doc>ok</doc>');
  safeZip.file('img.png', 'pngbytes');
  const loadedSafe = await JSZip.loadAsync(await safeZip.generateAsync({ type: 'nodebuffer' }));
  await assert.doesNotReject(async () => DocumentAdapter.validateZipBudget(loadedSafe));
});

// ─────────────────────────────────────────────────────────────────────────────
// WIN-001: Legacy XLS CFB Container Handling
// ─────────────────────────────────────────────────────────────────────────────
test('WIN-001: LegacySpreadsheetAdapter.parseWorkbook does not crash when cfb.find is a module function', () => {
  // Mock CFB container and module
  const mockContainer = {
    FileIndex: [
      { name: 'Root Entry', type: 5 },
      { name: 'Workbook', type: 2, content: new Uint8Array([0x09, 0x08, 0x08, 0x00]) }
    ]
  };
  const mockCfbModule = {
    find: (container, name) => {
      const entry = container.FileIndex.find((e) => e.name === name || e.name === name.replace('/', ''));
      return entry || null;
    }
  };

  const parsed = xlsModule.parseWorkbook(new Uint8Array(100), mockContainer, mockCfbModule);
  assert.ok(parsed, 'Workbook should parse successfully without cfb.find is not a function TypeError');
  assert.equal(Array.isArray(parsed), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// WIN-002 & WIN-SEC-03: MOBI HUFF Recursion and Decompression Limit
// ─────────────────────────────────────────────────────────────────────────────
test('WIN-002 & WIN-SEC-03: HuffReader.unpack enforces max recursion depth (64) and byte budget (64MB)', () => {
  const huffReader = Object.create(MobiAdapter.HuffReader.prototype);

  assert.throws(
    () => huffReader.unpack(new Uint8Array(10), 65),
    /recursion depth limit exceeded/
  );

  // Exceeded total uncompressed bytes
  huffReader.dict1 = new Array(256).fill({ terminal: true, codeLength: 8, maxCode: 255 });
  huffReader.dictionary = [{ bytes: new Uint8Array(100), isReference: false }];
  assert.throws(
    () => huffReader.unpack(new Uint8Array(10), 0, { totalBytes: 65 * 1024 * 1024 }),
    /decompressed size limit exceeded/
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// WIN-007 & WIN-008: Format Detection for OLE2 Subtypes and ZIP Containers
// ─────────────────────────────────────────────────────────────────────────────
test('WIN-007: OLE2 subtype sniffing correctly classifies msg, doc, xls, ppt, wps', async () => {
  // Helper to build OLE2 buffer with UTF-16LE stream name embedded
  function createOle2WithStream(streamName) {
    const buf = new Uint8Array(1024);
    // OLE2 header: D0 CF 11 E0 A1 B1 1A E1
    buf[0] = 0xD0; buf[1] = 0xCF; buf[2] = 0x11; buf[3] = 0xE0;
    buf[4] = 0xA1; buf[5] = 0xB1; buf[6] = 0x1A; buf[7] = 0xE1;
    // Embed stream name as UTF-16LE at offset 512
    const offset = 512;
    for (let i = 0; i < streamName.length; i++) {
      const code = streamName.charCodeAt(i);
      buf[offset + i * 2] = code & 0xFF;
      buf[offset + i * 2 + 1] = (code >> 8) & 0xFF;
    }
    return buf;
  }

  const msgRes = await BookFormat.detect('sample.bin', createOle2WithStream('__substg1.0').buffer);
  assert.equal(msgRes.id, 'msg');

  const docRes = await BookFormat.detect('sample.bin', createOle2WithStream('WordDocument').buffer);
  assert.equal(docRes.id, 'doc');

  const xlsRes = await BookFormat.detect('sample.bin', createOle2WithStream('Workbook').buffer);
  assert.equal(xlsRes.id, 'xls');

  const pptRes = await BookFormat.detect('sample.bin', createOle2WithStream('PowerPoint Document').buffer);
  assert.equal(pptRes.id, 'ppt');

  const wpsRes = await BookFormat.detect('sample.bin', createOle2WithStream('WPS Office Doc').buffer);
  assert.equal(wpsRes.id, 'wps');
});

test('Utils.stripTagsToText strips malformed script end tags and nested tags without leaving fragments', () => {
  const utilsSrc = fs.readFileSync(path.join(__dirname, '../../js/utils.js'), 'utf8');
  const Utils = new Function(`${utilsSrc}\nreturn Utils;`)();

  assert.equal(Utils.stripTagsToText('<script\t\n bar>alert(1)</script\t\n bar><p>Safe</p>'), 'Safe');
  assert.equal(Utils.stripTagsToText('<script>unclosed payload'), '');
  assert.equal(Utils.stripTagsToText('<scr<script>alert(1)</script>ipt>Body'), 'Body');
});

test('RtfAdapter unescapes backslash and brace escapes in a single pass without double-unescaping', async () => {
  const officeSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/officeAdapters.js'), 'utf8');
  const { RtfAdapter } = new Function(`
    const DocumentAdapter = globalThis.DocumentAdapter;
    ${officeSrc}
    return { RtfAdapter };
  `)();

  const adapter = new RtfAdapter.Adapter({}, { title: 'RTF Escapes' });
  adapter.loadBytes = async () => Buffer.from('{\\rtf1 Escaped \\\\ 123}\nLiteral \\\\{kept', 'utf8');
  const sections = await adapter.buildSections();
  assert.equal(sections.length, 1);
  assert.ok(sections[0].html.includes('Escaped \\ 123'), `Expected single backslash, got: ${sections[0].html}`);
  assert.ok(sections[0].html.includes('Literal \\{kept'), `Expected single-pass unescaped \\{kept, got: ${sections[0].html}`);
});

function createMockUtils() {
  return {
    escapeHTML: s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    escapeAttr: s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    decodeXmlEntities: s => String(s ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'),
    stripTagsToText: s => String(s ?? '').replace(/<[^>]+>/g, ''),
  };
}

test('PresentationAdapter renders PPTX speaker notes and structured tables', async () => {
  const Utils = createMockUtils();
  const presSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/presentationAdapter.js'), 'utf8');
  const PresentationAdapter = new Function(`
    const Utils = arguments[0];
    const DocumentAdapter = arguments[1];
    const JSZip = arguments[2];
    ${presSrc}
    return PresentationAdapter;
  `)(Utils, DocumentAdapter, JSZip);

  const zip = new JSZip();
  zip.file('ppt/presentation.xml', '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>');
  zip.file('ppt/slides/slide1.xml', '<p:sld><p:cSld><p:spTree><a:p><a:r><a:t>Quarter Review</a:t></a:r></a:p><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Metric</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>99%</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></p:spTree></p:cSld></p:sld>');
  zip.file('ppt/slides/_rels/slide1.xml.rels', '<Relationships><Relationship Id="rId2" Target="../notesSlides/notesSlide1.xml"/></Relationships>');
  zip.file('ppt/notesSlides/notesSlide1.xml', '<p:notes><a:t>Remind audience about offline safety.</a:t></p:notes>');

  const adapter = new PresentationAdapter.Adapter({}, { format: 'pptx', title: 'Deck' });
  adapter.loadBytes = async () => zip.generateAsync({ type: 'uint8array' });
  const sections = await adapter.buildSections();
  assert.equal(sections.length, 1);
  assert.ok(sections[0].label.includes('Quarter Review'));
  assert.ok(sections[0].html.includes('<td>Metric</td><td>99%</td>'));
  assert.ok(sections[0].html.includes('Remind audience about offline safety.'));
});

test('PresentationAdapter ignores layout/unsupported relationships, renders valid PNG, and joins runs per paragraph', async () => {
  const Utils = createMockUtils();
  const presSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/presentationAdapter.js'), 'utf8');
  const PresentationAdapter = new Function(`
    const Utils = arguments[0];
    const DocumentAdapter = arguments[1];
    const JSZip = arguments[2];
    ${presSrc}
    return PresentationAdapter;
  `)(Utils, DocumentAdapter, JSZip);

  const zip = new JSZip();
  zip.file('ppt/presentation.xml', '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>');
  zip.file('ppt/slides/slide1.xml', '<p:sld><p:cSld><p:spTree><a:p><a:r><a:t>Hello </a:t></a:r><a:r><a:t>World</a:t></a:r></a:p></p:spTree></p:cSld></p:sld>');
  zip.file(
    'ppt/slides/_rels/slide1.xml.rels',
    '<Relationships><Relationship Id="rId1" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Target="../media/vector.emf"/><Relationship Id="rId3" Target="../media/pic.png"/></Relationships>'
  );
  zip.file('ppt/slideLayouts/slideLayout1.xml', '<p:sldLayout/>');
  zip.file('ppt/media/vector.emf', 'not-a-raster-image');
  zip.file('ppt/media/pic.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));

  const adapter = new PresentationAdapter.Adapter({}, { format: 'pptx', title: 'Deck' });
  adapter.loadBytes = async () => zip.generateAsync({ type: 'uint8array' });
  const sections = await adapter.buildSections();
  assert.equal(sections.length, 1);
  assert.ok(sections[0].html.includes('<p>Hello World</p>'));
  const imgMatches = sections[0].html.match(/<img\b/g) || [];
  assert.equal(imgMatches.length, 1);
  assert.ok(sections[0].html.includes('data:image/png;base64,iVBORw0KGgo'));
});

test('PresentationAdapter renders positioned PPTX slide canvas with backgrounds, shapes, line breaks, and sanitizer preservation', async () => {
  const Utils = createMockUtils();
  const PptxCanvas = require('../../shared/pptxCanvas');
  const presSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/presentationAdapter.js'), 'utf8');
  const PresentationAdapter = new Function(`
    const Utils = arguments[0];
    const DocumentAdapter = arguments[1];
    const JSZip = arguments[2];
    const PptxCanvas = arguments[3];
    ${presSrc}
    return PresentationAdapter;
  `)(Utils, DocumentAdapter, JSZip, PptxCanvas);

  const zip = new JSZip();
  zip.file('ppt/presentation.xml', '<p:presentation><p:sldSz cx="12191695" cy="6858000"/><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>');
  zip.file(
    'ppt/slides/slide1.xml',
    `<p:sld><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="E8F2F5"/></a:solidFill></p:bgPr></p:bg><p:spTree>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Card"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="500000" y="500000"/><a:ext cx="3000000" cy="1000000"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="F9EEEA"/></a:solidFill></p:spPr></p:sp>
      <p:sp><p:nvSpPr><p:cNvPr id="3" name="Txt"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="600000" y="600000"/><a:ext cx="2800000" cy="800000"/></a:xfrm><a:noFill/></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2400" b="1"><a:solidFill><a:srgbClr val="223948"/></a:solidFill></a:rPr><a:t>Line 1\nLine 2</a:t></a:r></a:p></p:txBody></p:sp>
      <p:pic><p:nvPicPr><p:cNvPr id="4" name="Pic"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr><a:xfrm><a:off x="4000000" y="500000"/><a:ext cx="2000000" cy="2000000"/></a:xfrm></p:spPr></p:pic>
    </p:spTree></p:cSld></p:sld>`
  );
  zip.file('ppt/slides/_rels/slide1.xml.rels', '<Relationships><Relationship Id="rId1" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Target="../media/pic.png"/></Relationships>');
  zip.file('ppt/slideLayouts/slideLayout1.xml', '<p:sldLayout/>');
  zip.file('ppt/media/pic.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));

  const adapter = new PresentationAdapter.Adapter({}, { format: 'pptx', title: 'Deck' });
  adapter.loadBytes = async () => zip.generateAsync({ type: 'uint8array' });
  const sections = await adapter.buildSections();
  assert.equal(sections.length, 1);
  const sanitized = DocumentAdapter.sanitizeHtml(sections[0].html, { allowRemote: false });
  assert.ok(sanitized.includes('pptx-stage'));
  assert.ok(sanitized.includes('#e8f2f5'));
  assert.ok(sanitized.includes('#f9eeea'));
  assert.ok(sanitized.includes('cqw'));
  assert.ok(/Line 1<br\s*\/?>Line 2/.test(sanitized));
  assert.equal((sanitized.match(/<img\b/g) || []).length, 1);
});

test('EmailAdapter decodes multipart Quoted-Printable UTF-8, cid images, and MBOX messages', async () => {
  const Utils = createMockUtils();
  const expSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/expansionAdapters.js'), 'utf8');
  const ExpansionAdapters = new Function(`
    const Utils = arguments[0];
    const DocumentAdapter = arguments[1];
    ${expSrc}
    return ExpansionAdapters;
  `)(Utils, DocumentAdapter);

  const mbox = [
    'From alice@example.com Mon Dec 01 10:00:00 2026',
    'Subject: First',
    'Content-Type: multipart/related; boundary="b1"',
    '',
    '--b1',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    '<p>Caf=C3=A9 <img src="cid:img1"></p>',
    '--b1',
    'Content-Type: image/png',
    'Content-Transfer-Encoding: base64',
    'Content-ID: <img1>',
    '',
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    '--b1--',
    'From bob@example.com Mon Dec 01 11:00:00 2026',
    'Subject: Second',
    '',
    'Plain second body'
  ].join('\r\n');

  const adapter = new ExpansionAdapters.MboxAdapter({}, { format: 'mbox', title: 'Inbox' });
  adapter.loadBytes = async () => Buffer.from(mbox, 'utf8');
  const sections = await adapter.buildSections();
  assert.equal(sections.length, 2);
  assert.equal(sections[0].label, 'First');
  assert.ok(sections[0].html.includes('Café'));
  assert.ok(sections[0].html.includes('data:image/png;base64,'));
  assert.equal(sections[1].label, 'Second');
});

test('XpsAdapter groups Glyphs lines by OriginY in reading order', async () => {
  const Utils = createMockUtils();
  const xpsSrc = fs.readFileSync(path.join(__dirname, '../../js/reader/xpsAdapter.js'), 'utf8');
  const XpsAdapter = new Function(`
    const Utils = arguments[0];
    const DocumentAdapter = arguments[1];
    const JSZip = arguments[2];
    ${xpsSrc}
    return XpsAdapter;
  `)(Utils, DocumentAdapter, JSZip);

  const zip = new JSZip();
  zip.file('Documents/1/Pages/1.fpage', '<FixedPage><Glyphs OriginY="200" UnicodeString="Second line"/><Glyphs OriginY="100" UnicodeString="First"/><Glyphs OriginY="102" UnicodeString="line"/></FixedPage>');
  const adapter = new XpsAdapter.Adapter({}, { format: 'xps', title: 'Sample XPS' });
  adapter.loadBytes = async () => zip.generateAsync({ type: 'uint8array' });
  const sections = await adapter.buildSections();
  assert.equal(sections.length, 1);
  assert.ok(sections[0].html.includes('<p>First line</p><p>Second line</p>'));
});
