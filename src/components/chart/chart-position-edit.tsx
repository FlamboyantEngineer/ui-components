'use client';

import { useText } from '../../core/provider.js';
import { dashboardStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { InlineEdit } from '../inline-edit/inline-edit.js';
import { readLocaleSigns } from '../number-field/locale-signs.js';
import { parseLocaleNumber } from '../number-field/unit-number.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import { getReadingFormat } from './value-format.js';

interface PositionFormat {
  extent: ScaleInterval;
  formatX: (x: number) => string;
  units?: Readonly<Record<string, number>> | undefined;
}

interface PositionNotation extends Pick<PositionFormat, 'units'> {
  locale: string;
}

/** Where a number written with a power of ten ends its digits: `2.5E-7`, `2,5×10^−7`, `٢٫٥أس٧`. */
const exponentSign = /e|×|أس/i;

/** How many digits follow a number's decimal sign; a dot counts as one where it groups nothing. */
function countFraction(mantissa: string, locale: string): number {
  const { decimal, group, digits } = readLocaleSigns(locale);
  const sign = group === '.' || mantissa.includes(decimal) ? decimal : '.';
  const fraction = mantissa.split(sign)[1] ?? '';
  return Array.from(fraction).filter((c) => digits.includes(c) || /\p{Nd}/u.test(c)).length;
}

/** A number as the readings write one in the locale, small and large ones with a power of ten. */
function readNumber(text: string, locale: string): number {
  const plain = parseLocaleNumber(text, locale);
  return Number.isNaN(plain) ? parseLocaleNumber(text, locale, { notation: 'scientific' }) : plain;
}

/**
 * A position read from text in the locale's notation, and how far it may lie from the one the text
 * was written for: half its last digit. Bare numbers are in source units. An optional suffix must
 * match a host-supplied unit exactly; any other text is no position (`NaN`).
 */
function readPosition(text: string, { units, locale }: PositionNotation) {
  const typed = text.trim();
  const [unit = '', scale = 1] =
    Object.entries(units ?? {})
      .sort(([a], [b]) => b.length - a.length)
      .find(([name]) => name !== '' && typed.endsWith(name)) ?? [];
  const number = typed.slice(0, typed.length - unit.length);
  const [mantissa = ''] = number.split(exponentSign);
  const value = readNumber(number, locale);
  const magnitude = value / readNumber(mantissa, locale) || 1;
  return {
    value: value * scale,
    rounding: 0.5 * 10 ** -countFraction(mantissa, locale) * Math.abs(magnitude * scale),
  };
}

/**
 * The text the editor opens with: the shown one where it reads back as the position, so the reader
 * corrects what they see, else the source number as the readings write one. A format that writes other units without
 * naming them reads as a number too, but as another position; the ends of the capture tell it apart
 * where the position itself is zero.
 */
function toDraft(
  x: number,
  { extent, formatX }: PositionFormat,
  notation: PositionNotation,
): string {
  const shown = formatX(x);
  const readsBack = (position: number) => {
    const { value, rounding } = readPosition(formatX(position), notation);
    return Math.abs(value - position) <= rounding * (1 + 1e-9) + Math.abs(position) * 1e-9;
  };
  const isAmbiguous = extent.some(
    (end) => Number.isFinite(readPosition(formatX(end), notation).value) && !readsBack(end),
  );
  return readsBack(x) && !isAmbiguous ? shown : getReadingFormat(notation.locale)(x);
}

export function ChartPositionEdit({
  label,
  x,
  move,
  format,
}: {
  label: string;
  x: number;
  move: (x: number) => void;
  format: PositionFormat;
}) {
  const s = useText(dashboardStrings);
  const shown = format.formatX(x);
  const notation = { units: format.units, locale: useLocale().locale };
  const draft = toDraft(x, format, notation);
  const save = (text: string) => {
    const { value } = readPosition(text, notation);
    const [low, high] = format.extent;
    if (!Number.isFinite(value) || value < low || value > high)
      throw new Error(s.chartPositionError(format.formatX(low), format.formatX(high)));
    move(value);
  };
  return (
    <InlineEdit
      {...hooks.slot('position', { 'display-value': shown })}
      label={label}
      value={draft}
      renderValue={() => shown}
      onSave={save}
      showActions={false}
    />
  );
}
