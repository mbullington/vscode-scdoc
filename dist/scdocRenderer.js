"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderScdocToHtml = renderScdocToHtml;
function escapeHtml(text) {
    return text.replace(/[&<>\"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}
function inlineFormat(text) {
    let out = '';
    for (let i = 0; i < text.length;) {
        const ch = text[i];
        if (ch === '\\') {
            if (i + 1 < text.length)
                out += escapeHtml(text[i + 1]);
            i += Math.min(2, text.length - i);
            continue;
        }
        if ((ch === '*' || ch === '_') && i + 1 < text.length) {
            const isUnderscore = ch === '_';
            const prev = i > 0 ? text[i - 1] : '';
            if (isUnderscore && /[A-Za-z0-9]/.test(prev)) {
                out += ch;
                i++;
                continue;
            }
            let j = i + 1;
            let found = -1;
            while (j < text.length) {
                if (text[j] === '\\') {
                    j += 2;
                    continue;
                }
                if (text[j] === ch) {
                    if (isUnderscore) {
                        const next = j + 1 < text.length ? text[j + 1] : '';
                        if (/[A-Za-z0-9]/.test(next)) {
                            j++;
                            continue;
                        }
                    }
                    found = j;
                    break;
                }
                j++;
            }
            if (found > i + 1) {
                const inner = text.slice(i + 1, found);
                if (!inner.includes(ch === '*' ? '_' : '*')) {
                    const tag = ch === '*' ? 'strong' : 'em';
                    out += `<${tag}>${inlineFormat(inner)}</${tag}>`;
                    i = found + 1;
                    continue;
                }
            }
        }
        out += escapeHtml(ch);
        i++;
    }
    return out;
}
function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'section';
}
function flushParagraph(buf, out) {
    if (!buf.length)
        return;
    out.push(`<p>${inlineFormat(buf.join(' '))}</p>`);
    buf.length = 0;
}
function flushCode(buf, out) {
    if (!buf.length)
        return;
    out.push(`<pre><code>${escapeHtml(buf.join('\n'))}</code></pre>`);
    buf.length = 0;
}
function flushList(items, out) {
    if (!items.length)
        return;
    let html = '';
    let currentDepth = 0;
    const open = (ordered) => { html += ordered ? '<ol>' : '<ul>'; currentDepth++; };
    const close = (ordered) => { html += ordered ? '</ol>' : '</ul>'; currentDepth--; };
    const stack = [];
    for (const item of items) {
        while (currentDepth > item.depth)
            close(stack.pop());
        while (currentDepth < item.depth) {
            stack.push(item.ordered);
            open(item.ordered);
        }
        if (stack[currentDepth - 1] !== item.ordered) {
            close(stack.pop());
            stack.push(item.ordered);
            open(item.ordered);
        }
        html += `<li>${item.html}</li>`;
    }
    while (currentDepth > 0)
        close(stack.pop());
    out.push(html);
    items.length = 0;
}
function flushIndent(buf, out) {
    if (!buf.length)
        return;
    out.push(`<blockquote>${buf.map(line => `<p>${inlineFormat(line)}</p>`).join('')}</blockquote>`);
    buf.length = 0;
}
function flushTable(rows, out) {
    if (!rows.length)
        return;
    const first = rows[0].outer;
    const tableClass = first === '[' ? 'border-all' : first === ']' ? 'border-outer' : 'border-none';
    const parts = [`<table class="${tableClass}">`];
    for (const row of rows) {
        parts.push('<tr>');
        for (const cell of row.cells) {
            parts.push(`<td style="text-align:${cell.align}">${cell.html}</td>`);
        }
        parts.push('</tr>');
    }
    parts.push('</table>');
    out.push(parts.join(''));
    rows.length = 0;
}
function parsePreamble(line) {
    const m = line.match(/^([A-Za-z0-9][A-Za-z0-9_.-]*)\(([^()\s]+)\)(?:\s+"([^"]*)")?(?:\s+"([^"]*)")?\s*$/);
    if (!m)
        return null;
    return { name: m[1], section: m[2], left: m[3], center: m[4] };
}
function renderScdocToHtml(source) {
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    const paragraph = [];
    const code = [];
    const listItems = [];
    const indentBuf = [];
    const tableRows = [];
    let inCode = false;
    let currentTable = null;
    let preambleDone = false;
    let title = 'scdoc preview';
    const flushAll = () => {
        flushParagraph(paragraph, out);
        flushCode(code, out);
        flushList(listItems, out);
        flushIndent(indentBuf, out);
        flushTable(tableRows, out);
        currentTable = null;
    };
    for (let idx = 0; idx < lines.length; idx++) {
        const raw = lines[idx];
        if (!preambleDone) {
            if (raw.trim() === '')
                continue;
            const p = parsePreamble(raw.trim());
            if (p) {
                title = `${p.name}(${p.section})`;
                out.push(`<header class="preamble"><h1>${escapeHtml(p.name)}<span class="section">(${escapeHtml(p.section)})</span></h1>${p.left ? `<div class="meta left">${escapeHtml(p.left)}</div>` : ''}${p.center ? `<div class="meta center">${escapeHtml(p.center)}</div>` : ''}</header>`);
            }
            else {
                out.push(`<div class="error">Invalid or missing scdoc preamble. Expected <code>name(section)</code> on the first non-empty line.</div>`);
                paragraph.push(raw);
            }
            preambleDone = true;
            continue;
        }
        if (inCode) {
            if (raw.trim() === '\\```') {
                inCode = false;
                flushCode(code, out);
            }
            else
                code.push(raw.replace(/\\(.)/g, '$1'));
            continue;
        }
        if (raw.trim() === '\\```') {
            flushAll();
            inCode = true;
            continue;
        }
        if (raw.trim() === '') {
            flushAll();
            continue;
        }
        if (raw.startsWith('; '))
            continue;
        const heading = raw.match(/^(#{1,2})\s+(.+)$/);
        if (heading) {
            flushAll();
            const level = heading[1].length === 1 ? 2 : 3;
            const text = heading[2].trim();
            const id = slugify(text);
            out.push(`<h${level} id="${id}">${escapeHtml(text)}</h${level}>`);
            continue;
        }
        const tableStart = raw.match(/^([\[\|\]])([\[\-\] <=:>])\s?(.*)$/);
        const tableCont = raw.match(/^([:| ])([\[\-\] <=:>])\s?(.*)$/);
        if (tableStart || (tableRows.length && tableCont)) {
            flushParagraph(paragraph, out);
            flushList(listItems, out);
            flushIndent(indentBuf, out);
            const m = (tableStart || tableCont);
            const outer = m[1];
            const alignChar = m[2];
            const content = m[3] ?? '';
            const align = alignChar === ']' || alignChar === '>' ? 'right' : alignChar === '-' || alignChar === '=' ? 'center' : 'left';
            if (outer !== ' ' && outer !== ':') {
                currentTable = { outer, cells: [] };
                tableRows.push(currentTable);
            }
            if (!currentTable) {
                currentTable = tableRows[tableRows.length - 1] ?? null;
            }
            if (outer === ' ') {
                const cell = currentTable?.cells[currentTable.cells.length - 1];
                if (cell)
                    cell.html += `<br>${inlineFormat(content)}`;
            }
            else {
                currentTable?.cells.push({ align, html: inlineFormat(content) });
            }
            continue;
        }
        const list = raw.match(/^(\t*)([-.])\s+(.*)$/);
        if (list) {
            flushParagraph(paragraph, out);
            flushIndent(indentBuf, out);
            flushTable(tableRows, out);
            listItems.push({ depth: list[1].length + 1, ordered: list[2] === '.', html: inlineFormat(list[3].replace(/\+\+$/, '')) + (list[3].endsWith('++') ? '<br>' : '') });
            continue;
        }
        const listCont = raw.match(/^(\t*)(  )(.*)$/);
        if (listCont && listItems.length) {
            const last = listItems[listItems.length - 1];
            if (last.depth === listCont[1].length + 1) {
                last.html += ` ${inlineFormat(listCont[3].replace(/\+\+$/, ''))}${listCont[3].endsWith('++') ? '<br>' : ''}`;
                continue;
            }
        }
        const indent = raw.match(/^(\t+)(.*)$/);
        if (indent) {
            flushParagraph(paragraph, out);
            flushList(listItems, out);
            flushTable(tableRows, out);
            indentBuf.push(indent[2]);
            continue;
        }
        flushIndent(indentBuf, out);
        flushList(listItems, out);
        flushTable(tableRows, out);
        paragraph.push(raw.endsWith('++') ? `${raw.slice(0, -2)}<br>` : raw);
    }
    flushAll();
    if (inCode)
        flushCode(code, out);
    return `<!doctype html><html><body><main class="scdoc-root"><div class="document-title" hidden>${escapeHtml(title)}</div>${out.join('\n')}</main></body></html>`;
}
//# sourceMappingURL=scdocRenderer.js.map