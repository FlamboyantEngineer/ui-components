import { describe, expect, it } from 'vitest';
import { formatMessage, toSelectKey } from './message-format.js';

describe('formatMessage', () => {
  it('UIC-PROVIDER-3.4 picks plural branches by the locale rules, exact values first', () => {
    const message = '{count, plural, =0 {No files} one {# file} other {# files}}';
    expect([0, 1, 2, 1500].map((count) => formatMessage(message, { count }))).toEqual([
      'No files',
      '1 file',
      '2 files',
      '1,500 files',
    ]);
    const french = '{count, plural, one {# fichier} other {# fichiers}}';
    expect(formatMessage(french, { count: 1.5 }, 'fr-FR')).toBe('1,5 fichier');
    expect(formatMessage('{count, plural, other {# 件}}', { count: 3 }, 'ja-JP')).toBe('3 件');
  });

  it('UIC-PROVIDER-3.4 formats a number in a plain argument with the locale, as in a plural', () => {
    expect(formatMessage('{count} selected', { count: 12_345 }, 'de-DE')).toBe('12.345 selected');
    expect(
      formatMessage('{count} 件', { count: 12_345 }, { language: 'ja', locale: 'ja-JP' }),
    ).toBe('12,345 件');
    expect(
      formatMessage(
        '{count, plural, one {# card} other {# cards}}, limit {count}',
        { count: 12_345 },
        { language: 'en', locale: 'ar-EG' },
      ),
    ).toBe('١٢٬٣٤٥ cards, limit ١٢٬٣٤٥');
    // Identifiers arrive as text and stay as written.
    expect(formatMessage('Line {line}', { line: '12_345' }, 'de-DE')).toBe('Line 12_345');
  });

  it('UIC-PROVIDER-3.4 reads lists, booleans and missing values', () => {
    const items = ['Ana', 'Ben', 'Chloé'];
    expect(formatMessage('{names}', { names: items })).toBe('Ana, Ben, and Chloé');
    expect(formatMessage('{names}', { names: { items, type: 'or' } }, 'es-ES')).toBe(
      'Ana, Ben o Chloé',
    );
    expect(formatMessage('{names}', { names: { items, type: 'unit' } })).toBe('Ana, Ben, Chloé');
    expect(formatMessage('{names}', { names: items }, 'ja-JP')).toBe('Ana、Ben、Chloé');
    const muted = '{isMuted, select, true {muted} other {on}}';
    expect([true, false].map((isMuted) => formatMessage(muted, { isMuted }))).toEqual([
      'muted',
      'on',
    ]);
    expect(formatMessage('[{name}]', { name: undefined })).toBe('[]');
  });

  it('UIC-PROVIDER-3.1 keeps apostrophes and tags as text and throws on a malformed message', () => {
    expect(formatMessage("It's <b>{name}</b>", { name: 'done' })).toBe("It's <b>done</b>");
    expect(formatMessage("'{name}' is literal")).toBe('{name} is literal');
    expect(() => formatMessage('{count, plural, one {# file}')).toThrow('MISSING_OTHER_CLAUSE');
  });

  it('UIC-PROVIDER-3.6 reads undefined and null arguments as empty and throws on omitted ones', () => {
    const choice = '{state, select, done {Done} other {Open}}';
    const count = '{count, plural, one {# file} other {# files}}';
    for (const empty of [undefined, null]) {
      expect(formatMessage('Hello {name}', { name: empty })).toBe('Hello ');
      expect(formatMessage(choice, { state: empty })).toBe('Open');
      expect(formatMessage(count, { count: empty })).toBe('0 files');
      expect(formatMessage('{count, plural, =0 {None} other {# files}}', { count: empty })).toBe(
        'None',
      );
      expect(
        formatMessage(
          '{n, number} / {state, select, a {A} other {{total, plural, =0 {none} other {#}}}}',
          {
            n: empty,
            state: 'b',
            total: empty,
          },
        ),
      ).toBe('0 / none');
    }
    for (const message of ['Hello {name}', choice, count]) {
      expect(() => formatMessage(message, {})).toThrow(/was not provided/);
    }
    expect(() => formatMessage('Hello {name}', { nmae: 'Ana' })).toThrow(/"name"/);
  });

  it('UIC-PROVIDER-3.6 reads only the own entries of values, whatever their names', () => {
    for (const name of ['toString', 'constructor', '__proto__']) {
      expect(() => formatMessage(`{${name}}`)).toThrow(/was not provided/);
      expect(formatMessage(`{${name}}`, Object.fromEntries([[name, 'hello']]))).toBe('hello');
      expect(formatMessage(`<{${name}}>`, Object.fromEntries([[name, null]]))).toBe('<>');
    }
  });

  it('UIC-PROVIDER-3.6 treats each occurrence of an empty argument according to its format', () => {
    const message =
      '{view, select, detail {[{count}] {count, select, 0 {zero} other {other}} ' +
      '{count, plural, =0 {none [{count}]} other {# items}} {count, number} [{count}]} other {Summary}}';

    expect(formatMessage(message, { view: 'detail', count: null })).toBe('[] other none [] 0 []');
    expect(formatMessage(message, { view: 'detail', count: undefined })).toBe(
      '[] other none [] 0 []',
    );
    expect(formatMessage(message, { view: 'detail', count: 0 })).toBe('[0] zero none [0] 0 [0]');
    expect(formatMessage(message, { view: 'detail', count: 2 })).toBe('[2] other 2 items 2 [2]');
  });

  it('UIC-PROVIDER-3.6 identifies an omitted argument by its original name in a mixed format', () => {
    const message = '{count, plural, =0 {none} other {# items}} [{count}]';
    expect(() => formatMessage(message)).toThrow(/"count" was not provided/);
  });

  it('UIC-PROVIDER-3.1 turns kebab-case values into select branch names', () => {
    expect(toSelectKey('in-progress')).toBe('inProgress');
    expect(toSelectKey('done')).toBe('done');
  });
});
