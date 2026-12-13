import { PDFDocument } from 'pdf-lib';

export interface SignaturePlacement {
  x: number;
  y: number;
}

export interface EmbedSignatureInput {
  sourceBytes: Uint8Array;
  signatureBytes: Uint8Array;
  signatureMime: 'image/png' | 'image/jpeg';
  signatureWidth: number;
  signatureHeight: number;
  pageNumber: number;
  requestedWidth: number;
  xRatio: number;
  yRatio: number;
}

export interface EmbedSignatureOutput {
  bytes: Uint8Array;
  pageCount: number;
  appliedPage: number;
  placement: SignaturePlacement;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/[\r\n\s=]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]);
    const b = B64.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : -1;
    if (a < 0 || b < 0) break;
    out[p++] = (a << 2) | (b >> 4);
    if (c >= 0) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) out[p++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, p);
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += B64[(triplet >> 18) & 63];
    out += B64[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(triplet >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[triplet & 63] : '=';
  }
  return out;
}

export function defaultSignedName(name: string | undefined | null): string {
  const base = String(name || 'document')
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .trim() || 'document';
  return `${base}-signed.pdf`;
}

export function hasValidImageSignature(bytes: Uint8Array | null | undefined, mime: string): boolean {
  if (!bytes || bytes.length < 4 || bytes.length > 10 * 1024 * 1024) return false;
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8;
  }
  return false;
}

export function computeSignaturePlacement(
  pageWidth: number,
  pageHeight: number,
  pageRotation: number,
  xRatio: number,
  yRatio: number,
  signatureWidth: number,
  signatureHeight: number
): SignaturePlacement {
  const rotation = ((Number(pageRotation) || 0) % 360 + 360) % 360;
  const swapped = rotation === 90 || rotation === 270;
  const width = swapped ? pageHeight : pageWidth;
  const height = swapped ? pageWidth : pageHeight;
  return {
    x: Math.max(0, Math.min(width - signatureWidth, Number(xRatio) * width - signatureWidth / 2)),
    y: Math.max(0, Math.min(height - signatureHeight, height - Number(yRatio) * height - signatureHeight / 2)),
  };
}

export async function embedSignatureInPdf(input: EmbedSignatureInput): Promise<EmbedSignatureOutput> {
  if (!hasValidImageSignature(input.signatureBytes, input.signatureMime)) {
    throw new Error('Choose a valid PNG or JPEG signature image (10 MB max).');
  }
  const pdf = await PDFDocument.load(input.sourceBytes, { updateMetadata: false });
  const totalPages = pdf.getPageCount();
  if (totalPages <= 0) {
    throw new Error('This PDF contains no signable pages.');
  }
  const appliedPage = Math.max(1, Math.min(totalPages, Math.floor(Number(input.pageNumber) || 1)));
  const page = pdf.getPage(appliedPage - 1);
  const size = page.getSize();
  const image = input.signatureMime === 'image/jpeg'
    ? await pdf.embedJpg(input.signatureBytes)
    : await pdf.embedPng(input.signatureBytes);

  const width = Math.max(60, Math.min(360, Number(input.requestedWidth) || 180));
  const ratio = input.signatureHeight > 0 ? input.signatureWidth / input.signatureHeight : 1;
  const height = width / (ratio || 1);
  const placed = computeSignaturePlacement(
    size.width,
    size.height,
    page.getRotation().angle,
    input.xRatio,
    input.yRatio,
    width,
    height
  );
  page.drawImage(image, { x: placed.x, y: placed.y, width, height });

  const bytes = await pdf.save({ useObjectStreams: true });
  // Re-open the output once locally before writing so corrupt output fails closed.
  const verified = await PDFDocument.load(bytes, { updateMetadata: false });
  if (!verified || verified.getPageCount() !== totalPages) {
    throw new Error('Generated signed PDF could not be verified.');
  }
  return { bytes, pageCount: totalPages, appliedPage, placement: placed };
}
