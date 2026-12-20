const fontFaces = new Map<string, string>();

export function registerCustomFontCss(family: string, extension: string, base64: string): void {
  const safeFamily = family.replace(/[^a-zA-Z0-9_-]/g, '');
  const isOpenType = extension.toLowerCase() === '.otf';
  const format = isOpenType ? 'opentype' : 'truetype';
  const mime = isOpenType ? 'font/otf' : 'font/ttf';
  if (!safeFamily || !base64) return;
  fontFaces.set(safeFamily, `@font-face{font-family:"${safeFamily}";src:url(data:${mime};base64,${base64}) format("${format}");font-display:swap}`);
}

export function removeCustomFontCss(family: string): void {
  fontFaces.delete(family.replace(/[^a-zA-Z0-9_-]/g, ''));
}

export function clearCustomFontCss(): void {
  fontFaces.clear();
}

export function getCustomFontCssForHtml(html: string): string {
  const matchingFaces = [...fontFaces.entries()]
    .filter(([family]) => html.includes(family))
    .map(([, css]) => css);
  return matchingFaces.length ? `<style data-lirune-custom-font>${matchingFaces.join('\n')}</style>` : '';
}
