import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { CodeEditor, type CodeLanguage } from './code-editor.js';
import { createCodeTokenizer, resolveCodeTokenizer } from './code-languages.js';

const kinds = (language: CodeLanguage, source: string) =>
  requireDefined(resolveCodeTokenizer({ language }))(source)
    .filter((token) => token.type)
    .map((token) => `${token.type}:${token.text}`);

const tokenize = (language: CodeLanguage, source: string) => {
  const tokens = requireDefined(resolveCodeTokenizer({ language }))(source);
  expect(tokens.map((token) => token.text).join('')).toBe(source);
  return tokens.filter((token) => token.type).map((token) => `${token.type}:${token.text}`);
};

describe('CodeEditor languages', () => {
  it('UIC-CODE-EDITOR-12.1 highlights every preset without losing any source text', () => {
    const samples = {
      json: '{"name":true}',
      javascript: 'const name = "Pear"; // fruit',
      typescript: 'interface Fruit { count: number }',
      html: '<p>Pear</p>',
      css: '.fruit { color: #123abc; }',
      sql: 'SELECT name FROM fruit;',
      python: 'def name():\n  return "Pear" # fruit',
      java: 'public class Pear { int count = 12; }',
      markdown: '# Fruit\n**Pear** and `plum`',
      c: '#include <stdio.h>\nint count = 12; /* pears */',
      cpp: 'namespace fruit { class Pear {}; }',
      yaml: 'fruit: Pear # ripe\ncount: 12',
      xml: '<?xml version="1.0"?>\n<fruit name="Pear"><!-- ripe --></fruit>',
      shell: 'export FRUIT="Pear" && echo $FRUIT # ripe',
    } as const;
    for (const [language, source] of Object.entries(samples)) {
      const tokenize = requireDefined(
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the sample keys are the code language names the samples cover
        resolveCodeTokenizer({ language: language as keyof typeof samples }),
      );
      const tokens = tokenize(source);
      expect(tokens.map((token) => token.text).join('')).toBe(source);
      expect(tokens.some((token) => token.type)).toBe(true);
    }
    expect(resolveCodeTokenizer({ language: 'text' })).toBeUndefined();
  });
  it('UIC-CODE-EDITOR-12.1 marks the kinds of the Java preset', () => {
    const tokens = requireDefined(resolveCodeTokenizer({ language: 'java' }))(
      '@Override\npublic String name() { return "Pear"; } // fruit\nlong count = 0x1F_2AL;\nString text = """\n  ripe\n  """;',
    );
    expect(
      tokens.filter((token) => token.type).map((token) => `${token.type}:${token.text}`),
    ).toEqual([
      'keyword:@Override',
      'keyword:public',
      'keyword:return',
      'string:"Pear"',
      'comment:// fruit',
      'keyword:long',
      'number:0x1F_2AL',
      'string:"""\n  ripe\n  """',
    ]);
  });
  it('UIC-CODE-EDITOR-12.1 marks the kinds of the C, C++, YAML, XML and shell presets', () => {
    expect(kinds('c', '#include <stdio.h>\nreturn 0; // done')).toEqual([
      'keyword:#include',
      'keyword:return',
      'number:0',
      'comment:// done',
    ]);
    expect(kinds('cpp', 'template <typename T> int pick();')).toEqual([
      'keyword:template',
      'keyword:typename',
      'keyword:int',
    ]);
    expect(kinds('yaml', 'fruit: Pear # ripe\nfresh: true')).toEqual([
      'key:fruit',
      'comment:# ripe',
      'key:fresh',
      'keyword:true',
    ]);
    expect(kinds('xml', '<fruit name="Pear"/>')).toEqual([
      'keyword:<fruit',
      'key:name',
      'string:"Pear"',
      'keyword:/>',
    ]);
    expect(kinds('shell', 'echo "$FRUIT" | wc -l # count')).toEqual([
      'keyword:echo',
      'string:"$FRUIT"',
      'punctuation:|',
      'comment:# count',
    ]);
  });
  it('UIC-CODE-EDITOR-12.1 ends a quoted string at its line end when it is not closed', () => {
    expect(kinds('yaml', "title: it's fine\nname: x\nnote: don't")).toEqual([
      'key:title',
      'key:name',
      'key:note',
    ]);
    expect(kinds('javascript', "const a = 'x\nconst b = 1;")).toEqual([
      'keyword:const',
      "string:'x",
      'keyword:const',
      'number:1',
    ]);
    expect(kinds('html', `<a href="x">it's</a> <b>don't</b>`)).toEqual([
      'keyword:<a href="x">',
      'keyword:</a>',
      'keyword:<b>',
      'keyword:</b>',
    ]);
    expect(kinds('java', 'String s = "open\nint n = 2;')).toEqual([
      'string:"open',
      'keyword:int',
      'number:2',
    ]);
    // Forms that do span lines still do, and run to the end when they are not closed.
    expect(kinds('javascript', 'let t = `a\nb`; let u = `c\nd')).toEqual([
      'keyword:let',
      'string:`a\nb`',
      'keyword:let',
      'string:`c\nd',
    ]);
    expect(kinds('shell', "echo 'a\nb' x")).toEqual(['keyword:echo', "string:'a\nb'"]);
  });

  it('UIC-CODE-EDITOR-12.1 highlights hostile lines in linear time, keeping every character', () => {
    // Each of these took seconds when every rule rescanned the rest of the line at every offset.
    // A tag not closed yet runs to the end, so it is one token, found once.
    expect(tokenize('html', `<a${' '.repeat(4000)}`)).toEqual([`keyword:<a${' '.repeat(4000)}`]);
    expect(tokenize('html', '<a href="x">Pear</a><br/><br />')).toEqual([
      'keyword:<a href="x">',
      'keyword:</a>',
      'keyword:<br/>',
      'keyword:<br />',
    ]);
    const word = 'a'.repeat(2400);
    expect(tokenize('xml', `<fruit ${word}="1"/> ${word}`)).toEqual([
      'keyword:<fruit',
      `key:${word}`,
      'string:"1"',
      'keyword:/>',
    ]);
    expect(tokenize('css', `${word}: red; ${word}`)).toEqual([`keyword:${word}`]);
    expect(tokenize('yaml', `${word} ${word}`)).toEqual([]);
    expect(tokenize('markdown', `${'['.repeat(4000)}[Pear](https://example.com)`)).toEqual([
      'link:[Pear](https://example.com)',
    ]);
    // A line past five thousand characters stays plain; the next line is highlighted again.
    const long = `const ${'x'.repeat(5000)}`;
    expect(tokenize('javascript', `${long}\nconst pear = 1;`)).toEqual([
      'keyword:const',
      'number:1',
    ]);
  });
  it('UIC-CODE-EDITOR-12.1 keeps a long line of JSON plain, wherever it stands, and still checks and formats it', async () => {
    const row = JSON.stringify(Array.from({ length: 1000 }, (_, id) => ({ id })));
    expect(tokenize('json', row)).toEqual([]);
    expect(tokenize('json', `{\n\n  "rows":\n${row}\n  , "count": 2\n}`)).toEqual([
      'punctuation:{',
      'key:"rows"',
      'punctuation::',
      'punctuation:,',
      'key:"count"',
      'punctuation::',
      'number:2',
      'punctuation:}',
    ]);
    const user = userEvent.setup();
    const { container } = render(
      <CodeEditor label="Rows" language="json" defaultValue={row} validationMode="change" />,
    );
    expect(container.querySelectorAll('.ui-code-editor__token')).toHaveLength(0);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Rows' });
    expect(input).not.toBeInvalid();
    await user.click(screen.getByRole('button', { name: 'Format' }));
    expect(input.value.split('\n').length).toBeGreaterThan(1000);
  });
  it('UIC-CODE-EDITOR-12.1 leaves a keyword or digit inside a name with other letters plain', () => {
    expect(tokenize('javascript', 'const déclassé = é1 + ifé + 𝑥2 + $if + 3;')).toEqual([
      'keyword:const',
      'number:3',
    ]);
    expect(tokenize('typescript', 'type naïvetype = anyé')).toEqual(['keyword:type']);
    expect(tokenize('python', 'def été_is(año1): return Año')).toEqual([
      'keyword:def',
      'keyword:return',
    ]);
    expect(tokenize('java', 'int à1 = 10_000L;')).toEqual(['keyword:int', 'number:10_000L']);
    expect(tokenize('css', '.é1 { width: 12px }')).toEqual(['keyword:width', 'number:12px']);
    expect(tokenize('yaml', 'fruit: noé\nripe: no\nempty: ~')).toEqual([
      'key:fruit',
      'key:ripe',
      'keyword:no',
      'key:empty',
      'keyword:~',
    ]);
  });
  it('UIC-CODE-EDITOR-12.1 reads quotes, keys and accents typed as combining marks by whole words', () => {
    expect(tokenize('yaml', "note: été'x\nnext: ré'y'")).toEqual(['key:note', 'key:next']);
    expect(tokenize('xml', `<b né1="x">café's "ripe"</b>`)).toEqual([
      'keyword:<b',
      'key:né1',
      'string:"x"',
      'keyword:>',
      'string:"ripe"',
      'keyword:</b',
      'keyword:>',
    ]);
    expect(tokenize('xml', '<été/>')).toEqual(['keyword:<été', 'keyword:/>']);
    expect(tokenize('css', '--né1: 2px')).toEqual(['keyword:--né1', 'number:2px']);
    expect(tokenize('java', '@Été class A')).toEqual(['keyword:@Été', 'keyword:class']);
    expect(tokenize('javascript', 'e\u0301if + de\u0301class + if\u0301')).toEqual([]);
  });
  it('UIC-CODE-EDITOR-12.1 accepts custom syntax rules, preserves flags and ignores empty matches', () => {
    const tokenize = createCodeTokenizer([
      { type: 'empty', pattern: /(?:)/g },
      { type: 'keyword', pattern: /^todo\b/im },
      { type: 'number', pattern: /\d+/g },
    ]);
    expect(tokenize('TODO 12\nnote\ntodo')).toEqual([
      { type: 'keyword', text: 'TODO' },
      { text: ' ' },
      { type: 'number', text: '12' },
      { text: '\nnote\n' },
      { type: 'keyword', text: 'todo' },
    ]);
    const { container } = render(
      <CodeEditor
        label="Notes"
        defaultValue="TODO slice pears"
        syntax={[{ type: 'keyword', pattern: /TODO/ }]}
      />,
    );
    expect(container.querySelector('[data-token=keyword]')).toHaveTextContent('TODO');
    expect(container.querySelector('.ui-code-editor')).toHaveAttribute('data-variant', 'field');
    expect(screen.queryByRole('button', { name: 'Format' })).not.toBeInTheDocument();
  });
  it('UIC-CODE-EDITOR-12.2 accepts non-JSON text as a field and commits it while reporting supplied errors', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { rerender } = render(
      <CodeEditor label="Source" language="python" defaultValue="pass" onCommit={onCommit} />,
    );
    const input = screen.getByRole('textbox', { name: 'Source' });
    await user.type(input, ' # note');
    await user.tab();
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith('pass # note');
    rerender(
      <CodeEditor
        label="Source"
        language="python"
        value="bad()"
        diagnostics={[{ line: 1, message: 'Unknown function.' }]}
      />,
    );
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Unknown function.', { selector: '.ui-field__message' })).toBeVisible();
  });
});

it('UIC-CODE-EDITOR-12.2 composes a caller toolbar with JSON formatting tools', () => {
  render(
    <CodeEditor
      label="Settings"
      language="json"
      defaultValue='{"fruit":"Pear"}'
      toolbar={<span>JSON settings</span>}
    />,
  );
  expect(screen.getByText('JSON settings')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Format' })).toBeEnabled();
});
