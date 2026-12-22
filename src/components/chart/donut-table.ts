import { resolveAmountShares } from '../../utils/resolve-amount-shares.js';
import type { ChartTable } from './chart.js';
import type { DonutChartSegment } from './donut-chart.js';
import type { ValueFormat } from './value-format.js';

export interface DonutFormats {
  value: ValueFormat;
  share: ValueFormat;
}

/** Every segment's value and share of the whole, hidden ones included, in linear passes. */
export function toDonutTable(
  segments: readonly DonutChartSegment[],
  options: {
    formats: DonutFormats;
    headings: readonly string[];
    /** Writes a segment's value, given its position and the value drawn. Defaults to `formats.value`. */
    writeValue?: ((series: number, value: number) => string) | undefined;
  },
): ChartTable {
  const { formats, headings } = options;
  const writeValue = options.writeValue ?? ((_series, value) => formats.value.format(value));
  const { amounts } = resolveAmountShares(segments, ({ value }) => value);
  return {
    columns: headings,
    rows: amounts.map(({ item, value, share }, series) => [
      item.label,
      writeValue(series, value),
      formats.share.format(share),
    ]),
  };
}
