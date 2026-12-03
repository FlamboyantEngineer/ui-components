import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { prepareStreamingMarkdown } from './markdown-streaming.js';
import { parseMarkdown } from './parse-markdown.js';
import { parseStreamingMarkdown, type StreamingMarkdownParse } from './parse-streaming-markdown.js';

const reply = [
  '## Install',
  '',
  'Run the **installer** and follow the `prompts`.',
  '',
  '- Download the package',
  '- Open it',
  '',
  '  Then restart.',
  '',
  'After the list.',
  '',
  '```py',
  'print(1)',
  '',
  'value = 2',
  '```',
  '',
  '| City | Trains |',
  '|---|---|',
  '| Lisbon | 12 |',
  '',
  '> A quote',
  'that continues lazily.',
  '',
  '    indented code',
  '',
  'Setext heading',
  '===',
  '',
  '## Install',
  '',
  'Done.',
].join('\n');

/** Every prefix of `source`, parsed as a stream parses it. */
function streamPrefixes(source: string): Array<{ prefix: string; parse: StreamingMarkdownParse }> {
  const parses: Array<{ prefix: string; parse: StreamingMarkdownParse }> = [];
  let previous: StreamingMarkdownParse | null = null;
  for (let end = 1; end <= source.length; end += 1) {
    const prefix = prepareStreamingMarkdown(source.slice(0, end));
    previous = parseStreamingMarkdown(prefix, previous);
    parses.push({ prefix, parse: previous });
  }
  return parses;
}

