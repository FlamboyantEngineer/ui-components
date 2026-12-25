import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import {
  formatCellText,
  formatEditorText,
  parseCellText,
  readCellText,
} from './table-cell-writes.js';
import type { TableColumn } from './table-rows.js';

interface Row {
  id: string;
  name: string;
  count: number | null;
  note: string;
}

const rows: Row[] = [
  { id: 'r1', name: 'Apple', count: 1, note: '<b>&' },
  { id: 'r2', name: 'Pear', count: 3, note: '' },
  { id: 'r3', name: 'Plum', count: 5, note: 'x' },
  { id: 'r4', name: 'Fig', count: null, note: 'y' },
];
const columns: TableColumn<Row>[] = [
  { id: 'name', header: 'Name', allowsEditing: true },
  {
    id: 'count',
    header: 'Count',
    allowsEditing: true,
    parseValue: (text) => (text === '' ? null : Number(text)),
    validateValue: (value) =>
      value === null || (typeof value === 'number' && value >= 0) ? null : 'Positive',
  },
  { id: 'note', header: 'Note' },
];
describe('table cell write helpers', () => {
  it('UIC-TABLE-11.2 UIC-TABLE-16.2 writes values as text and reads text as values', () => {
    expect(formatCellText(new Date('2026-10-02T00:00:00Z'))).toBe('2026-10-02T00:00:00.000Z');
    expect(formatCellText(null)).toBe('');
    expect(formatCellText(new Date(Number.NaN))).toBe('');
    expect(formatCellText(false)).toBe('false');
    expect(parseCellText('42', 7, 'en-US')).toBe(42);
    expect(parseCellText('42', 'seven', 'en-US')).toBe('42');
    expect(parseCellText(' ', 7, 'en-US')).toBe(' ');
  });

  it('UIC-TABLE-11.2 reads only plain decimal text of a safe size as a number', () => {
    expect(
      ['-1.5', '+3', '.5', '2.', ' 8 '].map((text) => parseCellText(text, 7, 'en-US')),
    ).toEqual([-1.5, 3, 0.5, 2, 8]);
    const unsafe = '9007199254740993';
    for (const text of ['0x10', '0b11', '0o7', '1e3', 'Infinity', unsafe]) {
      expect(parseCellText(text, 7, 'en-US')).toBe(text);
    }
    expect(parseCellText(String(Number.MAX_SAFE_INTEGER), 7, 'en-US')).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });

  it('UIC-TABLE-14.7 reads text through the column and reports its refusal', () => {
    const [name, count] = columns;
    if (!name || !count) throw new Error('columns');
    const row = requireDefined(rows[0]);
    expect(readCellText({ row, column: count, locale: 'en-US' }, '4')).toEqual({
      value: 4,
      error: null,
    });
    expect(readCellText({ row, column: count, locale: 'en-US' }, '-4')).toEqual({
      value: -4,
      error: 'Positive',
    });
    expect(readCellText({ row, column: name, locale: 'en-US' }, 'Kiwi')).toEqual({
      value: 'Kiwi',
      error: null,
    });
  });

  it.each([
    ['de-DE', '1,5', 1.5],
    ['de-DE', '1.234', 1234],
    ['de-DE', '1.234,5', 1234.5],
    ['de-DE', '1.5', 1.5],
    ['fr-FR', '-0,25', -0.25],
    ['sv-SE', '\u22123,5', -3.5],
    ['ar-EG', '١٢٫٥', 12.5],
    ['ar-EG', '12.5', 12.5],
    ['ja-JP', '１２．５', 12.5],
    ['en-US', '\u22123', -3],
    ['de-DE', '1,234.5', '1,234.5'],
    ['de-DE', '1e3', '1e3'],
    ['de-DE', '9007199254740993', '9007199254740993'],
    ['en-US', '1,5', '1,5'],
  ])('UIC-TABLE-11.2 reads a number typed in %s as %s', (locale, text, value) => {
    expect(parseCellText(text, 7, locale)).toBe(value);
  });

  it.each([
    ['de-DE', '-1234,5'],
    ['ar-EG', '-١٢٣٤٫٥'],
    ['en-US', '-1234.5'],
  ])('UIC-TABLE-11.2 starts a number in the text it reads back in %s', (locale, text) => {
    const row = { id: 'a', size: -1234.5 };
    const column = { id: 'size', header: 'Size' };
    expect(formatEditorText(row, column, locale)).toBe(text);
    expect(readCellText({ row, column, locale }, text).value).toBe(-1234.5);
    // A column that reads text itself gets the plain form.
    const parsed = { ...column, parseValue: (typed: string) => Number(typed) };
    expect(formatEditorText(row, parsed, locale)).toBe('-1234.5');
  });
});
