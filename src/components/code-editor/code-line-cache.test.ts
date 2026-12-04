import { describe, expect, it, vi } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { resolveCodeTokenizer } from './code-languages.js';
import type { CodeTokenizer } from './code-layers.js';
import { createCodeLineCache } from './code-line-cache.js';
import { splitTokenLines } from './code-lines.js';

const languages = ['javascript', 'html', 'css', 'python', 'markdown', 'yaml', 'json'] as const;
const sample = [
  '/* A basket */',
  'let basket = "pears and plums"; // ripe',
  "const count = 'twelve' + `${12}`;",
  '<div class="fruit">pear</div>',
  '# heading',
  '"""notes',
  'more"""',
  'fruit: pear',
  '{"fruit": [1, 2.5, true, null]}',
  '',
].join('\n');
const pieces = [
  'a',
  '1',
  ' ',
  '\n',
  '"',
  "'",
  '/',
  '*',
  '#',
  '<',
  '>',
  '{',
  ':',
  '/*',
  '*/',
  '<!--',
];

/** The lines' tokens as a whole-source run of `tokenize` gives them. */
function wholeLines(tokenize: CodeTokenizer, source: string) {
  return splitTokenLines(tokenize(source));
}

describe('code line cache', () => {
  it('UIC-CODE-EDITOR-1.2 tokenizes edits to the same lines as the whole source, checked once typing pauses', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (const language of languages) {
      const tokenize = requireDefined(resolveCodeTokenizer({ language }));
      const cache = createCodeLineCache();
      let source = sample.repeat(3);
      cache.update(source, tokenize);
      for (let edit = 0; edit < 300; edit++) {
        const at = Math.floor(random() * (source.length + 1));
        source =
          random() < 0.4
            ? source.slice(0, at) + source.slice(at + 1 + Math.floor(random() * 3))
            : source.slice(0, at) + pieces[Math.floor(random() * pieces.length)] + source.slice(at);
        const lines = cache.update(source, tokenize);
        expect(lines.map(({ text }) => text)).toEqual(source.split('\n'));
        expect(new Set(lines.map(({ key }) => key)).size).toBe(lines.length);
        cache.verify();
        expect(cache.update(source, tokenize).map(({ tokens }) => tokens)).toEqual(
          wholeLines(tokenize, source),
        );
      }
    }
  });

  it('UIC-CODE-EDITOR-1.2 reads a preset again only around a typed key in a long source', () => {
    const tokenize = requireDefined(resolveCodeTokenizer({ language: 'javascript' }));
    const lines = Array.from(
      { length: 5000 },
      (_, index) => `let row${index} = "pear" // ${index}`,
    );
    const cache = createCodeLineCache();
    cache.update(lines.join('\n'), tokenize);
    const exec = vi.spyOn(RegExp.prototype, 'exec');
    lines[2500] = `let row2500x = "pear" // 2500`;
    cache.update(lines.join('\n'), tokenize);
    expect(exec.mock.calls.length).toBeLessThan(200);
  });

  it('UIC-CODE-EDITOR-1.2 draws again when a quote typed far below pairs with an earlier one', () => {
    const tokenize = requireDefined(resolveCodeTokenizer({ language: 'javascript' }));
    const cache = createCodeLineCache();
    const before = ['let a = "open', ...Array<string>(20).fill('let b = 1'), 'let c = 2'].join(
      '\n',
    );
    cache.update(before, tokenize);
    const after = `${before}"`;
    cache.update(after, tokenize);
    expect(cache.verify()).toBe(true);
    expect(cache.update(after, tokenize).map(({ tokens }) => tokens)).toEqual(
      wholeLines(tokenize, after),
    );
    expect(cache.verify()).toBe(false);
  });

  it('UIC-CODE-EDITOR-1.2 tokenizes the whole source each time for a tokenizer of its own', () => {
    const tokenize = vi.fn<CodeTokenizer>((source) => [{ text: source, type: 'name' }]);
    const cache = createCodeLineCache();
    cache.update('a\nb', tokenize);
    const lines = cache.update('a\nbc', tokenize);
    expect(tokenize).toHaveBeenCalledTimes(2);
    expect(lines.map(({ tokens }) => tokens)).toEqual([
      [{ text: 'a', type: 'name' }],
      [{ text: 'bc', type: 'name' }],
    ]);
    expect(cache.verify()).toBe(false);
  });
});
