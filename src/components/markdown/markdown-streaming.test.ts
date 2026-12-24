import { describe, expect, it } from 'vitest';
import { prepareStreamingMarkdown } from './markdown-streaming.js';
import { parseMarkdown } from './parse-markdown.js';

const prepare = prepareStreamingMarkdown;

describe('prepareStreamingMarkdown', () => {
  it('UIC-MARKDOWN-2.11 keeps a closed span before a supplementary Unicode symbol', () => {
    expect(prepare('_ripe_🍐 ready')).toBe('_ripe_🍐 ready');
  });

  it('UIC-MARKDOWN-2.11 shows an unclosed fence as code and holds back a partial closing fence', () => {
    expect(prepare('Run:\n\n```sh\nnpm test')).toBe('Run:\n\n```sh\nnpm test');
    expect(prepare('```sh\nnpm *test')).toBe('```sh\nnpm *test');
    expect(prepare('```sh\nnpm test\n``')).toBe('```sh\nnpm test');
    expect(prepare('~~~~\ncode\n~~~')).toBe('~~~~\ncode');
    expect(prepare('- step\n\n  ```js\n  run()\n  `')).toBe('- step\n\n  ```js\n  run()');
    const [block] = parseMarkdown(prepare('```py\nprint(1)\n``')).children;
    expect(block).toEqual({ type: 'codeBlock', language: 'py', text: 'print(1)' });
  });

  it('UIC-MARKDOWN-2.11 keeps literal markers inside fenced code', () => {
    for (const marker of ['> ~~~', '- ~~~', '    ~~~', '\t~~~']) {
      for (const tail of ['123', '**bold', '> ~~', '    ~~']) {
        const source = `~~~md\n${marker}\n${tail}`;
        expect(prepare(source)).toBe(source);
      }
    }
  });

  it('UIC-MARKDOWN-2.11 closes a fence only within the quote or list that opened it', () => {
    expect(prepare('> ~~~md\n> > ~~~\n> 123')).toBe('> ~~~md\n> > ~~~\n> 123');
    expect(prepare('> ~~~md\n> code\n> ~~')).toBe('> ~~~md\n> code');
    expect(prepare('- ~~~md\n  code\n  ~~')).toBe('- ~~~md\n  code');
    expect(prepare('- note\n\n  > ~~~md\n  > code\n  > ~~')).toBe('- note\n\n  > ~~~md\n  > code');
    expect(prepare('- ~~~md\n  code\n  ~~~\n  **text')).toBe('- ~~~md\n  code\n  ~~~\n  **text**');
    expect(prepare('> ~~~md\n> code\n**text')).toBe('> ~~~md\n> code\n**text**');
    expect(prepare('- ~~~md\n  code\n\n**text')).toBe('- ~~~md\n  code\n\n**text**');
  });

  it('UIC-MARKDOWN-2.11 holds back a last line that cannot be read yet', () => {
    expect(prepare('Intro\n```py')).toBe('Intro');
    expect(prepare('Intro\n``')).toBe('Intro');
    expect(prepare('A paragraph\n-')).toBe('A paragraph');
    expect(prepare('A paragraph\n==')).toBe('A paragraph');
    expect(prepare('- one\n- ')).toBe('- one');
    expect(prepare('1. one\n2.')).toBe('1. one');
    expect(prepare('Text\n\n##')).toBe('Text\n');
    expect(prepare('Text\n\n> ')).toBe('Text\n');
    expect(prepare('Done.\n')).toBe('Done.');
    expect(prepare('## Inst')).toBe('## Inst');
  });

  it('UIC-MARKDOWN-2.11 holds back a partial table row and a header without its divider', () => {
    const table = '| City | Days |\n|---|--:|\n| Lisbon | 3 |';
    expect(prepare(`${table}\n| Porto | 2`)).toBe(table);
    expect(prepare(`${table}\n`)).toBe(table);
    expect(prepare('Plan:\n\n| City | Days |\n|---|-')).toBe('Plan:\n');
    expect(prepare('Plan:\n\n| City | Days |\n')).toBe('Plan:\n');
    expect(prepare('| City')).toBe('');
  });

  it('UIC-MARKDOWN-2.11 closes the inline syntax of the last paragraph only', () => {
    expect(prepare('First **bold**.\n\nThen **more')).toBe('First **bold**.\n\nThen **more**');
    expect(prepare('- one **a\n- two *b')).toBe('- one **a\n- two *b*');
    expect(prepare('Some *text\n\n    indented *code')).toBe('Some *text\n\n    indented *code');
  });

  it('UIC-MARKDOWN-2.11 reads a long fence run before a line separator in linear time', () => {
    const line = `${'`'.repeat(50_000)}\u2028`;
    const started = performance.now();
    parseMarkdown(line);
    prepare(line);
    expect(performance.now() - started).toBeLessThan(500);
  });
});
