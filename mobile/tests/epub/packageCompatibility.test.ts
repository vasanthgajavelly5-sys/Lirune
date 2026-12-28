import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { EpubArchive } from '../../services/epub/archive.ts';
import { readEpubPackage } from '../../services/epub/package.ts';
import { resolveDocumentHref } from '../../services/epub/zipPaths.ts';

test('in-book links resolve relative to their own document and retain section targets', () => {
  assert.deepEqual(resolveDocumentHref('Book/Text/toc.xhtml', '#section%202'), {
    path: 'Book/Text/toc.xhtml', fragment: 'section 2',
  });
  assert.deepEqual(resolveDocumentHref('Book/Text/toc.xhtml', '../Chapters/one.xhtml?view=1#part'), {
    path: 'Book/Chapters/one.xhtml', fragment: 'part',
  });
});

test('prefixed OPF elements preserve spine order and nested NCX targets', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<c:container xmlns:c="urn:c"><c:rootfile full-path="Book/p.opf"/></c:container>');
  zip.file('Book/p.opf', `<p:package xmlns:p="urn:p"><p:metadata/><p:manifest>
    <p:item id="one" href="one.xhtml" media-type="application/xhtml+xml"/>
    <p:item id="two" href="two.xhtml" media-type="application/xhtml+xml"/>
    <p:item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    </p:manifest><p:spine><p:itemref idref="two"/><p:itemref idref="one"/></p:spine></p:package>`);
  zip.file('Book/toc.ncx', `<n:ncx xmlns:n="urn:n"><n:navMap><n:navPoint>
    <n:navLabel><n:text>Parent</n:text></n:navLabel><n:content src="two.xhtml"/>
    <n:navPoint><n:navLabel><n:text>Section</n:text></n:navLabel><n:content src="two.xhtml#part"/></n:navPoint>
    </n:navPoint></n:navMap></n:ncx>`);
  const archive = await EpubArchive.open(await zip.generateAsync({ type: 'uint8array' }));
  const pkg = await readEpubPackage(archive);
  assert.deepEqual(pkg.spine.map(item => item.idref), ['two', 'one']);
  assert.deepEqual(pkg.toc.map(item => [item.label, item.href, item.depth]), [
    ['Parent', 'spine:0', 0], ['Section', 'spine:0:anchor:part', 1],
  ]);
  archive.dispose();
});

test('spine-less manifest fallback prefers non-nav content documents', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>');
  zip.file('OEBPS/content.opf', `<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata/><manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
  </manifest><spine/></package>`);
  zip.file('OEBPS/nav.xhtml', '<html><body><nav/></body></html>');
  zip.file('OEBPS/ch1.xhtml', '<html><body><p>Chapter 1</p></body></html>');
  const archive = await EpubArchive.open(await zip.generateAsync({ type: 'uint8array' }));
  const pkg = await readEpubPackage(archive);
  assert.deepEqual(pkg.spine.map(item => item.path), ['OEBPS/ch1.xhtml']);
  archive.dispose();
});
