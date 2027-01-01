import { describe, expect, it } from 'vitest';
import type { MarkdownInline } from './markdown-nodes.js';
import { parseMarkdown } from './parse-markdown.js';

/** The inline nodes of a one-paragraph document. */
function inlines(
  source: string,
  webLinks = true,
  linkSchemes?: string[],
): readonly MarkdownInline[] {
  const [block] = parseMarkdown(source, { webLinks, linkSchemes }).children;
  return block?.type === 'paragraph' ? block.children : [];
}

/** The links of a one-paragraph document, as their address and text. */
function links(source: string): string[] {
  return inlines(source).flatMap((node) =>
    node.type === 'link' && node.children[0]?.type === 'text'
      ? [`${node.href} ${node.children[0].text}`]
      : [],
  );
}

describe('Markdown web links (UIC-MARKDOWN-1.15)', () => {
  it('UIC-MARKDOWN-1.15 links addresses written as plain text, with the words kept', () => {
    expect(inlines('See https://example.com/docs?a=1 now.')).toEqual([
      { type: 'text', text: 'See ' },
      {
        type: 'link',
        href: 'https://example.com/docs?a=1',
        title: null,
        children: [{ type: 'text', text: 'https://example.com/docs?a=1' }],
      },
      { type: 'text', text: ' now.' },
    ]);
    expect(links('Open WWW.Example.org, then HTTP://example.net!')).toEqual([
      'https://WWW.Example.org WWW.Example.org',
      'HTTP://example.net HTTP://example.net',
    ]);
  });

  it('UIC-MARKDOWN-1.15 ends an address before punctuation, quotes and brackets it did not open', () => {
    expect(links('(see https://example.com/a_(b)).')).toEqual([
      'https://example.com/a_(b) https://example.com/a_(b)',
    ]);
    expect(links('"https://example.com/x"|www.example.com>')).toEqual([
      'https://example.com/x https://example.com/x',
      'https://www.example.com www.example.com',
    ]);
    expect(links('*https://example.com/em*')).toEqual([]);
    const [emphasis] = inlines('*https://example.com/em*');
    expect(emphasis).toMatchObject({
      type: 'emphasis',
      children: [{ type: 'link', href: 'https://example.com/em' }],
    });
  });

  it('UIC-MARKDOWN-1.15 leaves authored links, code, words, paths and odd addresses as written', () => {
    expect(
      links('[site](https://example.com) `https://example.com` <https://example.org>'),
    ).toEqual(['https://example.com site', 'https://example.org https://example.org']);
    expect(links('xhttps://example.com /docs/www.example.com user@www.example.com')).toEqual([]);
    expect(links('https://user:secret@example.com https://example https://exa_mple.com')).toEqual(
      [],
    );
    expect(links(String.raw`https://example.com\path www.`)).toEqual([]);
    expect(links('See https://example.com without the option')).toHaveLength(1);
    expect(inlines('See https://example.com', false)).toEqual([
      { type: 'text', text: 'See https://example.com' },
    ]);
  });
});

describe('Markdown link schemes (UIC-MARKDOWN-1.16)', () => {
  it('UIC-MARKDOWN-1.16 keeps links of the host schemes and drops other unknown schemes', () => {
    const source = '[Settings](app:settings) [Run](javascript:run()) [Call](tel:123)';
    expect(inlines(source, false, ['app'])).toEqual([
      {
        type: 'link',
        href: 'app:settings',
        title: null,
        children: [{ type: 'text', text: 'Settings' }],
      },
      { type: 'text', text: ' Run ' },
      { type: 'link', href: 'tel:123', title: null, children: [{ type: 'text', text: 'Call' }] },
    ]);
    expect(inlines('[Settings](app:settings)', false)).toEqual([
      { type: 'text', text: 'Settings' },
    ]);
  });
});