describe('parseStreamingMarkdown', () => {
  it('UIC-MARKDOWN-1.11 UIC-MARKDOWN-2.13 resolves reference labels with default Unicode caseless matching', () => {
    const beginning = '[STRASSE] [ẞ] [ς] [ı] [İ] [I]\n\nMore text\n\n';
    const definitions = ['[Straße]: /street', '[ss]: /double', '[σ]: /sigma', '[i]: /letter'];
    const source = beginning + definitions.join('\n');
    const whole = parseMarkdown(source);
    expect(whole.children[0]).toMatchObject({
      children: [
        { type: 'link', href: '/street' },
        { type: 'text', text: ' ' },
        { type: 'link', href: '/double' },
        { type: 'text', text: ' ' },
        { type: 'link', href: '/sigma' },
        { type: 'text', text: ' [ı] [İ] ' },
        { type: 'link', href: '/letter' },
      ],
    });
    const previous = parseStreamingMarkdown(beginning, null);
    expect(parseStreamingMarkdown(source, previous).document).toEqual(whole);
  });

  it('UIC-MARKDOWN-1.11 UIC-MARKDOWN-1.13 UIC-MARKDOWN-2.13 resolves 999-character Unicode labels across streamed blocks', () => {
    const label = '🍐'.repeat(999);
    const paragraph = `[${label}] [details][${label}]`;
    const beginning = `${paragraph}\n\nNext block\n\n`;
    const source = `${beginning}[${label}]: /notes`;
    const whole = parseMarkdown(source);
    expect(whole.children[0]).toMatchObject({
      children: [
        { type: 'link', href: '/notes' },
        { type: 'text' },
        { type: 'link', href: '/notes' },
      ],
    });
    expect(
      parseStreamingMarkdown(source, parseStreamingMarkdown(beginning, null)).document,
    ).toEqual(whole);
    const overlong = label + '🍐';
    expect(parseMarkdown(`[${overlong}]\n\n[${overlong}]: /notes`).children[0]).toMatchObject({
      children: [{ type: 'text' }],
    });
  });

  it('UIC-MARKDOWN-2.13 equals a whole parse of the prepared source at every chunk', () => {
    for (const { prefix, parse } of streamPrefixes(reply)) {
      expect(parse.document).toEqual(parseMarkdown(prefix));
    }
  });

  it('UIC-MARKDOWN-2.13 settles tab-only separator lines and retains nonbreaking spaces in a streamed paragraph', () => {
    const separator = '# Part\n\t\n';
    const source = separator + 'North\n\u00a0\nSouth\n';
    const parsed = parseStreamingMarkdown(source, null);
    expect(parsed.settled).toBe(separator);
    expect(parsed.document).toEqual(parseMarkdown(source));
    expect(prepareStreamingMarkdown('North\n\u00a0')).toBe('North\n\u00a0');
  });

  it('UIC-MARKDOWN-2.13 keeps the settled blocks as they were parsed', () => {
    const parses = streamPrefixes(reply).map(({ parse }) => parse);
    const last = requireDefined(parses.at(-1));
    expect(last.settled.length).toBeGreaterThan(reply.length / 2);
    const heading = last.document.children[0];
    const from = parses.findIndex((parse) => parse.settledBlocks[0] === heading);
    expect(from).toBeGreaterThan(0);
    // From the chunk that settled it on, the heading is the same object.
    for (const parse of parses.slice(from)) expect(parse.document.children[0]).toBe(heading);
  });

  it('UIC-MARKDOWN-2.13 gives a heading after the settled point an id the settled ones do not hold', () => {
    const parse = parseStreamingMarkdown('## Install\n\nText\n\n## Install\n\nMore', null);
    expect(parse.settledHeadingIds).toEqual(['install']);
    expect(
      parse.document.children.flatMap((block) => (block.type === 'heading' ? [block.id] : [])),
    ).toEqual(['install', 'install-2']);
  });

  it('UIC-MARKDOWN-2.13 does not settle a piece that leaves a fence open', () => {
    const source = '1. Run:\n   ```sh\n   npm i\n\nText\n```\n\nStill code\n\nMore\n';
    const parse = parseStreamingMarkdown(source, null);
    expect(parse.document).toEqual(parseMarkdown(source));
    // The list item's fence closes at `Text`, and the fence after it takes the rest.
    expect(parse.settled).toBe('');
  });

  it('UIC-MARKDOWN-2.13 parses a source with a link definition whole', () => {
    const settled = parseStreamingMarkdown('Text\n\nSee [docs].\n\nMore', null);
    expect(settled.settled).not.toBe('');
    const defined = parseStreamingMarkdown('Text\n\nSee [docs].\n\n[docs]: /docs\n\nMore', settled);
    expect(defined.settled).toBe('');
    expect(defined.document).toEqual(parseMarkdown('Text\n\nSee [docs].\n\n[docs]: /docs\n\nMore'));
    const quoted = '> Text\n\n> [docs]: /docs\n\nMore';
    expect(parseStreamingMarkdown(quoted, null).settled).toBe('');
    const listed = '- Text\n\n- [docs]: /docs\n\nMore';
    expect(parseStreamingMarkdown(listed, null).settled).toBe('');
  });

  it('UIC-MARKDOWN-2.13 resolves an earlier reference whose definition escapes a bracket', () => {
    const start = 'See [map\\]key].\n\nNotes\nMore';
    const previous = parseStreamingMarkdown(start, null);
    const source = start + '\n\n[map\\]key]: /map';
    const whole = parseMarkdown(source);
    expect(whole.children[0]).toMatchObject({
      children: expect.arrayContaining([expect.objectContaining({ type: 'link', href: '/map' })]),
    });
    expect(parseStreamingMarkdown(source, previous).document).toEqual(whole);
  });

  it('UIC-MARKDOWN-2.13 reads a line of many list markers in one pass', () => {
    const rest = '\n\nMore\n\nEnd';
    // Forty markers with spaces to spare took a backtracking pattern longer than any test waits.
    const nested = `${'-   '.repeat(40)}x${rest}`;
    const parse = parseStreamingMarkdown(nested, null);
    expect(parse.document).toEqual(parseMarkdown(nested));
    expect(parse.settled).not.toBe('');
    const defined = `${'-   '.repeat(40)}[docs]: /docs${rest}`;
    expect(parseStreamingMarkdown(defined, null).settled).toBe('');
    const mixed = ` > 1.  -\t>  12) [docs]: /docs${rest}`;
    expect(parseStreamingMarkdown(mixed, null).settled).toBe('');
    // A marker needs a space after it, as before.
    expect(parseStreamingMarkdown(`Text\n\n-[docs]: /docs${rest}`, null).settled).not.toBe('');
  });

  it('UIC-MARKDOWN-2.13 keeps settling text that only contains a bracket and a colon', () => {
    const source = 'Text\n\n```py\nif x[0]:\n    pass\n```\n\nSee items[1]: two\n\nMore';
    const parse = parseStreamingMarkdown(source, null);
    expect(parse.settled).not.toBe('');
    expect(parse.document).toEqual(parseMarkdown(source));
  });

  it('UIC-MARKDOWN-2.13 reads carriage returns as line ends and keeps settling', () => {
    const windows = reply.replaceAll('\n', '\r\n');
    let previous: StreamingMarkdownParse | null = null;
    for (let end = 1; end <= windows.length; end += 7) {
      const prefix = prepareStreamingMarkdown(windows.slice(0, end));
      previous = parseStreamingMarkdown(prefix, previous);
      expect(previous.document).toEqual(parseMarkdown(prefix));
    }
    expect(requireDefined(previous).settled).not.toBe('');
  });

  it('UIC-MARKDOWN-2.13 reopens the previous list when a replacement continues it', () => {
    const previous = parseStreamingMarkdown('- First\n\nSummary\nMore', null);
    expect(previous.settled).toBe('- First\n\n');
    const source = '- First\n\n- Second\nMore';
    expect(parseStreamingMarkdown(source, previous).document).toEqual(parseMarkdown(source));
  });

  it('UIC-MARKDOWN-2.13 starts over for a source that does not continue the previous one', () => {
    const first = parseStreamingMarkdown('Lisbon\n\nPorto\n', null);
    const next = parseStreamingMarkdown('Madrid\n\nSeville\n', first);
    expect(next.document).toEqual(parseMarkdown('Madrid\n\nSeville\n'));
  });
});
