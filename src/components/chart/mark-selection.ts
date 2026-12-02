'use client';

import type { Key } from '../../core/props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { differentialKey, type LinkedChartDifferential } from './chart-differentials.js';
import type { ChartReferenceLine } from './chart-references.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { pointKey } from './linked-points.js';
import type { LinkedChartCursor } from './use-chart-cursors.js';

/** A movable or annotated mark the reader selected on a plot or in the readings. */
export type LinkedChartMark =
  | { type: 'cursor'; name: string }
  | { type: 'marker'; id: Key }
  | { type: 'differential'; id: Key }
  | { type: 'point'; channelId: Key; id: Key };

interface MarkSources {
  cursors: readonly LinkedChartCursor[];
  markers: readonly ChartReferenceLine[];
  differentials: readonly LinkedChartDifferential[];
  channels: readonly LinkedChartChannel[];
}

/** The mark behind a selection key; readout rows such as differences and results have none. */
export function findSelectedMark(key: string, sources: MarkSources): LinkedChartMark | undefined {
  const cursor = sources.cursors.find((c) => 'cursor:' + c.name === key);
  if (cursor) return { type: 'cursor', name: cursor.name };
  const marker = sources.markers.find((m) => toKeyIdentity(m.id) === key);
  if (marker) return { type: 'marker', id: marker.id };
  const pair = sources.differentials.find((d) => differentialKey(d.id) === key);
  if (pair) return { type: 'differential', id: pair.id };
  for (const channel of sources.channels)
    for (const point of channel.points ?? [])
      if (pointKey(channel.id, point.id) === key)
        return { type: 'point', channelId: channel.id, id: point.id };
  return undefined;
}
