import { describe, expect, it, vi } from 'vitest';
import { buildSearchSnippet, type SearchSnippetData } from './build-search-snippet.js';

/** The snippet for the first `match` in `source`. */
function snippetOf(source: string, match: string, options = {}): SearchSnippetData {
  const start = source.indexOf(match);
  return buildSearchSnippet({ source, start, end: start + match.length }, options);
}

/** The snippet's text as it reads, with its ellipses. */
function read(snippet: SearchSnippetData): string {
  const { lead, near, match, after, isStartOmitted, isEndOmitted } = snippet;
  return `${isStartOmitted ? '…' : ''}${lead}${near}[${match}]${after}${isEndOmitted ? '…' : ''}`;
}

const passage =
  'Peel the pears and cut each one in half, then poach the halves in a light syrup until a ' +
  'knife slides in easily, and lay them on the tart before glazing them with warm apricot jam.';

const boundaries = (source: string) =>
  new Set([
    ...Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(source),
      (part) => part.index,
    ),
    source.length,
  ]);

describe('buildSearchSnippet', () => {
  it('UIC-SEARCH-PANE-4.1 keeps the whole source when it fits, with no ellipsis', () => {
    const snippet = snippetOf('Poach the pears gently.', 'pears');
    expect(read(snippet)).toBe('Poach the [pears] gently.');
    expect(snippet).toMatchObject({
      start: 0,
      end: 23,
      isStartOmitted: false,
      isEndOmitted: false,
    });
    expect(snippet.near).toBe('the ');
    expect(snippet.lead).toBe('Poach ');
  });

  it('UIC-SEARCH-PANE-4.1 cuts the context at whole words and reports the source offsets', () => {
    const snippet = snippetOf(passage, 'syrup', { beforeLength: 20, afterLength: 22 });
    expect(read(snippet)).toBe('…halves in a light [syrup] until a knife slides…');
    expect(passage.slice(snippet.start, snippet.end)).toBe(
      'halves in a light syrup until a knife slides',
    );
    expect(snippet.near).toBe('light ');
    expect(snippet.lead).toBe('halves in a ');
  });

  it('UIC-SEARCH-PANE-4.1 writes line breaks and space runs as one space, on one line', () => {
    const source = 'First line ends\n\n   and   the next\tline goes on';
    const snippet = snippetOf(source, 'the next\tline');
    expect(read(snippet)).toBe('First line ends and [the next line] goes on');
    expect(snippet.after).toBe(' goes on');
    const spaced = snippetOf('word \n match', ' \n match');
    expect(read(spaced)).toBe('word[ match]');
  });

  it('UIC-SEARCH-PANE-4.1 keeps the source spaces beside the match and invents none', () => {
    expect(read(snippetOf('pears, then plums', 'then'))).toBe('pears, [then] plums');
    expect(read(snippetOf('pears,then plums', 'then'))).toBe('pears,[then] plums');
    expect(read(snippetOf('(pears)', 'pears'))).toBe('([pears])');
  });

  it('UIC-SEARCH-PANE-4.1 shows a match inside a word with the rest of the word', () => {
    const snippet = snippetOf('the unpeeled pear', 'peel');
    expect(read(snippet)).toBe('the un[peel]ed pear');
    expect(snippet.near).toBe('the un');
  });

  it('UIC-SEARCH-PANE-4.1 stops at the document boundaries without ellipses', () => {
    expect(read(snippetOf('pears are ripe', 'pears'))).toBe('[pears] are ripe');
    expect(read(snippetOf('ripe pears', 'pears'))).toBe('ripe [pears]');
    const all = snippetOf('pears', 'pears');
    expect(all).toMatchObject({ lead: '', near: '', after: '', start: 0, end: 5 });
  });

  it('UIC-SEARCH-PANE-4.1 cuts a word too long to keep whole, with an ellipsis', () => {
    const long = `${'x'.repeat(60)}needle${'y'.repeat(60)}`;
    const snippet = snippetOf(long, 'needle', { beforeLength: 10, afterLength: 10 });
    expect(read(snippet)).toBe(`…${'x'.repeat(10)}[needle]${'y'.repeat(10)}…`);
  });

  it('UIC-SEARCH-PANE-4.1 never splits a grapheme or surrogate pair when it cuts', () => {
    const emoji = '👩‍👩‍👧';
    const source = `${emoji.repeat(6)}match${emoji.repeat(6)}`;
    const snippet = snippetOf(source, 'match', { beforeLength: 9, afterLength: 9 });
    expect(snippet.isStartOmitted).toBe(true);
    expect(snippet.isEndOmitted).toBe(true);
    expect(snippet.near.length % emoji.length).toBe(0);
    expect(snippet.after.length % emoji.length).toBe(0);
    expect(snippet.near.length).toBeLessThanOrEqual(9);
  });

  it('UIC-SEARCH-PANE-4.1 cuts at grapheme boundaries of the whole source, for flag runs and long clusters', () => {
    const flags = '🇺🇸'.repeat(20);
    const cluster = `a${'\u0301'.repeat(60)}`;
    const cases = [
      { source: `${flags}needle${flags}`, options: { beforeLength: 9, afterLength: 9 } },
      { source: `${flags}needle${flags}`, options: { beforeLength: 10, afterLength: 11 } },
      {
        source: `${'x'.repeat(30)}${cluster}${'x'.repeat(30)}needle`,
        options: { beforeLength: 80 },
      },
      {
        source: `needle${'x'.repeat(30)}${cluster}${'x'.repeat(30)}`,
        options: { afterLength: 80 },
      },
      {
        source: `${'x'.repeat(30)} ${cluster} needle ${cluster} ${'x'.repeat(30)}`,
        options: { beforeLength: 40, afterLength: 40 },
      },
    ];
    for (const { source, options } of cases) {
      const snippet = snippetOf(source, 'needle', options);
      const valid = boundaries(source);
      expect(valid.has(snippet.start), `start ${String(snippet.start)}`).toBe(true);
      expect(valid.has(snippet.end), `end ${String(snippet.end)}`).toBe(true);
      const matchStart = source.indexOf('needle');
      expect(matchStart - snippet.start).toBeLessThanOrEqual(options.beforeLength ?? 40);
      expect(snippet.end - matchStart - 6).toBeLessThanOrEqual(options.afterLength ?? 80);
    }
    const flagged = snippetOf(`${flags}needle${flags}`, 'needle', {
      beforeLength: 9,
      afterLength: 9,
    });
    expect([72, 76]).toContain(flagged.start);
    expect(flagged.near.startsWith('🇺🇸')).toBe(true);
  });

  it('UIC-SEARCH-PANE-4.1 cuts Unicode text at word boundaries', () => {
    const snippet = snippetOf('Les poires mûres sont cuites à feu doux.', 'cuites', {
      beforeLength: 12,
      afterLength: 8,
    });
    expect(read(snippet)).toBe('…mûres sont [cuites] à feu…');
  });

  it('UIC-SEARCH-PANE-4.1 keeps the full match when no context is requested', () => {
    const snippet = snippetOf('A ripe pear', 'ripe', { beforeLength: 0, afterLength: 0 });
    expect(snippet).toMatchObject({ start: 2, end: 6, near: '', after: '', match: 'ripe' });
  });

  it('UIC-SEARCH-PANE-4.1 uses the given match offsets with zero context inside a grapheme', () => {
    const source = 'Xe\u0301Y';
    const options = { beforeLength: 0, afterLength: 0 };
    expect(buildSearchSnippet({ source, start: 1, end: 2 }, options)).toMatchObject({
      start: 1,
      end: 2,
      match: 'e',
      lead: '',
      near: '',
      after: '',
    });
    expect(buildSearchSnippet({ source, start: 2, end: 3 }, options)).toMatchObject({
      start: 2,
      end: 3,
      match: '\u0301',
      lead: '',
      near: '',
      after: '',
    });
  });

  it('UIC-SEARCH-PANE-4.1 keeps the full match when context cuts would cross its edges', () => {
    const source = `Xe${'\u0301'.repeat(12)}Y`;
    const options = { beforeLength: 1, afterLength: 1 };
    expect(buildSearchSnippet({ source, start: 6, end: 8 }, options)).toMatchObject({
      start: 6,
      end: 8,
      match: '\u0301\u0301',
      lead: '',
      near: '',
      after: '',
    });
  });

  it('UIC-SEARCH-PANE-4.1 bounds invalid counts before scanning for word boundaries', () => {
    const snippet = buildSearchSnippet(
      { source: 'ripe pears', start: Number.NaN, end: 4.5 },
      { beforeLength: -1, afterLength: Number.NaN },
    );
    expect(snippet).toMatchObject({ start: 0, end: 4, near: '', after: '', match: 'ripe' });
  });

  it('UIC-SEARCH-PANE-4.1 keeps whole words and Unicode clusters without Intl.Segmenter', () => {
    const boundaries = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    vi.stubGlobal('Intl', Object.create(Intl, { Segmenter: { value: undefined } }));
    expect(
      read(snippetOf(passage, 'syrup', { beforeLength: 20, afterLength: 22, locale: 'en-US' })),
    ).toBe('…halves in a light [syrup] until a knife slides…');
    for (const cluster of ['🇫🇷', '👩‍👩‍👧', 'e\u0301', 'ग्‍ष']) {
      const context = cluster.repeat(8);
      const source = context + 'match' + context;
      const valid = new Set([...boundaries.segment(source)].map((part) => part.index));
      const snippet = snippetOf(source, 'match', { beforeLength: 3, afterLength: 3 });
      expect(snippet.match).toBe('match');
      expect(valid.has(snippet.start)).toBe(true);
      expect(valid.has(snippet.end)).toBe(true);
    }
  });

  it('UIC-SEARCH-PANE-4.1 clamps offsets outside the source', () => {
    const snippet = buildSearchSnippet({ source: 'pears', start: -4, end: 99 });
    expect(snippet).toMatchObject({ match: 'pears', start: 0, end: 5 });
  });
});
