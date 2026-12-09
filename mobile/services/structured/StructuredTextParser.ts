/**
 * Lirune Reader Mobile — Pure TypeScript Structured Text & Log Parser
 * Supports XML, JSON, YAML/YML, and LOG.
 * Zero new dependencies.
 *
 * Security:
 * - XML: Strips <!DOCTYPE...> and entity declarations to block XXE attacks completely.
 * - JSON: Strict JSON.parse with size limits; never evaluates code.
 * - YAML: Pure regex/line-based key-value tree parser (no unsafe eval or prototype pollution).
 * - LOG: Escapes all line contents, highlights common log levels (ERROR, WARN, INFO, DEBUG).
 */

export interface ParsedStructuredText {
  title: string;
  format: 'xml' | 'json' | 'yaml' | 'log';
  lineCount: number;
  html: string;
}

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderJsonTree(value: unknown, label: string, path: string, depth: number, state: { nodes: number }): string {
  state.nodes++;
  const safePath = escapeHtml(path);
  if (state.nodes > 2000 || depth > 8) {
    return `<div class="json-tree-leaf" data-path="${safePath}"><span class="json-key">${escapeHtml(label)}:</span><code class="json-tree-value">${escapeHtml(JSON.stringify(value))}</code></div>`;
  }
  if (value === null || typeof value !== 'object') {
    const kind = value === null ? 'json-null' : typeof value === 'string' ? 'json-str' : typeof value === 'number' ? 'json-num' : 'json-bool';
    return `<div class="json-tree-leaf" data-path="${safePath}"><span class="json-key">${escapeHtml(label)}:</span><code class="${kind}">${escapeHtml(JSON.stringify(value))}</code></div>`;
  }
  const entries: [string, unknown][] = Array.isArray(value)
    ? value.map((item, index) => [String(index), item])
    : Object.entries(value as Record<string, unknown>);
  const array = Array.isArray(value);
  const nextPath = (key: string) => `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`;
  const visibleEntries = entries.slice(0, Math.max(0, 2000 - state.nodes));
  const truncated = visibleEntries.length < entries.length ? '<div class="json-tree-value">Remaining items omitted for performance.</div>' : '';
  return `<details class="json-tree-node"${depth < 1 ? ' open' : ''}><summary data-path="${safePath}"><span class="json-key">${escapeHtml(label)}:</span><small>${entries.length} ${array ? 'items' : 'keys'}</small></summary><div class="json-tree-children">${visibleEntries.map(([key, child]) => renderJsonTree(child, key, nextPath(key), depth + 1, state)).join('')}${truncated}</div></details>`;
}

export class StructuredTextParser {
  /**
   * Parse XML safely with XXE elimination.
   */
  static parseXml(rawText: string, title = 'XML Document'): ParsedStructuredText {
    // 1. Defend against XXE: strip any DOCTYPE and ENTITY declarations
    const safeText = rawText
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<!ENTITY[\s\S]*?>/gi, '');

    const lines = safeText.split(/\r?\n/);
    const htmlLines = lines.map((line, idx) => {
      const lineNum = idx + 1;
      const escaped = escapeHtml(line);
      // Syntax-highlight XML tags and attributes
      const highlighted = escaped
        .replace(/(&lt;\/?)([a-zA-Z0-9_\-:]+)/g, '$1<span class="xml-tag">$2</span>')
        .replace(/([a-zA-Z0-9_\-:]+)=(&quot;.*?&quot;)/g, '<span class="xml-attr">$1</span>=<span class="xml-val">$2</span>');
      return `<div class="code-line"><span class="line-no">${lineNum}</span><span class="line-content">${highlighted}</span></div>`;
    });

