'use client';

import type { TextOfModules } from '../../core/strings.js';
import type { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { differentialKey, endpointLabel } from './chart-differentials.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartPlacement } from './chart-placement.js';
import { readingRow } from './linked-measurements.js';
import type { DrawnChannel } from './linked-model.js';

export function differentialRows(
  {
    placement,
    formatX,
    lanes,
  }: {
    placement: ChartPlacement;
    formatX: (value: number) => string;
    lanes: readonly DrawnChannel[];
  },
  s: TextOfModules<[typeof contentStrings, typeof dashboardStrings]>,
) {
  return placement.differentials.readings.map(({ differential: pair, from, to, delta }) => {
    const result = (format: (n: number) => string) => {
      const show = (v: number | null) => (v === null ? s.noData : format(v));
      const span = show(from) + ' → ' + show(to);
      return (
        <span {...hooks.slot('delta-value')} title={show(delta) + ' (' + span + ')'}>
          {show(delta)}
          <small {...hooks.slot('sample-x')}>{span}</small>
        </span>
      );
    };
    const sourceName = (end: typeof pair.from) =>
      endpointLabel(end, placement.differentials.sources, s);
    const name = (
      <>
        {pair.label}
        <small {...hooks.slot('sample-x')}>
          {sourceName(pair.from)} → {sourceName(pair.to)}
        </small>
      </>
    );
    return readingRow(differentialKey(pair.id), [
      name,
      pair.axis === 'x' ? result(formatX) : '—',
      ...lanes.map((lane) =>
        pair.axis === 'y' && pair.channelId === lane.channel.id
          ? result(lane.channel.formatY ?? String)
          : '—',
      ),
    ]);
  });
}
