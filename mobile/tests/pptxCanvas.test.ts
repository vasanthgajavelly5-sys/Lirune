import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { PptxParser } from '../services/pptx/PptxParser.ts';

test('PptxParser renders positioned slide canvas with background, shapes, and line breaks', async () => {
  const zip = new JSZip();
  zip.file(
    'ppt/presentation.xml',
    '<p:presentation><p:sldSz cx="12191695" cy="6858000"/><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>'
  );
  zip.file('ppt/_rels/presentation.xml.rels', '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>');
  zip.file(
    'ppt/slides/slide1.xml',
    `<p:sld><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="E8F2F5"/></a:solidFill></p:bgPr></p:bg><p:spTree>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Card"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="500000" y="500000"/><a:ext cx="3000000" cy="1000000"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="F9EEEA"/></a:solidFill></p:spPr></p:sp>
      <p:sp><p:nvSpPr><p:cNvPr id="3" name="Txt"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="600000" y="600000"/><a:ext cx="2800000" cy="800000"/></a:xfrm><a:noFill/></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2400" b="1"><a:solidFill><a:srgbClr val="223948"/></a:solidFill></a:rPr><a:t>Row A
Row B</a:t></a:r></a:p></p:txBody></p:sp>
    </p:spTree></p:cSld></p:sld>`
  );
  zip.file('ppt/slides/_rels/slide1.xml.rels', '<Relationships><Relationship Id="rId1" Target="../slideLayouts/slideLayout1.xml"/></Relationships>');
  zip.file('ppt/slideLayouts/slideLayout1.xml', '<p:sldLayout/>');

  const parsed = await PptxParser.parse(await zip.generateAsync({ type: 'uint8array' }));
  assert.equal(parsed.metadata.slideCount, 1);
  assert.ok(parsed.html.includes('pptx-stage'));
  assert.ok(parsed.html.includes('#e8f2f5'));
  assert.ok(parsed.html.includes('#f9eeea'));
  assert.ok(parsed.html.includes('Row A<br>Row B'));
  assert.ok(!parsed.html.includes('<img'));
});