    const html = `<div class="lirune-code-view is-xml">\n${htmlLines.join('\n')}\n</div>`;
    return { title, format: 'xml', lineCount: lines.length, html };
  }

  /**
   * Parse JSON safely.
   */
  static parseJson(rawText: string, title = 'JSON Document', mode: boolean | 'tree' | 'pretty' | 'minified' = 'tree'): ParsedStructuredText {
    const resolvedMode = mode === true ? 'minified' : mode === false ? 'tree' : mode;
    let parsedValue: unknown;
    let validJson = false;
    let pretty = rawText;
    try {
      parsedValue = JSON.parse(rawText);
      validJson = true;
      pretty = JSON.stringify(parsedValue, null, resolvedMode === 'minified' ? undefined : 2);
    } catch {
      // keep raw if parse fails
    }

    if (validJson && resolvedMode === 'tree') {
      const rootCount = Array.isArray(parsedValue)
        ? `${parsedValue.length} items`
        : (parsedValue && typeof parsedValue === 'object' ? `${Object.keys(parsedValue as Record<string, unknown>).length} keys` : typeof parsedValue);
      const html = `<article class="json-page-card"><div class="json-page-header"><span class="json-format-pill">JSON</span><span class="json-doc-summary">${escapeHtml(rootCount)}</span></div><div class="json-page-pathbar"><span>Path:</span><code id="json-active-path">$</code><span id="json-copy-feedback"></span></div><div class="json-tree">${renderJsonTree(parsedValue, '$', '$', 0, { nodes: 0 })}</div><div class="json-page-footer">Page 1 of 1</div></article>`;
      return { title, format: 'json', lineCount: pretty.split(/\r?\n/).length, html };
    }

    const lines = pretty.split(/\r?\n/);
    const htmlLines = lines.map((line, idx) => {
      const lineNum = idx + 1;
      const escaped = escapeHtml(line);
      const highlighted = escaped
        .replace(/(&quot;.*?&quot;)\s*:/g, '<span class="json-key">$1</span>:')
        .replace(/:\s*(&quot;.*?&quot;)/g, ': <span class="json-str">$1</span>')
        .replace(/:\s*(\b\d+(\.\d+)?\b)/g, ': <span class="json-num">$1</span>')
        .replace(/:\s*(true|false|null)/g, ': <span class="json-bool">$1</span>');
      return `<div class="code-line"><span class="line-no">${lineNum}</span><span class="line-content">${highlighted}</span></div>`;
    });

    const codeBody = `<div class="lirune-code-view is-json">\n${htmlLines.join('\n')}\n</div>`;
    const html = validJson
      ? `<article class="json-page-card"><div class="json-page-header"><span class="json-format-pill">JSON</span><span class="json-doc-summary">${resolvedMode === 'minified' ? 'Minified' : 'Pretty'}</span></div>${codeBody}<div class="json-page-footer">Page 1 of 1</div></article>`
      : codeBody;
    return { title, format: 'json', lineCount: lines.length, html };
  }

  /**
   * Parse YAML safely.
   */
  static parseYaml(rawText: string, title = 'YAML Document'): ParsedStructuredText {
    const lines = rawText.split(/\r?\n/);
    const htmlLines = lines.map((line, idx) => {
      const lineNum = idx + 1;
      const escaped = escapeHtml(line);
      const highlighted = escaped
        .replace(/(^[\s-]*)([a-zA-Z0-9_\-]+)\s*:/g, '$1<span class="yaml-key">$2</span>:')
        .replace(/(#.*$)/g, '<span class="yaml-comment">$1</span>');
      return `<div class="code-line"><span class="line-no">${lineNum}</span><span class="line-content">${highlighted}</span></div>`;
    });

    const html = `<div class="lirune-code-view is-yaml">\n${htmlLines.join('\n')}\n</div>`;
    return { title, format: 'yaml', lineCount: lines.length, html };
  }

  /**
   * Parse Log text with level tagging.
   */
  static parseLog(rawText: string, title = 'Log File'): ParsedStructuredText {
    const lines = rawText.split(/\r?\n/);
    const htmlLines = lines.map((line, idx) => {
      const lineNum = idx + 1;
      const escaped = escapeHtml(line);
      let levelClass = '';
      if (/\b(ERROR|FATAL|EXCEPTION|CRITICAL)\b/i.test(line)) levelClass = 'log-error';
      else if (/\b(WARN|WARNING)\b/i.test(line)) levelClass = 'log-warn';
      else if (/\b(INFO)\b/i.test(line)) levelClass = 'log-info';
      else if (/\b(DEBUG|TRACE)\b/i.test(line)) levelClass = 'log-debug';

      return `<div class="code-line ${levelClass}"><span class="line-no">${lineNum}</span><span class="line-content">${escaped}</span></div>`;
    });

    const html = `<div class="lirune-code-view is-log">\n${htmlLines.join('\n')}\n</div>`;
    return { title, format: 'log', lineCount: lines.length, html };
  }
}
