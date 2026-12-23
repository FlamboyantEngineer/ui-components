import type { TextOfModules } from '../../core/strings.js';
import type { commonStrings, contentStrings, dashboardStrings } from '../../core/strings/index.js';
import type { LinkedChartChannel } from './linked-channel.js';
import type { LinkedLineChartProps } from './linked-line-chart.js';
import { channelTitle } from './linked-model.js';

const writeCell = (n: number | null | undefined) =>
  n === null || n === undefined || !Number.isFinite(n) ? '' : String(n);

export function toCaptureTable(
  channels: readonly LinkedChartChannel[],
  axisLabel: string,
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof dashboardStrings]>,
) {
  return {
    columns: [
      strings.chartSeries,
      axisLabel,
      strings.chartAmount,
      strings.chartLower,
      strings.chartUpper,
    ],
    rows: channels.flatMap((c) => {
      const name = channelTitle(c);
      const rows = c.samples.map((p) => [
        name,
        String(p.x),
        writeCell(p.y),
        writeCell(p.lower),
        writeCell(p.upper),
      ]);
      for (const p of c.reference ?? [])
        rows.push([name + ' · ' + strings.chartComparison, String(p.x), writeCell(p.y), '', '']);
      return rows;
    }),
  };
}

export function chartSummary(
  {
    channels,
    summary,
    formatX,
    xReferences = [],
  }: Pick<LinkedLineChartProps, 'channels' | 'summary' | 'xReferences'> & {
    formatX: (value: number) => string;
  },
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof dashboardStrings]>,
) {
  const parts = [
    summary ??
      strings.itemList(
        channels.map((channel) => channel.label),
        'unit',
      ),
    ...xReferences.map((reference) =>
      strings.chartReferenceLine(reference.label, formatX(reference.value)),
    ),
  ];
  return parts.filter(Boolean).join('. ') || strings.noData;
}
