import { describe, expect, it } from 'vitest';
import { createJsonCompletion, describeJsonAt } from './json-complete.js';
import type { JsonSchema } from './json-schema.js';

const recipe: JsonSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'What the dish is called.' },
    servings: { type: 'integer' },
    course: { enum: ['starter', 'main'], description: 'When it is served.' },
    vegetarian: { type: 'boolean', default: true },
    oven: { const: 'fan' },
    tags: { type: 'array', items: { type: 'string', enum: ['warm', 'cold'] } },
    note: { type: ['null', 'string'] },
    steps: { type: 'object' },
  },
};

const complete = createJsonCompletion(recipe);

/** The source's answer for text with `|` at the caret. */
function answer(source: string, isExplicit = false) {
  const caret = source.indexOf('|');
  const value = source.replace('|', '');
  return complete({ value, caret, query: '', isExplicit });
}

function labels(source: string, isExplicit = false) {
  const result = answer(source, isExplicit);
  return 'options' in result ? result.options.map(({ label }) => label) : [];
}

describe('JSON completion from a schema', () => {
  it('UIC-CODE-EDITOR-13.2 completes the keys an object does not have yet, with a starting value', () => {
    expect(labels('{"name": "Soup", "|"}')).toEqual([
      '"servings"',
      '"course"',
      '"vegetarian"',
      '"oven"',
      '"tags"',
      '"note"',
      '"steps"',
    ]);
    const result = answer('{"na|"}');
    expect(result).toMatchObject({ from: 1, to: 5 });
    const options = 'options' in result ? result.options : [];
    expect(options[0]).toEqual({
      label: '"name"',
      kind: 'property',
      description: 'string',
      documentation: 'What the dish is called.',
      insertText: '"name": "${}"',
    });
    const inserts = Object.fromEntries(options.map(({ label, insertText }) => [label, insertText]));
    expect(inserts).toMatchObject({
      '"servings"': '"servings": ${0}',
      '"course"': '"course": ${"starter"}',
      '"vegetarian"': '"vegetarian": ${true}',
      '"tags"': '"tags": [${}]',
      '"note"': '"note": null',
      '"steps"': '"steps": {${}}',
      '"oven"': '"oven": ${"fan"}',
    });
    expect(answer('{"na|": 1}')).toMatchObject({
      options: expect.arrayContaining([expect.objectContaining({ insertText: '"name"' })]),
    });
  });

  it('UIC-CODE-EDITOR-13.3 completes the values a schema lists or allows', () => {
    expect(labels('{"course": |')).toEqual(['"starter"', '"main"']);
    expect(answer('{"course": |')).toMatchObject({
      options: expect.arrayContaining([
        expect.objectContaining({ kind: 'value', documentation: 'When it is served.' }),
      ]),
    });
    expect(labels('{"vegetarian": |')).toEqual(['true', 'false']);
    expect(labels('{"oven": "f|"}')).toEqual(['"fan"']);
    expect(labels('{"note": |')).toEqual(['null']);
    expect(labels('{"tags": ["|"]}')).toEqual(['"warm"', '"cold"']);
    expect(labels('{"name": |')).toEqual([]);
    expect(labels('{"unknown": |')).toEqual([]);
  });

  it('UIC-CODE-EDITOR-13.4 answers while typing, after a colon and on request only', () => {
    expect(labels('{|}')).toEqual([]);
    expect(labels('{|}', true)).toHaveLength(8);
    expect(labels('{"course":|')).toHaveLength(2);
    expect(labels('{"course": "main",|')).toEqual([]);
    expect(labels('[1]|', true)).toEqual([]);
  });

  it('UIC-CODE-EDITOR-13.5 describes the key or value under an offset from its schema', () => {
    const source = '{"name": "Soup", "course": "main", "servings": 2}';
    expect(describeJsonAt(recipe, source, source.indexOf('name'))).toBe('What the dish is called.');
    expect(describeJsonAt(recipe, source, source.indexOf('main'))).toBe('When it is served.');
    expect(describeJsonAt(recipe, source, source.indexOf('"course"'))).toBe('When it is served.');
    expect(describeJsonAt(recipe, source, source.indexOf('2'))).toBeNull();
    expect(describeJsonAt(recipe, source, 0)).toBeNull();
  });

  it('UIC-CODE-EDITOR-13.2 replaces only the typed key when its string is not closed yet', () => {
    expect(answer('{\n  "na|\n}')).toMatchObject({ from: 4, to: 7 });
    expect(answer('{\n  "na|\n  "servings": 1\n}')).toMatchObject({ from: 4, to: 7 });
    expect(answer('{"na|')).toMatchObject({ from: 1, to: 4 });
  });

  it('UIC-CODE-EDITOR-13.2 keeps null and constant starting values and escapes literal snippet syntax', () => {
    const source = createJsonCompletion({
      properties: {
        nullable: { enum: [null], default: 'other' },
        constant: { enum: ['other', 'fixed'], const: 'fixed' },
        '${key}': { default: '${value}\\}' },
      },
    });
    const result = source({ value: '{', caret: 1, query: '', isExplicit: true });
    expect(result).toMatchObject({
      options: [
        expect.objectContaining({ insertText: '"nullable": ${null}' }),
        expect.objectContaining({ insertText: '"constant": ${"fixed"}' }),
        expect.objectContaining({ insertText: '"\\${key\\}": ${"\\${value\\}\\\\\\\\\\}"}' }),
      ],
    });
  });

  it('UIC-CODE-EDITOR-13.2 UIC-CODE-EDITOR-13.5 resolves escaped property names as JSON strings', () => {
    const schema = { properties: { 'a"b': { description: 'Quoted key' } } };
    const source = String.raw`{"a\"b": 1}`;
    expect(describeJsonAt(schema, source, source.indexOf('a'))).toBe('Quoted key');
    const result = createJsonCompletion(schema)({
      value: source,
      caret: source.indexOf(':') - 1,
      query: '',
      isExplicit: true,
    });
    expect(result).toMatchObject({
      options: [expect.objectContaining({ label: String.raw`"a\"b"` })],
    });
  });
});
