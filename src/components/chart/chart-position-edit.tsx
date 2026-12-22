'use client';

import { useText } from '../../core/provider.js';
import { dashboardStrings } from '../../core/strings/index.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { InlineEdit } from '../inline-edit/inline-edit.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';

interface PositionFormat {
  extent: ScaleInterval;
  formatX: (x: number) => string;
  units?: Readonly<Record<string, number>> | undefined;
}

const positionPattern = /^([+-]?(?:\d+(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?)\s*(.*)$/i;

/**
 * A position read from text, and how far it may lie from the one the text was written for: half
 * its last digit. Bare numbers are in source units. An optional suffix must match a host-supplied
 * unit exactly; any other text is no position (`NaN`).
 */
function readPosition(text: string, units: PositionFormat['units']) {
  const [, number, fraction, leading, exponent = '0', suffix = ''] =
    positionPattern.exec(text.trim()) ?? [];
  const unit = suffix && units && Object.hasOwn(units, suffix) ? units[suffix] : undefined;
  const scale = suffix ? (unit ?? Number.NaN) : 1;
  const digits = (fraction ?? leading ?? '').length;
  return {
    value: Number(number ?? Number.NaN) * scale,
    rounding: 0.5 * Number(`1e${Number(exponent) - digits}`) * Math.abs(scale),
  };
}

/**
 * The text the editor opens with: the shown one where it reads back as the position, so the reader
 * corrects what they see, else the plain source number. A format that writes other units without
 * naming them reads as a number too, but as another position; the ends of the capture tell it apart
 * where the position itself is zero.
 */
function toDraft(x: number, { extent, formatX, units }: PositionFormat): string {
  const shown = formatX(x);
  const readsBack = (position: number) => {
    const { value, rounding } = readPosition(formatX(position), units);
    return Math.abs(value - position) <= rounding * (1 + 1e-9) + Math.abs(position) * 1e-9;
  };
  const isAmbiguous = extent.some(
    (end) => Number.isFinite(readPosition(formatX(end), units).value) && !readsBack(end),
  );
  return readsBack(x) && !isAmbiguous ? shown : String(x);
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
  const draft = toDraft(x, format);
  const save = (text: string) => {
    const { value } = readPosition(text, format.units);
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
