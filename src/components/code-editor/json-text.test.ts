import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { resolveCodeTokenizer } from './code-languages.js';
import { canFormatJson, findJsonError, formatJson, locateJsonError } from './json-text.js';

const tokenizeJson = requireDefined(resolveCodeTokenizer({ language: 'json' }));

describe('JSON tokens', () => {
  it('UIC-CODE-EDITOR-8.2 types keys, strings, numbers, literals, punctuation and invalid characters', () => {
    const source = '{"name": "Fig", "ripe": true, "weight": -1.5e2, "tags": [null], x}';
    const tokens = tokenizeJson(source);
    expect(tokens.map(({ text }) => text).join('')).toBe(source);
    const typed = tokens.filter(({ type }) => type).map(({ text, type }) => [text, type]);
    expect(typed).toEqual([
      ['{', 'punctuation'],
      ['"name"', 'key'],
      [':', 'punctuation'],
      ['"Fig"', 'string'],
      [',', 'punctuation'],
      ['"ripe"', 'key'],
      [':', 'punctuation'],
      ['true', 'literal'],
      [',', 'punctuation'],
      ['"weight"', 'key'],
      [':', 'punctuation'],
      ['-1.5e2', 'number'],
      [',', 'punctuation'],
      ['"tags"', 'key'],
      [':', 'punctuation'],
      ['[', 'punctuation'],
      ['null', 'literal'],
      [']', 'punctuation'],
      [',', 'punctuation'],
      ['x', 'invalid'],
      ['}', 'punctuation'],
    ]);
  });

  it('UIC-CODE-EDITOR-8.2 keeps escaped quotes inside strings and ends an unterminated string with its line', () => {
    const escaped = String.raw`"say \"hi\"" :`;
    expect(tokenizeJson(escaped)[0]).toEqual({ text: String.raw`"say \"hi\""`, type: 'key' });
    const open = '["unterminated';
    expect(tokenizeJson(open).map(({ text }) => text)).toEqual(['[', '"unterminated']);
    // A JSON string holds no raw line break, so an open one ends with its line.
    expect(tokenizeJson('{"na\n"b": 1}').map(({ text }) => text)).toEqual([
      '{',
      '"na',
      '\n',
      '"b"',
      ':',
      ' ',
      '1',
      '}',
    ]);
    expect(tokenizeJson('"a\\\r\nb"')[0]).toEqual({ text: '"a\\', type: 'string' });
    expect(tokenizeJson('')).toEqual([]);
  });
});

describe('JSON parse checks', () => {
  it('UIC-CODE-EDITOR-9.1 finds text that does not parse and accepts blank text', () => {
    expect(findJsonError('{"a": 1}')).toBeNull();
    expect(findJsonError('   ')).toBeNull();
    expect(findJsonError('{"a": 1,}')).not.toBeNull();
    expect(findJsonError('{"a":\n  1\n  "b": 2}')?.location).toEqual({ line: 3, column: 3 });
  });

  it('UIC-CODE-EDITOR-9.2 places the error at the first token that breaks the grammar', () => {
    const cases: Array<[string, { line: number; column: number }]> = [
      ['[1,]', { line: 1, column: 4 }],
      ['{\n  "fruit": \n}', { line: 3, column: 1 }],
      ['{"a" 1}', { line: 1, column: 6 }],
      ['{"a": 1', { line: 1, column: 8 }],
      ['[1] [2]', { line: 1, column: 5 }],
      ['{1: 2}', { line: 1, column: 2 }],
      ['[01]', { line: 1, column: 3 }],
      ['nul', { line: 1, column: 1 }],
    ];
    for (const [source, location] of cases)
      expect(findJsonError(source)?.location).toEqual(location);
  });

  it("UIC-CODE-EDITOR-9.2 falls back to the parser's place when the grammar holds", () => {
    const error = findJsonError(String.raw`["a\q"]`);
    expect(error).not.toBeNull();
    expect(error?.location === null || error?.location?.line === 1).toBe(true);
  });

  it('UIC-CODE-EDITOR-9.2 reads the line and column from either form of parser message', () => {
    const source = '{\n  "a" 1\n}';
    expect(locateJsonError(source, 'Unexpected token at line 2 column 7 of the data')).toEqual({
      line: 2,
      column: 7,
    });
    expect(locateJsonError(source, "Expected ':' in JSON at position 8")).toEqual({
      line: 2,
      column: 7,
    });
    expect(locateJsonError(source, 'JSON Parse error: Unexpected identifier')).toBeNull();
  });

  it('UIC-CODE-EDITOR-9.2 locates a deep unfinished container without a call-stack limit', () => {
    const source = '{"a":['.repeat(20_000) + '1';
    expect(findJsonError(source)?.location).toEqual({ line: 1, column: source.length + 1 });
  });
});

describe('formatJson', () => {
  it('UIC-CODE-EDITOR-10.1 offers formatting exactly where token spacing would change', () => {
    const samples = ['', ' ', ' 1', '1 ', '1', '[ ]', '[1,]', '[1,2]', '{"a":[],"a": [{},1e400]}'];
    for (const source of samples) {
      for (const indent of [0, 2, 4, 11]) {
        const formatted = formatJson(source, indent);
        expect(canFormatJson(source, indent)).toBe(formatted !== null && formatted !== source);
        if (formatted !== null) expect(canFormatJson(formatted, indent)).toBe(false);
      }
    }
  });

  it('UIC-CODE-EDITOR-10.1 checks a deep value without building its indented result', () => {
    const source = '['.repeat(20_000) + '1' + ']'.repeat(20_000);
    expect(canFormatJson(source, 2)).toBe(true);
    expect(canFormatJson(source, 0)).toBe(false);
  });

  it('UIC-CODE-EDITOR-10.1 rewrites valid text with the indentation asked for', () => {
    expect(formatJson('{"a":[1,2]}', 2)).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(formatJson('{"a":1}', 4)).toBe('{\n    "a": 1\n}');
    expect(formatJson('{"a":', 2)).toBeNull();
    expect(formatJson(' ', 2)).toBeNull();
  });

  it('UIC-CODE-EDITOR-10.1 formats deep values and keeps every literal as written', () => {
    const source = '['.repeat(20_000) + '1' + ']'.repeat(20_000);
    expect(formatJson(source, 0)).toBe(source);
    expect(formatJson('{ "id" : 9007199254740993 }', 2)).toBe('{\n  "id": 9007199254740993\n}');
    const sample = String.raw`{"20":-0,"2":1e400,"r":1.0000000000000001,"a":1,"a":2,"__proto__":{"x":"\u00e9\\"},"empty":[],"o":{}}`;
    const layout = '{"20":0,"2":1,"r":1,"a":1,"b":2,"c":{"x":"y"},"empty":[],"o":{}}';
    for (const indent of [0, 2, 4, 20, -1, 1.5]) {
      const formatted = formatJson(sample, indent);
      expect(formatted?.replaceAll(/\s+/g, '')).toBe(sample);
      const shape = JSON.stringify(JSON.parse(layout), null, indent);
      expect(formatted?.split('\n').map((line) => line.length - line.trimStart().length)).toEqual(
        shape.split('\n').map((line) => line.length - line.trimStart().length),
      );
    }
  });
});
