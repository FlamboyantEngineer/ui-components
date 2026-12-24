import { describe, expect, it } from 'vitest';
import {
  deleteAcrossLiterals,
  dropsKeptCharacters,
  isMaskComplete,
  isNumericMask,
  maskPlaceholder,
  maskText,
  overfillsMask,
  parseTextMask,
  readMaskValue,
  unmaskText,
} from './text-mask.js';

const phone = parseTextMask('(999) 999-9999');
const reference = parseTextMask('AAA-9999');

describe('text masks', () => {
  it('UIC-MASKED-TEXT-FIELD-1.2 keeps accepted characters and writes literals before filled slots', () => {
    expect(unmaskText('(555) 123-4567', phone)).toBe('5551234567');
    expect(unmaskText('555.123.4567', phone)).toBe('5551234567');
    expect(unmaskText('5a5b5', phone)).toBe('555');
    expect(maskText('5', phone)).toBe('(5');
    expect(maskText('555', phone)).toBe('(555');
    expect(maskText('5551', phone)).toBe('(555) 1');
    expect(maskText('555123456789', phone)).toBe('(555) 123-4567');
    expect(maskText('', phone)).toBe('');
    expect(unmaskText(maskText('5551234', phone), phone)).toBe('5551234');
  });

  it('UIC-MASKED-TEXT-FIELD-1.1 reads tokens, escaped literals and upper-case letters', () => {
    expect(maskText('ab12', reference)).toBe('AB');
    expect(maskText('abc12', reference)).toBe('ABC-12');
    const escaped = parseTextMask(String.raw`\9-99`);
    expect(escaped.size).toBe(2);
    expect(maskText('12', escaped)).toBe('9-12');
    expect(maskPlaceholder(phone)).toBe('(___) ___-____');
    expect(isNumericMask(phone)).toBe(true);
    expect(isNumericMask(reference)).toBe(false);
  });

  it('UIC-MASKED-TEXT-FIELD-1.1 keeps a letter whose upper case is more than one letter', () => {
    const mask = parseTextMask('A-9');
    expect(maskText('ß1', mask)).toBe('ß-1');
    expect(unmaskText('ß-1', mask)).toBe('ß1');
    expect(maskText('ﬃ', mask)).toBe('ﬃ');
    expect(maskText('é1', mask)).toBe('É-1');
  });

  it.each([/^\d$/g, /^\d$/y])(
    'UIC-MASKED-TEXT-FIELD-1.1 checks each character independently with %s',
    (pattern) => {
      pattern.lastIndex = 1;
      const mask = parseTextMask('DD-DD', { D: { pattern } });
      expect(unmaskText('12-34', mask)).toBe('1234');
      expect(maskText('1234', mask)).toBe('12-34');
      expect(isNumericMask(mask)).toBe(true);
      expect(pattern.lastIndex).toBe(1);
    },
  );

  it('UIC-MASKED-TEXT-FIELD-2.2 deletes across separators with multi-unit characters', () => {
    const mask = parseTextMask('a🟢a');
    expect(deleteAcrossLiterals('𐐀🟢𐐁', 4, { direction: -1, mask })).toEqual({
      raw: '𐐁',
      caret: 0,
    });
    expect(deleteAcrossLiterals('𐐀🟢𐐁', 2, { direction: 1, mask })).toEqual({
      raw: '𐐀',
      caret: 2,
    });
  });

  it('UIC-MASKED-TEXT-FIELD-1.3 tells a complete value from a partial one', () => {
    expect(isMaskComplete('5551234567', phone)).toBe(true);
    expect(isMaskComplete('555123', phone)).toBe(false);
  });

  it('UIC-MASKED-TEXT-FIELD-2.2 deletes the nearest slot character past a literal', () => {
    expect(deleteAcrossLiterals('(555) 1234', 6, { direction: -1, mask: phone })).toEqual({
      raw: '551234',
      caret: 3,
    });
    expect(deleteAcrossLiterals('(555) 1234', 4, { direction: 1, mask: phone })).toEqual({
      raw: '555234',
      caret: 4,
    });
    expect(deleteAcrossLiterals('(555) 1234', 3, { direction: -1, mask: phone })).toBeNull();
    expect(deleteAcrossLiterals('(5', 1, { direction: -1, mask: phone })).toBeNull();
  });

  it('UIC-MASKED-TEXT-FIELD-1.2 reads a given value as raw when its slots accept it in order', () => {
    const code = parseTextMask('ID-AAA');
    expect(readMaskValue('ICE', code)).toBe('ICE');
    expect(readMaskValue('ice', code)).toBe('ICE');
    expect(readMaskValue('ID-ICE', code)).toBe('ICE');
    expect(readMaskValue('ID-I', code)).toBe('I');
    expect(maskText('ICE', code)).toBe('ID-ICE');
    const line = parseTextMask('1-999');
    expect(readMaskValue('123', line)).toBe('123');
    expect(readMaskValue('1-23', line)).toBe('23');
    expect(readMaskValue('(555', phone)).toBe('555');
    expect(readMaskValue('5551234567', phone)).toBe('5551234567');
  });
  it('UIC-MASKED-TEXT-FIELD-2.1 tells an insertion that brings more characters than the free slots', () => {
    const full = { before: '(55', after: '5) 123-4567' };
    expect(overfillsMask({ ...full, inserted: '9' }, phone)).toBe(true);
    expect(overfillsMask({ ...full, inserted: 'x' }, phone)).toBe(false);
    expect(overfillsMask({ before: '(5', inserted: '9', after: '5) 123-4567' }, phone)).toBe(false);
    expect(overfillsMask({ before: '', inserted: '+1 (555) 123-4567', after: '' }, phone)).toBe(
      true,
    );
    expect(overfillsMask({ before: '', inserted: '555.123.4567', after: '' }, phone)).toBe(false);
    expect(overfillsMask({ before: '(555) 1', inserted: '234', after: '' }, phone)).toBe(false);
    expect(overfillsMask({ before: '(555) 1', inserted: '2345678', after: '' }, phone)).toBe(true);
    const code = parseTextMask('ID-AAA');
    expect(overfillsMask({ before: '', inserted: 'x', after: 'ID-IC' }, code)).toBe(false);
    expect(overfillsMask({ before: '', inserted: 'x', after: 'ID-ICE' }, code)).toBe(true);
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 reads decimal digits of every script as ASCII digits', () => {
    expect(unmaskText('(٥٥٥) ١٢٣-٤٥٦٧', phone)).toBe('5551234567');
    expect(readMaskValue('５５５１２３４５６７', phone)).toBe('5551234567');
    expect(unmaskText('ab١', reference)).toBe('AB');
  });

  it('UIC-MASKED-TEXT-FIELD-1.2 keeps a decimal mask literal out of the raw value', () => {
    const mask = parseTextMask('٢-99');
    const formatted = maskText('47', mask);
    expect(formatted).toBe('٢-47');
    expect(unmaskText(formatted, mask)).toBe('47');
    expect(readMaskValue('٢-٤٧', mask)).toBe('47');
    expect(overfillsMask({ before: '', inserted: formatted, after: '' }, mask)).toBe(false);
    expect(unmaskText('١-٤٧', parseTextMask('1-99'))).toBe('47');
  });

  it('UIC-MASKED-TEXT-FIELD-2.2 deletes forward from a slot and keeps the caret', () => {
    expect(deleteAcrossLiterals('(555) 1234', 1, { direction: 1, mask: phone })).toEqual({
      raw: '551234',
      caret: 1,
    });
    expect(deleteAcrossLiterals('(555) 1', 6, { direction: 1, mask: phone })).toEqual({
      raw: '555',
      caret: 4,
    });
    expect(deleteAcrossLiterals('(555) 1', 7, { direction: 1, mask: phone })).toBeNull();
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 tells an edit that drops untouched characters in a mixed mask', () => {
    const postcode = parseTextMask('A9A 9A9');
    const edit = (before: string, removed: string, inserted: string, after: string) =>
      dropsKeptCharacters({ before, removed, inserted, after }, postcode);
    expect(edit('', 'K', '', '1A 0B1')).toBe(true);
    expect(edit('', '', 'M', 'K1A 0')).toBe(true);
    expect(edit('K1A 0B', '1', '', '')).toBe(false);
    expect(edit('K', '1', '2', 'A 0B1')).toBe(false);
    expect(edit('', '', '', '')).toBe(false);
    const digitsLetters = parseTextMask('9a9a');
    expect(
      dropsKeptCharacters({ before: '', removed: '1', inserted: '', after: 'b7' }, digitsLetters),
    ).toBe(true);
    expect(deleteAcrossLiterals('K1A 0B1', 0, { direction: 1, mask: postcode })).toEqual({
      raw: 'K1A0B1',
      caret: 0,
    });
    const phone = parseTextMask('(999) 999-9999');
    expect(
      dropsKeptCharacters(
        { before: '(5', removed: '5', inserted: '', after: '5) 123-4567' },
        phone,
      ),
    ).toBe(false);
  });
});
