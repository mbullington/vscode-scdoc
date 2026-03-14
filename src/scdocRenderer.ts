function escapeHtml(text: string): string {
  return text.replace(/[&<>\"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
}

function countLeadingTabs(text: string): number {
  let i = 0;
  while (i < text.length && text[i] === '\t') i++;
  return i;
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'section';
}

function isAlphaNum(ch: string): boolean {
  return /^[A-Za-z0-9]$/.test(ch);
}

function shouldOpenUnderscore(text: string, index: number): boolean {
  const prev = index > 0 ? text[index - 1] : '';
  return !isAlphaNum(prev);
}

function shouldCloseUnderscore(text: string, index: number): boolean {
  const next = index + 1 < text.length ? text[index + 1] : '';
  return !isAlphaNum(next);
}

function stripWordUnderscores(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '_' && i > 0 && i + 1 < text.length && isAlphaNum(text[i - 1]) && isAlphaNum(text[i + 1])) {
      out += ch;
      continue;
    }
    out += ch;
  }
  return out;
}

function findClosingMarker(text: string, start: number, marker: '*' | '_'): number {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (text[i] !== marker) continue;
    if (marker === '_' && !shouldCloseUnderscore(text, i)) continue;
    return i;
  }
  return -1;
}

function hasNestedFormatting(text: string): boolean {
  const safe = stripWordUnderscores(text);
  for (let i = 0; i < safe.length; i++) {
    const ch = safe[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '*') return true;
    if (ch === '_' && (shouldOpenUnderscore(safe, i) || shouldCloseUnderscore(safe, i))) return true;
  }
  return false;
}

function inlineFormat(text: string, errors: string[]): string {
  let out = '';
  for (let i = 0; i < text.length;) {
    const ch = text[i];

    if (ch === '\\') {
      if (i + 1 < text.length) out += escapeHtml(text[i + 1]);
      i += Math.min(2, text.length - i);
      continue;
    }

    if (ch === '*') {
      const end = findClosingMarker(text, i, '*');
      if (end > i + 1) {
        const inner = text.slice(i + 1, end);
        if (hasNestedFormatting(inner)) {
          errors.push('Cannot nest inline formatting');
          out += escapeHtml(text.slice(i, end + 1));
        } else {
          out += `<strong>${inlineFormat(inner, errors)}</strong>`;
        }
        i = end + 1;
        continue;
      }
    }

    if (ch === '_' && shouldOpenUnderscore(text, i)) {
      const end = findClosingMarker(text, i, '_');
      if (end > i + 1) {
        const inner = text.slice(i + 1, end);
        if (hasNestedFormatting(inner)) {
          errors.push('Cannot nest inline formatting');
          out += escapeHtml(text.slice(i, end + 1));
        } else {
          out += `<em>${inlineFormat(inner, errors)}</em>`;
        }
        i = end + 1;
        continue;
      }
    }

    out += escapeHtml(ch);
    i++;
  }
  return out;
}

function processLiteralLine(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && i + 1 < text.length) {
      out += text[i + 1];
      i++;
      continue;
    }
    out += text[i];
  }
  return out;
}

type TableCell = { align: 'left' | 'center' | 'right'; html: string };
type TableRow = { cells: TableCell[] };

class Parser {
  private readonly lines: string[];
  private index = 0;
  private readonly errors: string[] = [];
  private title = 'scdoc preview';

  constructor(source: string) {
    this.lines = source.replace(/\r\n?/g, '\n').split('\n');
  }

  render(): string {
    const body: string[] = [];
    this.parsePreamble(body);
    body.push(...this.parseBlocks(0));

    const errorHtml = this.errors.length
      ? `<div class="error-list">${this.errors.map(msg => `<div class="error">${escapeHtml(msg)}</div>`).join('')}</div>`
      : '';

    return `<!doctype html><html><head><meta charset="utf-8"></head><body><main class="scdoc-root"><div class="document-title" hidden>${escapeHtml(this.title)}</div>${errorHtml}${body.join('\n')}</main></body></html>`;
  }

  private peek(offset = 0): string | undefined {
    return this.lines[this.index + offset];
  }

  private parsePreamble(out: string[]) {
    while (this.index < this.lines.length && this.lines[this.index].trim() === '') this.index++;
    const line = this.peek()?.trim() ?? '';
    const match = line.match(/^([A-Za-z0-9][A-Za-z0-9_.-]*)\(([0-9][A-Za-z0-9]*)\)(?:\s+"([^"]*)")?(?:\s+"([^"]*)")?\s*$/);
    if (match && match[2].length > 1 && /\d/.test(match[2][1] ?? '')) {
      this.errors.push('Invalid or missing scdoc preamble. Expected name(section) on the first non-empty line.');
      return;
    }
    if (!match) {
      this.errors.push('Invalid or missing scdoc preamble. Expected name(section) on the first non-empty line.');
      return;
    }
    this.index++;
    const [, name, section, left, center] = match;
    this.title = `${name}(${section})`;
    out.push(`<header class="preamble"><h1>${escapeHtml(name)}<span class="section">(${escapeHtml(section)})</span></h1>${left !== undefined ? `<div class="meta left">${escapeHtml(left)}</div>` : ''}${center !== undefined ? `<div class="meta center">${escapeHtml(center)}</div>` : ''}</header>`);
  }

