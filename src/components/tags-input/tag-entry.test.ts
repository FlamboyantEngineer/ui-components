import { describe, expect, it, vi } from 'vitest';
import { getDefaultText } from '../../core/strings.js';

const defaultStrings = getDefaultText(commonStrings, contentStrings, fieldStrings);
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import {
  checkGivenTags,
  checkTag,
  hasTagDelimiter,
  replaceTag,
  resolveTagEntry,
  splitTagText,
  type TagRules,
} from './tag-entry.js';

const rules: TagRules = {
  delimiters: [','],
  maxValues: undefined,
  allowsDuplicates: false,
  collator: null,
  validateTag: undefined,
  strings: defaultStrings,
};

describe('tag entry', () => {
  it('UIC-TAGS-INPUT-3.3 finds the first repeat under the collator with one read per tag', () => {
    const count = 5000;
    let reads = 0;
    const value = new Proxy(
      [...Array.from({ length: count }, (_, index) => `Tag ${index}`), 'tag 42', 'TAG 7'],
      {
        get(target, key, receiver) {
          if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
          // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
          return Reflect.get(target, key, receiver) as unknown;
        },
      },
    );
    const collator = new Intl.Collator('en', { sensitivity: 'base' });
    expect(checkGivenTags(value, { ...rules, collator })?.message).toBe(
      '“tag 42” is already added.',
    );
    expect(reads).toBe(count + 2);
  });

  it('UIC-TAGS-INPUT-2.1 tests for delimiters the same way on every call', () => {
    for (let call = 0; call < 3; call++) {
      expect(hasTagDelimiter('a;b', [';'])).toBe(true);
      expect(hasTagDelimiter('ab', [';'])).toBe(false);
    }
  });

  it('UIC-TAGS-INPUT-3.3 checks a large given list with one read per tag', () => {
    const count = 5000;
    let reads = 0;
    const value = new Proxy(
      [...Array.from({ length: count }, (_, index) => `Tag ${index}`), 'Tag 42'],
      {
        get(target, key, receiver) {
          if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
          // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
          return Reflect.get(target, key, receiver) as unknown;
        },
      },
    );
    expect(checkGivenTags(value, rules)?.message).toBe('“Tag 42” is already added.');
    expect(reads).toBe(count + 1);
    reads = 0;
    expect(checkGivenTags(value, { ...rules, allowsDuplicates: true })).toBeNull();
    expect(reads).toBe(0);
  });

  it.each([false, true])(
    'UIC-TAGS-INPUT-2.2 UIC-TAGS-INPUT-3.3 reads existing tags once at most for a large paste when duplicates are %s',
    (allowsDuplicates) => {
      const count = 5000;
      let reads = 0;
      const value = new Proxy(
        Array.from({ length: count }, (_, index) => `Held ${index}`),
        {
          get(target, key, receiver) {
            if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
            // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
            return Reflect.get(target, key, receiver) as unknown;
          },
        },
      );
      const validateTag = vi.fn(() => null);
      const entered = Array.from({ length: count }, (_, index) => `New ${index}`);
      const result = resolveTagEntry(entered.join(','), {
        keepLast: false,
        value,
        rules: { ...rules, allowsDuplicates, validateTag },
      });
      expect(result).toEqual({ added: entered, inputValue: '', rejected: null });
      expect(reads).toBe(allowsDuplicates ? 0 : count);
      expect(validateTag).toHaveBeenCalledTimes(count);
    },
  );

  it('UIC-TAGS-INPUT-3.1 UIC-TAGS-INPUT-3.4 checks accepted tags once and preserves refusal order', () => {
    const validateTag = vi.fn((tag: string) => (tag === 'No' ? 'Refused.' : null));
    const result = resolveTagEntry('Old,New,New,No,Last,Extra,Tail', {
      keepLast: true,
      value: ['Old'],
      rules: { ...rules, maxValues: 3, validateTag },
    });
    expect(result).toEqual({
      added: ['New', 'Last'],
      inputValue: 'Old,New,No,Extra,Tail',
      rejected: 'Old',
    });
    expect(validateTag.mock.calls.map(([tag]) => tag)).toEqual(['New', 'No', 'Last']);
  });

  it('UIC-TAGS-INPUT-2.1 UIC-TAGS-INPUT-2.2 splits at delimiters and line breaks', () => {
    expect(splitTagText('Fig, Kiwi;Lime\r\nMango\nPlum', [',', ';'])).toEqual([
      'Fig',
      ' Kiwi',
      'Lime',
      'Mango',
      'Plum',
    ]);
    expect(splitTagText('a.b|c', ['.', '|'])).toEqual(['a', 'b', 'c']);
    expect(hasTagDelimiter('Fig', [','])).toBe(false);
    expect(hasTagDelimiter('Fig,', [','])).toBe(true);
    expect(hasTagDelimiter('Fig\nKiwi', [])).toBe(true);
    expect(hasTagDelimiter('Fig,Kiwi', ['', ';'])).toBe(false);
  });

  it('UIC-TAGS-INPUT-2.1 trims tags, skips empty ones and keeps the text still being typed', () => {
    expect(resolveTagEntry(' Fig ,, Kiwi', { keepLast: false, value: [], rules })).toEqual({
      added: ['Fig', 'Kiwi'],
      inputValue: '',
      rejected: null,
    });
    expect(resolveTagEntry('Fig, Ki', { keepLast: true, value: [], rules })).toEqual({
      added: ['Fig'],
      inputValue: ' Ki',
      rejected: null,
    });
  });

  it('UIC-TAGS-INPUT-3.1 keeps refused tags in the input, ahead of the text being typed', () => {
    expect(
      resolveTagEntry('Apple,Fig,Pear,Ki', { keepLast: true, value: ['Apple', 'Pear'], rules }),
    ).toEqual({ added: ['Fig'], inputValue: 'Apple,Pear,Ki', rejected: 'Apple' });
    expect(
      resolveTagEntry('Fig Fig', {
        keepLast: false,
        value: [],
        rules: { ...rules, delimiters: [] },
      }),
    ).toEqual({ added: ['Fig Fig'], inputValue: '', rejected: null });
    expect(
      resolveTagEntry('Fig\nFig', {
        keepLast: false,
        value: [],
        rules: { ...rules, delimiters: [] },
      }),
    ).toEqual({ added: ['Fig'], inputValue: 'Fig', rejected: 'Fig' });
  });

  it('UIC-TAGS-INPUT-3.2 refuses tags past the maximum, counting the tags of the same entry', () => {
    const capped = { ...rules, maxValues: 3 };
    expect(checkTag('Fig', ['Apple', 'Pear', 'Plum'], capped)).toEqual({
      severity: 'error',
      message: 'Add up to 3 values.',
      validity: 'rangeOverflow',
    });
    expect(checkTag('Fig', ['Apple'], { ...rules, maxValues: 1 })?.message).toBe(
      'Add up to 1 value.',
    );
    expect(
      resolveTagEntry('Fig,Kiwi,Lime', { keepLast: false, value: ['Apple'], rules: capped }),
    ).toEqual({
      added: ['Fig', 'Kiwi'],
      inputValue: 'Lime',
      rejected: 'Lime',
    });
  });

  it('UIC-TAGS-INPUT-3.3 refuses duplicates unless they are allowed', () => {
    expect(checkTag('Apple', ['Apple'], rules)).toEqual({
      severity: 'error',
      message: '“Apple” is already added.',
      validity: 'customError',
    });
    expect(checkTag('apple', ['Apple'], rules)).toBeNull();
    expect(checkTag('Apple', ['Apple'], { ...rules, allowsDuplicates: true })).toBeNull();
    expect(resolveTagEntry('Fig,Fig', { keepLast: false, value: [], rules })).toEqual({
      added: ['Fig'],
      inputValue: 'Fig',
      rejected: 'Fig',
    });
  });

  it('UIC-TAGS-INPUT-3.4 refuses a tag with the message the caller returns', () => {
    const checked = {
      ...rules,
      validateTag: (tag: string) => (tag.includes('@') ? null : 'Enter an address.'),
    };
    expect(checkTag('ada', [], checked)).toEqual({
      severity: 'error',
      message: 'Enter an address.',
      validity: 'customError',
    });
    expect(checkTag('ada@example.com', [], checked)).toBeNull();
    expect(checkTag('ada', [], { ...rules, validateTag: () => '' })).toBeNull();
  });

  it('UIC-TAGS-INPUT-4.5 replaces a tag checked against the other tags only', () => {
    const value = ['Apple', 'Fig'];
    expect(replaceTag({ value, index: 1, text: ' Fig ', rules })).toEqual({ ok: true, value });
    expect(replaceTag({ value, index: 1, text: 'Pear', rules })).toEqual({
      ok: true,
      value: ['Apple', 'Pear'],
    });
    expect(replaceTag({ value, index: 0, text: '  ', rules })).toEqual({
      ok: true,
      value: ['Fig'],
    });
    expect(replaceTag({ value, index: 0, text: 'Fig', rules })).toMatchObject({
      ok: false,
      issue: { message: '“Fig” is already added.' },
    });
    const capped = { ...rules, maxValues: 2 };
    expect(replaceTag({ value, index: 0, text: 'Kiwi', rules: capped })).toMatchObject({
      ok: true,
    });
    expect(value).toEqual(['Apple', 'Fig']);
  });
});
