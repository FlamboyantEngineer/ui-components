import { describe, expect, it } from 'vitest';
import { matchCompletions, scoreCompletion } from '../completion-list/completion-list.js';
import { findCompletionQuery, indentInsertion, parseSnippet } from './completion-match.js';

const labels = (query: string, names: string[]) =>
  matchCompletions(
    names.map((label) => ({ label })),
    query,
  ).map(({ label }) => label);

const query = (text: string) => findCompletionQuery(text, text.length);

describe('completion matching', () => {
  it('UIC-CODE-EDITOR-4.1 ranks prefixes first, then scattered matches from a word start', () => {
    expect(scoreCompletion('fruit.apple', 'FRU')).toBe(0);
    expect(scoreCompletion('fruit.apple', 'apple')).toBe(1);
    expect(scoreCompletion('fruitBasket', 'bas')).toBe(1);
    expect(scoreCompletion('fruit.apple', 'frap')).toBe(2);
    expect(scoreCompletion('fruit.apple', 'ruit')).toBeNull();
    expect(scoreCompletion('city', 'xyz')).toBeNull();
    expect(labels('ap', ['map.apply', 'apricot', 'grape', 'apple'])).toEqual([
      'apricot',
      'apple',
      'map.apply',
    ]);
    expect(labels('apple', ['apple', 'apples'])).toEqual(['apples']);
    expect(labels('', ['b', 'a'])).toEqual(['b', 'a']);
  });

  it('UIC-CODE-EDITOR-4.1 reads the whole word before the caret, in any alphabet', () => {
    expect(query('let 9fruit.app')).toBe('fruit.app');
    expect(query('1.5')).toBe('');
    for (const word of ['grö', 'größe', 'naïve', 'nai\u0308ve', 'имя', '𐐀𐐁1']) {
      expect(query(`(${word}`)).toBe(word);
    }
    expect(findCompletionQuery('größe', 3)).toBe('grö');
  });

  it('UIC-CODE-EDITOR-4.8 reads snippet fields and indents the lines after the first', () => {
    expect(parseSnippet('pick(${fruit}, ${})')).toEqual({
      text: 'pick(fruit, )',
      fields: [
        { start: 5, end: 10 },
        { start: 12, end: 12 },
      ],
    });
    expect(parseSnippet('plain')).toEqual({ text: 'plain', fields: [] });
    const block = parseSnippet('if (${test}) {\n  ${}\n}');
    expect(indentInsertion(block, '    ')).toEqual({
      text: 'if (test) {\n      \n    }',
      fields: [
        { start: 4, end: 8 },
        { start: 18, end: 18 },
      ],
    });
    expect(indentInsertion(block, '')).toBe(block);
  });

  it('UIC-CODE-EDITOR-4.8 quotes literal snippet syntax and braces within fields', () => {
    expect(parseSnippet('\\${literal} ${a\\}b\\\\c\\$d}')).toEqual({
      text: '${literal} a}b\\c$d',
      fields: [{ start: 11, end: 18 }],
    });
    expect(parseSnippet(String.raw`\path \q $ \} \\`)).toEqual({
      text: '\\path \\q $ } \\',
      fields: [],
    });
  });

  it('UIC-CODE-EDITOR-4.8 keeps an unfinished field literal, including its quoted closing brace', () => {
    for (const snippet of [
      '${a\\}',
      'before ${a\\} after',
      '${'.repeat(20_000),
      '${' + '\\'.repeat(100_000),
    ]) {
      expect(parseSnippet(snippet)).toEqual({ text: snippet, fields: [] });
    }
    expect(parseSnippet('${ok} ${a\\}')).toEqual({
      text: 'ok ${a\\}',
      fields: [{ start: 0, end: 2 }],
    });
  });
});

describe('Completions across accents', () => {
  it.each([
    ['José', 'jose', 0],
    ['Jose\u0301', 'josé', 0],
    ['Müller', 'muller', 0],
    ['Ångström', 'angstrom', 0],
    ['Έλλη', 'ελλ', 0],
    ['Łódź', 'lodz', 0],
    ['Jose', 'josé', 0],
    ['Ana Mu\u0308ller', 'mul', 1],
    ['Große Straße', 'str', 1],
  ])('UIC-COMPLETION-LIST-2.1 finds %s by %s', (label, query, score) => {
    expect(scoreCompletion(label, query)).toBe(score);
  });

  it('UIC-COMPLETION-LIST-2.1 leaves out only the label that equals the query', () => {
    const people = [{ label: 'José' }, { label: 'Jose' }, { label: 'Ana' }];
    expect(matchCompletions(people, 'jose').map(({ label }) => label)).toEqual(['José', 'Jose']);
    expect(matchCompletions(people, 'Jose').map(({ label }) => label)).toEqual(['José']);
  });
});