  private parseBlocks(baseIndent: number): string[] {
    const out: string[] = [];
    while (this.index < this.lines.length) {
      const raw = this.peek()!;
      if (raw.trim() === '') {
        this.index++;
        continue;
      }

      const indent = countLeadingTabs(raw);
      const content = raw.slice(indent);
      if (indent < baseIndent) break;
      if (indent > baseIndent) {
        if (indent > baseIndent + 1) this.errors.push('Indented by an amount greater than 1');
        out.push(this.parseIndentedBlock(indent));
        continue;
      }

      if (content.startsWith(';')) {
        if (!content.startsWith('; ')) this.errors.push('Expected space after ; to begin comment');
        this.index++;
        continue;
      }

      if (content.startsWith(' ')) {
        this.errors.push('Tabs are required for indentation');
        this.index++;
        continue;
      }

      if (baseIndent === 0 && /^#{1,}/.test(content)) {
        out.push(this.parseHeading(content));
        this.index++;
        continue;
      }

      if (content === '```') {
        out.push(this.parseLiteralBlock(baseIndent));
        continue;
      }

      if (baseIndent === 0 && /^[\[\]|\]]/.test(content[0] ?? '')) {
        out.push(this.parseTable());
        continue;
      }

      if (/^[.-] /.test(content)) {
        out.push(this.parseList(baseIndent, content[0] === '.'));
        continue;
      }

      out.push(this.parseParagraph(baseIndent));
    }
    return out;
  }

  private parseHeading(content: string): string {
    const match = content.match(/^(#{1,})\s+(.+)$/);
    if (!match) {
      this.errors.push('Invalid start of heading (probably needs a space)');
      return `<p>${escapeHtml(content)}</p>`;
    }
    if (match[1].length > 2) {
      this.errors.push('Only headings up to two levels deep are permitted');
      return `<p>${escapeHtml(content)}</p>`;
    }
    const level = match[1].length === 1 ? 2 : 3;
    const text = match[2].trim();
    return `<h${level} id="${slugify(text)}">${escapeHtml(text)}</h${level}>`;
  }

  private parseParagraph(baseIndent: number): string {
    let html = '';
    let pendingBreak = false;

    while (this.index < this.lines.length) {
      const raw = this.peek()!;
      if (raw.trim() === '') {
        if (pendingBreak) this.errors.push('Explicit line breaks cannot be followed by a blank line');
        break;
      }
      const indent = countLeadingTabs(raw);
      const content = raw.slice(indent);
      if (indent !== baseIndent) break;
      if (
        content.startsWith(';') ||
        content.startsWith(' ') ||
        (baseIndent === 0 && /^#{1,}/.test(content)) ||
        content === '```' ||
        /^[.-] /.test(content) ||
        (baseIndent === 0 && /^[\[\]|\]]/.test(content[0] ?? ''))
      ) {
        break;
      }

      this.index++;
      let line = content;
      if (pendingBreak) line = line.replace(/^[ \t]+/, '');

      const hardBreak = line.endsWith('++');
      if (hardBreak) line = line.slice(0, -2);

      const formatted = inlineFormat(line, this.errors);
      if (pendingBreak) {
        html += formatted;
      } else if (html.length) {
        html += ` ${formatted}`;
      } else {
        html += formatted;
      }

      if (hardBreak) html += '<br>';
      pendingBreak = hardBreak;
    }

    return `<p>${html}</p>`;
  }

  private parseIndentedBlock(indent: number): string {
    const parts = this.parseBlocks(indent);
    return `<div class="indent-block">${parts.join('')}</div>`;
  }

  private appendContinuation(current: string, content: string): string {
    let line = content;
    const hardBreak = line.endsWith('++');
    if (hardBreak) line = line.slice(0, -2);
    current += current.endsWith('<br>')
      ? inlineFormat(line.replace(/^[ \t]+/, ''), this.errors)
      : ` ${inlineFormat(line, this.errors)}`;
    if (hardBreak) current += '<br>';
    return current;
  }

  private renderInlineLine(text: string): string {
    const hardBreak = text.endsWith('++');
    const line = hardBreak ? text.slice(0, -2) : text;
    return inlineFormat(line, this.errors) + (hardBreak ? '<br>' : '');
  }

  private parseList(baseIndent: number, ordered: boolean): string {
    const items: string[] = [];
    const marker = ordered ? '.' : '-';

    while (this.index < this.lines.length) {
      const raw = this.peek()!;
      if (raw.trim() === '') break;
      const indent = countLeadingTabs(raw);
      const content = raw.slice(indent);
      if (indent !== baseIndent || !content.startsWith(`${marker} `)) break;

      this.index++;
      let body = this.renderInlineLine(content.slice(2));
      const children: string[] = [];

      while (this.index < this.lines.length) {
        const next = this.peek()!;
        if (next.trim() === '') break;
        const nextIndent = countLeadingTabs(next);
        const nextContent = next.slice(nextIndent);

        if (nextIndent < baseIndent) break;
        if (nextIndent === baseIndent && nextContent.startsWith(`${marker} `)) break;
        if (nextIndent === baseIndent && nextContent.startsWith('  ')) {
          this.index++;
          body = this.appendContinuation(body, nextContent.slice(2));
          continue;
        }
        if (nextIndent > baseIndent) {
          children.push(...this.parseBlocks(nextIndent));
          continue;
        }
        break;
      }

      items.push(`<li>${body}${children.join('')}</li>`);
    }

    return ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`;
  }

  private parseLiteralBlock(baseIndent: number): string {
    this.index++;
    const lines: string[] = [];
    let closed = false;

    while (this.index < this.lines.length) {
      const raw = this.peek()!;
      const indent = countLeadingTabs(raw);
      const content = raw.slice(indent);
      if (content === '```' && indent === baseIndent) {
        this.index++;
        closed = true;
        break;
      }
      if (indent < baseIndent) {
        this.errors.push('Cannot deindent in literal block');
        break;
      }
      lines.push(processLiteralLine(raw.slice(baseIndent)));
      this.index++;
    }

    if (!closed) this.errors.push('Expected literal block to end with newline');
    return `<pre><code>${escapeHtml(lines.join('\n'))}</code></pre>`;
  }

  private parseTable(): string {
    const rows: TableRow[] = [];
    let currentRow: TableRow | null = null;
    let currentCell: TableCell | null = null;
    let style = 'border-none';
    let expectedColumns: number | null = null;

    while (this.index < this.lines.length) {
      const raw = this.peek()!;
      if (raw.trim() === '') break;
      const indent = countLeadingTabs(raw);
      if (indent !== 0) {
        this.errors.push('Tables cannot be indented');
        break;
      }

      const marker = raw[0] ?? '';
      if (!['[', '|', ']', ':', ' '].includes(marker)) break;

      if (rows.length === 0) {
        style = marker === '[' ? 'border-all' : marker === ']' ? 'border-outer' : 'border-none';
      }

      if (marker === ' ') {
        if (!currentCell) {
          this.errors.push('No previous cell to continue');
          this.index++;
          continue;
        }
        if (raw.length > 1 && raw[1] !== ' ') {
          this.errors.push("Expected ' ' or a newline");
        }
        currentCell.html += `<br>${inlineFormat(raw.length > 2 ? raw.slice(2) : '', this.errors)}`;
        this.index++;
        continue;
      }

      if (marker === ':' && currentRow === null) {
        this.errors.push('Cannot start a column without starting a row first');
        this.index++;
        continue;
      }

      if (marker === '[' || marker === '|' || marker === ']') {
        if (currentRow !== null) {
          if (expectedColumns === null) expectedColumns = currentRow.cells.length;
          else if (currentRow.cells.length !== expectedColumns) this.errors.push('Each row must have the same number of columns');
        }
        currentRow = { cells: [] };
        rows.push(currentRow);
        currentCell = null;
      }

      const alignChar = raw[1];
      let align: 'left' | 'center' | 'right' = 'left';
      const columnIndex = currentRow!.cells.length;
      if (alignChar === '[' || alignChar === '<') {
        align = 'left';
      } else if (alignChar === '-' || alignChar === '=') {
        align = 'center';
      } else if (alignChar === ']' || alignChar === '>') {
        align = 'right';
      } else if (alignChar === ' ') {
        const previousRow = rows.length >= 2 ? rows[rows.length - 2] : null;
        const inherited = previousRow?.cells[columnIndex];
        if (!inherited) this.errors.push('No previous row to infer alignment from');
        else align = inherited.align;
      } else {
        this.errors.push("Expected one of '[', '-', ']', '<', '=', '>', or ' '");
      }

      if (raw.length > 2 && raw[2] !== ' ') {
        this.errors.push("Expected ' ' or a newline");
      }
      const cellContent = raw.length <= 2 ? '' : raw.slice(3);
      currentCell = { align, html: inlineFormat(cellContent, this.errors) };
      currentRow!.cells.push(currentCell);
      this.index++;
    }

    if (currentRow !== null) {
      if (expectedColumns === null) expectedColumns = currentRow.cells.length;
      else if (currentRow.cells.length !== expectedColumns) this.errors.push('Each row must have the same number of columns');
    }

    const html = rows
      .map(row => `<tr>${row.cells.map(cell => `<td style="text-align:${cell.align}">${cell.html}</td>`).join('')}</tr>`)
      .join('');
    return `<table class="${style}">${html}</table>`;
  }
}

export function renderScdocToHtml(source: string): string {
  return new Parser(source).render();
}
