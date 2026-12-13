import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import {
  base64ToUint8Array,
  uint8ArrayToBase64,
  defaultSignedName,
  hasValidImageSignature,
  computeSignaturePlacement,
  embedSignatureInPdf,
} from '../services/pdf/pdfSigning.ts';

const require = createRequire(import.meta.url);
const { applyShortCxxConfig } = require('../plugins/withWindowsShortCxxPath.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');

// Valid 1x1 transparent PNG
const SAMPLE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('Mobile PDF Signing & Build/UI Parity', () => {
  it('validates image signatures and filename sanitization safely', () => {
    const pngBytes = base64ToUint8Array(SAMPLE_PNG_B64);
    assert.equal(hasValidImageSignature(pngBytes, 'image/png'), true);
    assert.equal(hasValidImageSignature(pngBytes, 'image/jpeg'), false);
    assert.equal(hasValidImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'), true);
    assert.equal(hasValidImageSignature(new Uint8Array([0x3c, 0x73, 0x76, 0x67]), 'image/png'), false);

    assert.equal(uint8ArrayToBase64(pngBytes), SAMPLE_PNG_B64);
    assert.equal(defaultSignedName('contract:final?.pdf'), 'contract-final--signed.pdf');
  });

  it('computes placement across rotated pages and round-trips signed PDF output', async () => {
    const rotated = computeSignaturePlacement(612, 792, 90, 0.5, 0.5, 160, 60);
    assert.ok(rotated.x >= 0 && rotated.x <= 792 - 160);
    assert.ok(rotated.y >= 0 && rotated.y <= 612 - 60);

    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    doc.addPage([600, 800]);
    const sourceBytes = await doc.save();
    const pngBytes = base64ToUint8Array(SAMPLE_PNG_B64);

    const out = await embedSignatureInPdf({
      sourceBytes,
      signatureBytes: pngBytes,
      signatureMime: 'image/png',
      signatureWidth: 1,
      signatureHeight: 1,
      pageNumber: 2,
      requestedWidth: 150,
      xRatio: 0.75,
      yRatio: 0.85,
    });

    assert.equal(out.appliedPage, 2);
    assert.equal(out.pageCount, 2);
    const reopened = await PDFDocument.load(out.bytes);
    assert.equal(reopened.getPageCount(), 2);

    await assert.rejects(
      () =>
        embedSignatureInPdf({
          sourceBytes,
          signatureBytes: new Uint8Array([1, 2, 3, 4]),
          signatureMime: 'image/png',
          signatureWidth: 100,
          signatureHeight: 50,
          pageNumber: 1,
          requestedWidth: 120,
          xRatio: 0.5,
          yRatio: 0.5,
        }),
      /valid PNG or JPEG/
    );
  });

  it('applies Windows short Cxx path configuration idempotently', () => {
    const sample = 'android {\n    defaultConfig {\n        applicationId "com.lirune.reader"\n    }\n    androidResources {\n    }\n}\n';
    const once = applyShortCxxConfig(sample);
    assert.ok(once.includes('-DCMAKE_OBJECT_PATH_MAX=230'));
    assert.ok(once.includes('buildStagingDirectory'));
    assert.equal(applyShortCxxConfig(once), once);
  });

  it('preserves About simplification, Direct Open isolation, Queue filters, and pdf-lib notice', () => {
    const isAllowedLiruneUrl = (raw: string, expectedPath: string): boolean => {
      try {
        const u = new URL(raw);
        return u.protocol === 'https:' && !u.username && !u.password && u.hostname === 'lirune-reader.web.app' && u.pathname === expectedPath;
      } catch {
        return false;
      }
    };
    const aboutSrc = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/about.tsx'), 'utf8');
    const links = [...aboutSrc.matchAll(/openExternal\('(https:\/\/[^']+)'\)/g)].map((m) => m[1]);
    assert.ok(links.some((raw) => isAllowedLiruneUrl(raw, '/')));
    assert.ok(links.some((raw) => isAllowedLiruneUrl(raw, '/privacy')));
    assert.equal(isAllowedLiruneUrl('https://evil.com/https://lirune-reader.web.app', '/'), false);
    assert.equal(isAllowedLiruneUrl('https://lirune-reader.web.app.evil.com/privacy', '/privacy'), false);
    assert.equal(isAllowedLiruneUrl('https://user:pass@lirune-reader.web.app/', '/'), false);
    assert.equal(isAllowedLiruneUrl('http://lirune-reader.web.app/', '/'), false);
    assert.equal(isAllowedLiruneUrl('javascript:alert(1)', '/'), false);
    assert.ok(aboutSrc.includes('GNU General Public License v3.0'));
    assert.equal(aboutSrc.includes('noticesButton'), false);

    const storeSrc = fs.readFileSync(path.join(mobileRoot, 'state/readerStore.ts'), 'utf8');
    assert.ok(storeSrc.includes('book.isDirectOpen'));
    assert.ok(storeSrc.includes('currentBook.isDirectOpen'));

    const foldersSrc = fs.readFileSync(path.join(mobileRoot, 'app/folders/index.tsx'), 'utf8');
    assert.ok(foldersSrc.includes('createDirectOpenBook'));
    assert.equal(foldersSrc.includes('ImportService.importFile'), false);

    const queuePillSrc = fs.readFileSync(path.join(mobileRoot, 'components/ImportQueuePill.tsx'), 'utf8');
    assert.ok(queuePillSrc.includes('Successfully Imported'));
    assert.ok(queuePillSrc.includes("filterMode === 'imported'"));

    const pdfReaderSrc = fs.readFileSync(path.join(mobileRoot, 'components/reader/PdfReaderView.tsx'), 'utf8');
    assert.ok(pdfReaderSrc.includes('PdfSigningModal'));

    const noticesSrc = fs.readFileSync(path.join(mobileRoot, 'services/compliance/thirdPartyNotices.ts'), 'utf8');
    assert.ok(noticesSrc.includes('pdf-lib'));
  });
});
