import type { useUiStrings } from '../../core/provider.js';
import type { LinkedChartChannel } from './linked-channel.js';
import type { LinkedLineChartProps } from './linked-line-chart.js';

export function toCaptureTable(
  channels: readonly LinkedChartChannel[],
  axisLabel: string,
  strings: ReturnType<typeof useUiStrings>,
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
      const write = (n: number | null | undefined) =>
        n === null || n === undefined || !Number.isFinite(n) ? '' : String(n);
      const name = c.label + (c.unit ? ' (' + c.unit + ')' : '');
      const rows = c.samples.map((p) => [
        name,
        String(p.x),
        write(p.y),
        write(p.lower),
        write(p.upper),
      ]);
      for (const p of c.reference ?? [])
        rows.push([name + ' · ' + strings.chartComparison, String(p.x), write(p.y), '', '']);
      return rows;
    }),
  };
}

export function chartSummary(
  {
    channels,
    summary,
    formatX = String,
    xReferences = [],
  }: Pick<LinkedLineChartProps, 'channels' | 'summary' | 'formatX' | 'xReferences'>,
  strings: ReturnType<typeof useUiStrings>,
) {
  const parts = [
    summary ?? channels.map((channel) => channel.label).join(', '),
    ...xReferences.map((reference) =>
      strings.chartReferenceLine(reference.label, formatX(reference.value)),
    ),
  ];
  return parts.filter(Boolean).join('. ') || strings.noData;
}
