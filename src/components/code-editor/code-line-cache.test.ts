import { describe, expect, it, vi } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { createCodeTokenizer, resolveCodeTokenizer } from './code-languages.js';
import type { CodeTokenizer } from './code-layers.js';
import { createCodeLineCache } from './code-line-cache.js';
import { splitTokenLines } from './code-lines.js';

const languages = [
  'javascript',
  'typescript',
  'html',
  'css',
  'sql',
  'python',
  'java',
  'markdown',
  'c',
  'cpp',
  'yaml',
  'xml',
  'shell',
  'json',
] as const;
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
  '`',
  '\\',
  "'''",
  '"""',
  '```',
  '=',
];

/** The lines' tokens as a whole-source run of `tokenize` gives them. */
function wholeLines(tokenize: CodeTokenizer, source: string) {
  return splitTokenLines(tokenize(source));
}

describe('code line cache', () => {
  it('UIC-CODE-EDITOR-1.2 tokenizes edits of every preset to the same lines as the whole source', () => {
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
        expect(lines.map(({ tokens }) => tokens)).toEqual(wholeLines(tokenize, source));
      }
    }
  });

  it('UIC-CODE-EDITOR-1.2 tokenizes a tag typed over several lines as the whole source does', () => {
    const typed = [
      '<button',
      '\n  type="button"',
      '\n  class="x"',
      '\n  disabled',
      '\n>',
      'Go',
      '</button>',
    ];
    for (const language of languages) {
      const tokenize = requireDefined(resolveCodeTokenizer({ language }));
      for (const [before, after] of [
        ['', ''],
        ['<div>\n', '\n</div>'],
      ] as const) {
        const cache = createCodeLineCache();
        let typedSoFar = '';
        cache.update(before + after, tokenize);
        for (const piece of typed) {
          for (const character of piece) {
            typedSoFar += character;
            const source = before + typedSoFar + after;
            const lines = cache.update(source, tokenize);
            expect(lines.map(({ tokens }) => tokens)).toEqual(wholeLines(tokenize, source));
          }
        }
      }
    }
  });

  it('UIC-CODE-EDITOR-1.2 reads a preset only as far as the lines asked for, the rest when asked', () => {
    let seed = 11;
    const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (const language of languages) {
      const tokenize = requireDefined(resolveCodeTokenizer({ language }));
      const cache = createCodeLineCache();
      let source = sample.repeat(4);
      cache.update(source, tokenize, 3);
      for (let edit = 0; edit < 200; edit++) {
        const at = Math.floor(random() * (source.length + 1));
        source =
          random() < 0.4
            ? source.slice(0, at) + source.slice(at + 1 + Math.floor(random() * 3))
            : source.slice(0, at) + pieces[Math.floor(random() * pieces.length)] + source.slice(at);
        const upTo = Math.floor(random() * 12);
        const lines = cache.update(source, tokenize, upTo);
        expect(lines.map(({ text }) => text)).toEqual(source.split('\n'));
        expect(new Set(lines.map(({ key }) => key)).size).toBe(lines.length);
        const further = cache.update(source, tokenize, upTo + 8);
        expect(further.map(({ text }) => text)).toEqual(source.split('\n'));
        if (edit % 10 === 9) {
          expect(cache.update(source, tokenize).map(({ tokens }) => tokens)).toEqual(
            wholeLines(tokenize, source),
          );
        }
      }
    }
  });

  it('UIC-CODE-EDITOR-1.2 leaves the lines past those asked for unread until they are asked for', () => {
    const tokenize = requireDefined(resolveCodeTokenizer({ language: 'javascript' }));
    const source = Array.from({ length: 5000 }, (_, index) => `let row${index} = 1`).join('\n');
    const cache = createCodeLineCache();
    const exec = vi.spyOn(RegExp.prototype, 'exec');
    const lines = cache.update(source, tokenize, 10);
    expect(exec.mock.calls.length).toBeLessThan(500);
    exec.mockRestore();
    expect(lines[4000]?.tokens).toEqual([{ text: 'let row4000 = 1' }]);
    // A pause reads nothing more: the preset's tokens need no check against the whole source.
    expect(cache.verify()).toBe(false);
    expect(cache.update(source, tokenize, 10)[4000]?.tokens).toEqual([{ text: 'let row4000 = 1' }]);
    expect(cache.update(source, tokenize, 4000)[4000]?.tokens).toEqual(
      wholeLines(tokenize, source)[4000],
    );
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

  it('UIC-CODE-EDITOR-1.2 keeps a preset line when a quote is typed far below it', () => {
    const tokenize = requireDefined(resolveCodeTokenizer({ language: 'javascript' }));
    const cache = createCodeLineCache();
    const before = ['let a = "open', ...Array<string>(20).fill('let b = 1'), 'let c = 2'].join(
      '\n',
    );
    const opened = cache.update(before, tokenize)[0];
    const after = `${before}"`;
    const lines = cache.update(after, tokenize);
    expect(lines[0]).toBe(opened);
    expect(lines.map(({ tokens }) => tokens)).toEqual(wholeLines(tokenize, after));
    expect(cache.verify()).toBe(false);
  });

  it('UIC-CODE-EDITOR-1.2 checks custom syntax against the whole source in slices once typing pauses', () => {
    const tokenize = createCodeTokenizer([{ type: 'string', pattern: /"[^"]*"/ }]);
    const cache = createCodeLineCache();
    const before = ['a = "open', ...Array<string>(20).fill('b = 1'), 'c = 2'].join('\n');
    cache.update(before, tokenize);
    const after = `${before}"`;
    cache.update(after, tokenize);
    const results = [];
    for (let result = cache.check(2); ; result = cache.check(2)) {
      results.push(result);
      if (result !== 'pending') break;
    }
    expect(results.length).toBeGreaterThan(1);
    expect(results.at(-1)).toBe(true);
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
