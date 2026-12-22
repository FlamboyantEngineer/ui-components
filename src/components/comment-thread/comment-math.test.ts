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
