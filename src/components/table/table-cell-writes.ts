import { isDate } from '../../utils/is-date.js';
import { readLocaleSigns, toAsciiMinus, toAsciiNumberText } from '../number-field/locale-signs.js';
import { parseLocaleNumber } from '../number-field/unit-number.js';
import {
  getCellValue,
  type TableCellValue,
  type TableColumn,
  type TableRow,
} from './table-rows.js';

/** A text read as a cell's value, and the column's message when it refuses the value. */
interface CellReading {
  value: TableCellValue;
  error: string | null;
}

/** Plain decimal text: a sign, digits and a fraction, with no hex, binary, octal or exponent form. */
const decimalText = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*$/;

/** The letters and the caret of an exponent, a prefix or a word: no part of a plain number. */
const wordText = /[\p{L}^]/u;

/**
 * A value as text for CSV or the initial editor value: dates in ISO 8601,
 * nothing and an invalid date as empty text.
 */
export function formatCellText(value: TableCellValue): string {
  if (isDate(value)) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  return value === null || value === undefined ? '' : String(value);
}

/**
 * The text an editor starts with: as `formatCellText`, with a number in the decimal sign and digits
 * of the reader's locale, ungrouped, so it reads back as itself. A column that parses text itself
 * keeps the plain form.
 */
export function formatEditorText<T extends TableRow>(
  row: T,
  column: TableColumn<T>,
  locale: string,
): string {
  const value = getCellValue(row, column);
  const text = formatCellText(value);
  if (typeof value !== 'number' || column.parseValue || !decimalText.test(text)) return text;
  const { decimal, digits } = readLocaleSigns(locale);
  return Array.from(text, (character) =>
    character === '.' ? decimal : (digits[Number.parseInt(character, 10)] ?? character),
  ).join('');
}

/**
 * A number typed as the locale writes it (`1.234,5` in German) or, where that is no number, as plain
 * decimal text, in the digits of any script and with any minus sign; `NaN` for other text.
 */
function readDecimal(text: string, locale: string): number {
  const signs = readLocaleSigns(locale);
  const plain = toAsciiMinus(toAsciiNumberText(text, signs));
  if (signs.decimal !== '.' && !wordText.test(plain)) {
    const number = parseLocaleNumber(text, locale);
    if (!Number.isNaN(number)) return number;
  }
  return decimalText.test(plain) ? Number(plain) : Number.NaN;
}

/**
 * Typed text as a cell value: a number when the cell held a number and the text is a decimal number
 * in the reader's locale whose size a number holds exactly; any other text stays text.
 */
export function parseCellText(
  text: string,
  previous: TableCellValue,
  locale: string,
): TableCellValue {
  if (typeof previous !== 'number') return text;
  const number = readDecimal(text, locale);
  return Math.abs(number) <= Number.MAX_SAFE_INTEGER ? number : text;
}

/** A text read as a cell's value by the column's `parseValue`, checked by its `validateValue`. */
export function readCellText<T extends TableRow>(
  { row, column, locale }: { row: T; column: TableColumn<T>; locale: string },
  text: string,
): CellReading {
  const value = column.parseValue
    ? column.parseValue(text, row)
    : parseCellText(text, getCellValue(row, column), locale);
  return { value, error: column.validateValue?.(value, row) ?? null };
}
