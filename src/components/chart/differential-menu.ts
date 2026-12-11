'use client';

import type { TextOfModules } from '../../core/strings.js';
import type {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { MenuEntry } from '../menu/menu.js';
import {
  differentialKey,
  type LinkedChartDifferentialReading,
  type LinkedChartEndpoint,
} from './chart-differentials.js';
import { findNearestSample } from './linked-channel.js';
import type { DrawnChannel } from './linked-model.js';
import { cursorLabel } from './use-chart-cursors.js';
import type { useChartDifferentials } from './use-chart-differentials.js';

interface MenuContext {
  model: ReturnType<typeof useChartDifferentials>;
  /** The channels this plot draws: one in a stacked lane, all in an overlay. */
  lanes: readonly DrawnChannel[];
  at: number;
  strings: TextOfModules<
    [typeof commonStrings, typeof contentStrings, typeof dashboardStrings, typeof fieldStrings]
  >;
}

function endpointChoices(
  reading: LinkedChartDifferentialReading,
  side: 'from' | 'to',
  context: MenuContext & { lane: DrawnChannel },
): MenuEntry[] {
  const { model, lane, at, strings: s } = context;
  const { differential: pair } = reading;
  const choose = (label: string, end: LinkedChartEndpoint): MenuEntry => ({
    id: JSON.stringify(end),
    label,
    onAction: () => model.change(pair.id, side, end),
  });
  const scale = lane[pair.axis];
  const nearest = findNearestSample(lane.line.displayed, at, lane.x);
  const value = reading[side] ?? scale.invert((scale.range[0] + scale.range[1]) / 2);
  const { cursors, markers, references, lanes } = model.sources;
  return [
    choose(s.chartFreePosition, value),
    ...(nearest
      ? [choose(s.chartNearest, { type: 'sample', channelId: lane.channel.id, x: nearest.x })]
      : []),
    ...cursors.map((c) => choose(s.chartCursor(cursorLabel(c)), { type: 'cursor', id: c.id })),
    ...markers.map((m) => choose(m.label, { type: 'marker', id: m.id })),
    ...references.map((r) => choose(r.label, { type: 'reference', id: r.id })),
    ...lanes
      .filter((l) => pair.axis === 'x' || l.channel.id === pair.channelId)
      .flatMap((l) =>
        l.points.map((p) =>
          choose(l.channel.label + ' · ' + p.label, {
            type: 'point',
            channelId: l.channel.id,
            id: p.id,
          }),
        ),
      ),
  ];
}

function addEntries({ strings: s, model, lanes }: MenuContext): MenuEntry[] {
  const [first] = lanes;
  if (!first) return [];
  const addY =
    lanes.length === 1
      ? [
          {
            id: 'add-y',
            label: s.chartAddDifferential('ΔY'),
            onAction: () => model.add('y', first),
          },
        ]
      : lanes.map((lane) => ({
          id: 'add-y:' + toKeyIdentity(lane.channel.id),
          label: s.chartAddDifferential('ΔY') + ' · ' + lane.channel.label,
          onAction: () => model.add('y', lane),
        }));
  return [
    { id: 'add-x', label: s.chartAddDifferential('ΔX'), onAction: () => model.add('x', first) },
    ...addY,
  ];
}

export function differentialMenu(context: MenuContext, target?: string): MenuEntry[] {
  const { strings: s, model, lanes } = context;
  const pairs: MenuEntry[] = [];
  const shortcuts: MenuEntry[] = [];
  for (const reading of model.readings) {
    const pair = reading.differential;
    const id = differentialKey(pair.id);
    const remove = {
      id: id + '-remove',
      label: s.remove + ' ' + pair.label,
      onAction: () => model.remove(pair.id),
    };
    const owner = pair.axis === 'y' ? pair.channelId : undefined;
    const lane = pair.axis === 'y' ? lanes.find((l) => l.channel.id === owner) : lanes[0];
    if (!lane) {
      if (!model.sources.lanes.some((l) => l.channel.id === owner))
        pairs.push({ id, label: pair.label, items: [remove] });
      continue;
    }
    const entries = (['from', 'to'] as const).map((side) => ({
      id: id + side,
      label: side === 'from' ? s.chartFrom : s.chartTo,
      items: endpointChoices(reading, side, { ...context, lane }),
    }));
    const hit = entries.find((item) => item.id === target);
    if (hit) shortcuts.push({ ...hit, label: pair.label + ' · ' + hit.label }, remove);
    pairs.push({ id, label: pair.label, items: [...entries, remove] });
  }
  return [
    ...shortcuts,
    {
      id: 'differentials',
      label: s.chartDifferentials,
      items: [...addEntries(context), ...pairs],
    },
  ];
}
