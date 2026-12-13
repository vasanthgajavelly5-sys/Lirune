#!/usr/bin/env node
/**
 * Public TypeScript API documentation generator using the installed
 * `typescript` compiler API cleanly without vulnerable `typedoc`/`minimatch<11` chains.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'dist', 'docs-api');

const ENTRY_DIRS_OR_FILES = [
  'mobile/models/Book.ts',
  'mobile/models/DocumentCapabilities.ts',
  'mobile/repositories/BookRepository.ts',
  'mobile/services/pdf/pdfSigning.ts',
  'mobile/services/reader/autoScroll.ts',
  'mobile/services/compliance/thirdPartyNotices.ts',
  'mobile/state/readerStore.ts',
  'mobile/state/libraryStore.ts',
  'mobile/state/settingsStore.ts',
  'mobile/state/importQueueStore.ts',
];

function extractExports(sourceFile, checker) {
  const sym = checker.getSymbolAtLocation(sourceFile);
  if (!sym) return [];
  const exports = checker.getExportsOfModule(sym);
  return exports
    .filter((exp) => !exp.getName().startsWith('_'))
    .map((exp) => {
      const decl = exp.declarations?.[0];
      const kind = decl ? ts.SyntaxKind[decl.kind] : 'Export';
      const doc = ts.displayPartsToString(exp.getDocumentationComment(checker)).trim();
      return { name: exp.getName(), kind, doc };
    });
}

function main() {
  const files = ENTRY_DIRS_OR_FILES.map((rel) => path.join(ROOT, rel)).filter((f) => fs.existsSync(f));
  const program = ts.createProgram(files, {
    allowImportingTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  });
  const checker = program.getTypeChecker();

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const lines = [
    '# Lirune Reader — Public TypeScript API Reference',
    '',
    `Generated with TypeScript ${ts.version} (public exports only; private internals and credentials excluded).`,
    '',
  ];

  let totalExports = 0;
  for (const file of files) {
    const sf = program.getSourceFile(file);
    if (!sf) continue;
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const items = extractExports(sf, checker);
    totalExports += items.length;
    lines.push(`## \`${rel}\``, '');
    for (const item of items) {
      lines.push(`- **\`${item.name}\`** (\`${item.kind}\`)${item.doc ? ` — ${item.doc.replace(/\s+/g, ' ')}` : ''}`);
    }
    lines.push('');
  }

  const outFile = path.join(OUT_DIR, 'README.md');
  fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
  console.log(`Generated API docs for ${files.length} entrypoints (${totalExports} public exports) -> ${outFile}`);
}

main();
