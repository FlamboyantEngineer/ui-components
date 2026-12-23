import { describe, expect, it } from 'vitest';
import { splitCommentMath } from './comment-math.js';

const mathOf = (text: string) =>
  splitCommentMath(text)
    .filter((part) => part.kind === 'math')
    .map((part) => [part.source, part.display]);

describe('splitCommentMath', () => {
  it('UIC-COMMENT-THREAD-3.7 reads $…$ as inline math and $$…$$ as display math', () => {
    expect(splitCommentMath(String.raw`Area $\pi r^2$ then $$ x = 1 $$.`)).toEqual([
      { kind: 'text', text: 'Area ' },
      { kind: 'math', source: String.raw`\pi r^2`, display: false, raw: String.raw`$\pi r^2$` },
      { kind: 'text', text: ' then ' },
      { kind: 'math', source: 'x = 1', display: true, raw: '$$ x = 1 $$' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('UIC-COMMENT-THREAD-3.7 keeps prices, spaced dollars and escaped dollars as text', () => {
    expect(mathOf('Labels cost $5 and $10 per roll.')).toEqual([]);
    expect(mathOf('Pay $ 5 now and $ 6 later.')).toEqual([]);
    expect(mathOf('From $a $ to $b$')).toEqual([['a $ to $b', false]]);
    expect(mathOf(String.raw`Escaped \$x\$ stays, \\$y$ reads.`)).toEqual([['y', false]]);
    expect(mathOf('Closing $x$5 needs no digit after')).toEqual([]);
  });

  it('UIC-COMMENT-THREAD-3.7 keeps code spans and paragraphs whole', () => {
    expect(mathOf('`$` and `$`')).toEqual([]);
    expect(mathOf('$a\n\nb$')).toEqual([]);
    expect(mathOf('$$a\n\nb$$')).toEqual([]);
    expect(mathOf('$$\na + b\n$$')).toEqual([['a + b', true]]);
    expect(mathOf('$$ $$')).toEqual([]);
  });

  it('UIC-COMMENT-THREAD-3.7 returns text without math as one part', () => {
    expect(splitCommentMath('')).toEqual([{ kind: 'text', text: '' }]);
    expect(splitCommentMath('no math')).toEqual([{ kind: 'text', text: 'no math' }]);
  });

  it.each([
    ['list items', '- item $a\n- item b$ done'],
    ['nested list items', '- item $a\n    - item b$ done'],
    ['numbered items', '4. item $a\n5. item b$ done'],
    ['a heading after it', 'text $a\n# Other b$'],
    ['a heading before it', '# Other $a\ntext b$'],
    ['a setext heading', 'Other $a\n===\ntext b$'],
    ['a quote', 'text $a\n> quoted b$'],
    ['a fence', 'text $a\n~~~\ncode b$'],
    ['table cells', '| a | b |\n|---|---|\n| $x | y$ |'],
    ['table rows', 'a | b\n---|---\n1 | $x\n2 | y$'],
    ['a quoted table', '> | a | b |\n> |---|---|\n> | $x | y$ |'],
  ])('UIC-COMMENT-THREAD-3.7 ends inline math with its block: %s', (_name, text) => {
    expect(mathOf(text)).toEqual([]);
  });

  it('UIC-COMMENT-THREAD-3.7 keeps the pipes of math in a table cell and the line breaks of a paragraph', () => {
    expect(mathOf('| a | b |\n|---|---|\n| $|x|$ | $y$ |')).toEqual([
      ['|x|', false],
      ['y', false],
    ]);
    expect(mathOf('one $a | b$ two')).toEqual([['a | b', false]]);
    expect(mathOf('text $a +\nb$ done')).toEqual([['a +\nb', false]]);
  });

  it('UIC-COMMENT-THREAD-3.7 keeps a price and a currency sign apart', () => {
    expect(mathOf('**$5** and **US$**')).toEqual([]);
    expect(mathOf('Costs US$5 or CA$, maybe A$.')).toEqual([]);
    expect(mathOf('**US$** or **CA$**')).toEqual([]);
    expect(mathOf(String.raw`$2 x$, $:=$, $.5$ and $3 \text{ of them}$`)).toEqual([
      ['2 x', false],
      [':=', false],
      ['.5', false],
      [String.raw`3 \text{ of them}`, false],
    ]);
  });

  it.each([
    ['prices before a far dollar', `${'$5 and '.repeat(20_000)}x$`],
    [
      'prices, one per line',
      Array.from({ length: 5000 }, (_, i) => `item ${i} costs $${i} today`).join('\n'),
    ],
    [
      'a table of prices',
      Array.from({ length: 5000 }, (_, i) => `| Item ${i} | $${i}.99 |`).join('\n'),
    ],
    ['dollars that never close', '$a '.repeat(20_000)],
    ['dollars before backslashes', `${'$a '.repeat(5000)}${'\\'.repeat(20_000)}`],
  ])('UIC-COMMENT-THREAD-3.7 reads %s in linear time', (_name, text) => {
    const started = performance.now();
    expect(splitCommentMath(text)).toEqual([{ kind: 'text', text }]);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
