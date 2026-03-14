import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderScdocToHtml } from '../src/scdocRenderer';

function render(input: string) {
  return renderScdocToHtml(input);
}

function expectError(input: string, message: string) {
  expect(render(input)).toContain(message);
}

function expectNoError(input: string, message: string) {
  expect(render(input)).not.toContain(message);
}

describe('renderScdocToHtml', () => {
  it('renders a full HTML document with a head for preview styling injection', () => {
    const html = render('foo(1)\n\nhello');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<head>');
    expect(html).toContain('</head>');
    expect(html).toContain('<p>hello</p>');
  });

  describe('upstream parity: preamble', () => {
    it('rejects invalid preambles that upstream scdoc rejects', () => {
      expectError('(8)', 'Invalid or missing scdoc preamble');
      expectError('test', 'Invalid or missing scdoc preamble');
      expectError('test()', 'Invalid or missing scdoc preamble');
      expectError('!!!!(8)', 'Invalid or missing scdoc preamble');
      expectError('test(hello)', 'Invalid or missing scdoc preamble');
      expectError('test(100)', 'Invalid or missing scdoc preamble');
      expectError('test(100hello)', 'Invalid or missing scdoc preamble');
      expectError('test(8 hello)', 'Invalid or missing scdoc preamble');
    });

    it('accepts valid preambles and extra fields', () => {
      expectNoError('test(8)', 'Invalid or missing scdoc preamble');
      expectNoError('test(8hello)', 'Invalid or missing scdoc preamble');

      const oneExtra = render('test-manual(8) "Footer"\n');
      expect(oneExtra).toContain('test-manual');
      expect(oneExtra).toContain('Footer');

      const twoExtras = render('test-manual(8) "Footer" "Header"\n');
      expect(twoExtras).toContain('Footer');
      expect(twoExtras).toContain('Header');

      const emptyFooter = render('test-manual(8) "" "Header"\n');
      expect(emptyFooter).toContain('class="meta left"></div>');
      expect(emptyFooter).toContain('Header');
    });
  });

  describe('upstream parity: heading', () => {
    it('rejects invalid headings and keeps valid ones', () => {
      expectError('test(8)\n\n### this is not a valid heading', 'Only headings up to two levels deep are permitted');
      expectError('test(8)\n\n#needs a space there', 'Invalid start of heading');

      const html = render('test(8)\n\n# HEADER\n## SUBHEADER\n# HEADING --head -h 2026-02-11');
      expect(html).toContain('<h2 id="header">HEADER</h2>');
      expect(html).toContain('<h3 id="subheader">SUBHEADER</h3>');
      expect(html).toContain('HEADING --head -h 2026-02-11');
    });
  });

  describe('upstream parity: inline formatting', () => {
    it('matches upstream inline formatting rules', () => {
      expectError('test(8)\n\n_hello *world*_', 'Cannot nest inline formatting');

      expect(render('test(8)\n\nhello_world')).toContain('<p>hello_world</p>');
      expect(render('test(8)\n\n_hello_world_')).toContain('<em>hello_world</em>');
      expect(render('test(8)\n\n*hello_world*')).toContain('<strong>hello_world</strong>');
      expect(render('test(8)\n\nhello *world*')).toContain('hello <strong>world</strong>');
      expect(render('test(8)\n\nhello _world_')).toContain('hello <em>world</em>');
      expect(render('test(8)\n\n*hello*_world_')).toContain('<strong>hello</strong><em>world</em>');
      expect(render('test(8)\n\n_hello_*world*')).toContain('<em>hello</em><strong>world</strong>');
      expect(render('test(8)\n\nhello \\_world\\_')).toContain('<p>hello _world_</p>');
      expect(render('test(8)\n\nBody: --body -b -1 long-term')).toContain('Body: --body -b -1 long-term');
    });
  });

  describe('upstream parity: line breaks', () => {
    it('matches upstream line-break behavior', () => {
      expect(render('test(8)\n\nhello++\nworld')).toContain('<p>hello<br>world</p>');
      expect(render('test(8)\n\ntest\n\thello++\n\tworld')).toContain('<div class="indent-block"><p>hello<br>world</p></div>');
      expectError('test(8)\n\nhello++\n\nworld', 'Explicit line breaks cannot be followed by a blank line');
      expect(render('test(8)\n\nhello+world')).toContain('<p>hello+world</p>');
      expect(render('test(8)\n\nhello++world')).toContain('<p>hello++world</p>');
      expect(render('test(8)\n\nhello++\n_world_')).toContain('<p>hello<br><em>world</em></p>');
    });
  });

  describe('upstream parity: lists', () => {
    it('renders lists and list line breaks', () => {
      expect(render('test(8)\n\n- Item 1\n- Item 2')).toContain('<ul><li>Item 1</li><li>Item 2</li></ul>');
      expect(render('test(8)\n\n- Item 1++\n  Where am I rendered?')).toContain('<ul><li>Item 1<br>Where am I rendered?</li></ul>');
    });
  });

  describe('upstream parity: comments', () => {
    it('ignores valid comments and rejects invalid comments', () => {
      const valid = render('test(8)\n\n; this is a comment\n\nHello world!');
      expect(valid).toContain('<p>Hello world!</p>');
      expect(valid).not.toContain('this is a comment');
      expectError('test(8)\n\n;this is an invalid comment\n\nHello world!', 'Expected space after ; to begin comment');
    });
  });

  describe('upstream parity: indent', () => {
    it('handles indent rules like upstream', () => {
      const html = render('test(8)\n\nNot indented\n\tIndented one level\nNot indented');
      expect(html).toContain('<p>Not indented</p>');
      expect(html).toContain('<div class="indent-block"><p>Indented one level</p></div>');
      expect(html).toContain('<p>Not indented</p>');

      expectError('test(8)\n\nNot indented\n\tIndented one level\n\t\t\tIndented three levels\nNot indented', 'Indented by an amount greater than 1');

      expectNoError('test(8)\n\nNot indented\n\tIndented one level\n\t\tIndented two levels\nNot indented', 'Indented by an amount greater than 1');
      expectNoError('test(8)\n\nThis is some code:\n\n```\nfoobar:\n                # asdf\n```', 'Cannot deindent in literal block');
      expectNoError('test(8)\n\n\t```\n\tThis block is indented.\n\t```', 'Cannot deindent in literal block');
      expectError('test(8)\n\n\t\t```\n\t\tThis block is indented.\n\tThis line is dedented past the start of the block.\n\t\t```', 'Cannot deindent in literal block');
    });
  });

  describe('upstream parity: tables', () => {
    it('handles table rules from upstream tests', () => {
      expectNoError('bug-example(1)\n\n[[ *Foo*\n:- \n:-\n', 'Each row must have the same number of columns');
      expectError('bug-example(1)\n\n[-\n:-\n:-\n|-\n:-\n|-\n:-\n:-\n', 'Each row must have the same number of columns');

      const html = render('test(8)\n\n|[ --tab -t -3 long-term\n');
      expect(html).toContain('<table class="border-none">');
      expect(html).toContain('--tab -t -3 long-term');
    });
  });

  describe('upstream parity: character substitution', () => {
    it('keeps preview text readable for upstream substitution cases', () => {
      expect(render('test(8)\n\n_hello~_')).toContain('<em>hello~</em>');
      expect(render('test(8)\n\n_hello^_')).toContain('<em>hello^</em>');
      expect(render('test(8)\n\nhello --world -1 long-term')).toContain('hello --world -1 long-term');
    });
  });

  describe('regression: deus.conf(5)', () => {
    it('renders the real example without obvious preview breakage', () => {
      const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'deus.conf.scd'), 'utf8');
      const html = render(fixture);
      expect(html).toContain('<h2 id="examples">EXAMPLES</h2>');
      expect(html).toContain('<pre><code>users = aja');
      expect(html).toContain('<em>WAYLAND_DISPLAY</em>');
      expect(html).toContain('<h3 id="options">OPTIONS</h3>');
      expect(html).toContain('<strong>users</strong>');
      expect(html).toContain('<ul><li>Ted Unangst');
      expect(html).not.toContain('error-list');
    });
  });
});
