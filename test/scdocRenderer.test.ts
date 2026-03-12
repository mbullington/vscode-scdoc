import { describe, expect, it } from 'vitest';
import { renderScdocToHtml } from '../src/scdocRenderer';

describe('renderScdocToHtml', () => {
  it('renders a full HTML document with a head for preview styling injection', () => {
    const html = renderScdocToHtml('foo(1)\n\nhello');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<head>');
    expect(html).toContain('</head>');
    expect(html).toContain('<p>hello</p>');
  });

  it('renders the preamble metadata', () => {
    const html = renderScdocToHtml('foo-bar(5) "left meta" "center meta"\n');
    expect(html).toContain('<header class="preamble">');
    expect(html).toContain('foo-bar');
    expect(html).toContain('(5)');
    expect(html).toContain('left meta');
    expect(html).toContain('center meta');
  });

  it('formats inline emphasis and escapes unsafe HTML', () => {
    const html = renderScdocToHtml('foo(1)\n\n*bold* _em_ <script>alert(1)</script>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>em</em>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('renders nested lists and line continuations', () => {
    const html = renderScdocToHtml('foo(1)\n\n- one\n\t- child\n\t  more child\n- two');
    expect(html).toContain('<ul><li>one</li><ul><li>child more child</li></ul><li>two</li></ul>');
  });

  it('renders code fences literally', () => {
    const html = renderScdocToHtml('foo(1)\n\n\\```\nconst x = 1 < 2;\n\\```');
    expect(html).toContain('<pre><code>const x = 1 &lt; 2;</code></pre>');
  });

  it('renders simple tables', () => {
    const src = ['foo(1)', '', '[< Name', ':< Value', '[< Language', ':< scdoc'].join('\n');
    const html = renderScdocToHtml(src);
    expect(html).toContain('<table class="border-all">');
    expect(html).toContain('Name');
    expect(html).toContain('Language');
    expect(html).toContain('scdoc');
  });

  it('shows an error when the preamble is missing', () => {
    const html = renderScdocToHtml('not a preamble');
    expect(html).toContain('Invalid or missing scdoc preamble');
  });
});
