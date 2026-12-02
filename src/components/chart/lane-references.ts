'use client';

import type { ChartBox } from './chart-layout.js';
import { type ChartReferenceLine, placeReferences } from './chart-references.js';
import type { DrawnChannel } from './linked-model.js';

/** Shared x references and the channel's own threshold level, placed in one plot. */
export function placeLaneReferences({
  lane,
  references,
  plot,
  isRtl,
}: {
  lane: DrawnChannel;
  references: readonly ChartReferenceLine[];
  plot: ChartBox;
  isRtl: boolean;
}) {
  const layout = { plot, isRtl };
  const { x, y, channel } = lane;
  const markers = placeReferences(
    references,
    { map: x.map, format: x.format, direction: 'x' },
    layout,
  );
  const threshold = channel.threshold;
  if (threshold === undefined) return markers;
  const level = placeReferences(
    [{ id: 'threshold', label: y.format(threshold), value: threshold }],
    { map: y.map, format: y.format, direction: 'y' },
    layout,
  );
  return [...markers, ...level];
}
