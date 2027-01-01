'use client';

import { useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import {
  type ChartHiddenKeysProps,
  ChartLegend,
  type ChartLegendItem,
  useHiddenKeys,
} from './chart-legend.js';
import { ChartReferences, type PlacedReference } from './chart-references.js';
import type { LinkedChartChannel, LinkedChartLayer } from './linked-channel.js';
import type { DrawnChannel } from './linked-model.js';
import { StateTrace } from './linked-state-trace.js';
import { isAxisValue } from './numeric-axis.js';

const swatches = {
  measured: 'line',
  reference: 'dashed',
  envelope: 'band',
  baseline: 'dashed',
  threshold: 'dashed',
} as const;

/**
 * The channel's toggles for the layers it draws. Without `defaults`, only the layers its legend
 * names; with them, every drawn layer, named by the channel's legend first.
 */
export function legendItems(
  channel: LinkedChartChannel,
  defaults?: Readonly<Record<LinkedChartLayer, string>>,
): ChartLegendItem[] {
  if (!channel.legend && !defaults) return [];
  const items: ChartLegendItem[] = [];
  const add = (key: LinkedChartLayer, present: boolean) => {
    const label = channel.legend?.labels[key] ?? defaults?.[key];
    if (label && present) items.push({ id: key, label, swatch: swatches[key] });
  };
  const validY = (value: number | null | undefined) =>
    isAxisValue(value ?? Number.NaN, channel.yScale ?? 'linear');
  const usable = (p: { x: number; y: number | null }) => Number.isFinite(p.x) && validY(p.y);
  add('measured', channel.samples.some(usable));
  add('reference', Boolean(channel.reference?.some(usable)));
  const bounded = (p: { x: number; lower?: number | undefined; upper?: number | undefined }) =>
    Number.isFinite(p.x) &&
    validY(p.lower) &&
    validY(p.upper) &&
    Number(p.lower) <= Number(p.upper);
  add('envelope', channel.samples.some(bounded) || Boolean(channel.band?.some(bounded)));
  add('baseline', validY(channel.baseline));
  add('threshold', validY(channel.threshold));
  return items;
}

/** Keep each channel's visibility when switching between its plot and the full capture table. */
export function useChannelVisibility() {
  const [byChannel, setByChannel] = useState<ReadonlyMap<Key, Set<Key>>>(() => new Map());
  return ({ id, legend }: LinkedChartChannel): ChartHiddenKeysProps => ({
    hiddenKeys: legend?.hiddenKeys ?? byChannel.get(id),
    defaultHiddenKeys: legend?.defaultHiddenKeys,
    onHiddenKeysChange: (keys) => {
      if (legend?.hiddenKeys === undefined)
        setByChannel((previous) => new Map(previous).set(id, keys));
      legend?.onHiddenKeysChange?.(keys);
    },
  });
}

export function useLinkedLegend(channel: LinkedChartChannel, visibility: ChartHiddenKeysProps) {
  const strings = useText(contentStrings, dashboardStrings);
  const items = useMemo(() => legendItems(channel), [channel]);
  const [hidden, setHidden] = useHiddenKeys(visibility);
  const [front, setFront] = useState<Key>();
  return {
    front,
    visible: (key: LinkedChartLayer) => !hidden.has(key) || !items.some((item) => item.id === key),
    legend: items.length ? (
      <ChartLegend
        aria-label={channel.label + ' · ' + strings.chartLegend}
        items={items}
        hiddenKeys={hidden}
        onHiddenKeysChange={setHidden}
        onHighlight={(key) => {
          if (key !== 'envelope') setFront(key);
        }}
      />
    ) : null,
  };
}

/** Keep envelopes below the traces and cursor handles above them, even when a line is raised. */
export function LinkedTraces({
  lane,
  layers,
  level,
  clip,
  emphasized,
}: {
  lane: DrawnChannel;
  layers: Pick<ReturnType<typeof useLinkedLegend>, 'front' | 'visible'>;
  level: readonly PlacedReference[];
  emphasized: boolean;
  clip: string;
}) {
  const [left, right] = lane.x.range;
  const base = lane.y.map(lane.baseline ?? Number.NaN);
  const paths = {
    baseline: Number.isFinite(base) ? (
      <line {...hooks.slot('baseline')} x1={left} x2={right} y1={base} y2={base} />
    ) : null,
    measured: (
      <path {...hooks.slot('line', { highlighted: emphasized })} d={lane.line.path} fill="none" />
    ),
    reference: lane.reference ? (
      <path {...hooks.slot('comparison')} d={lane.reference} fill="none" />
    ) : null,
    threshold: <ChartReferences placed={level} />,
  };
  if (lane.model)
    return (
      <g aria-hidden="true" pointerEvents="none" clipPath={clip}>
        {layers.visible('measured') ? <StateTrace lane={lane} emphasized={emphasized} /> : null}
      </g>
    );
  const order = (['reference', 'baseline', 'measured', 'threshold'] as const).filter(
    layers.visible,
  );
  const front = order.find((key) => key === layers.front);
  const paint = front ? [...order.filter((key) => key !== front), front] : order;
  return (
    <g aria-hidden="true" pointerEvents="none">
      {layers.visible('envelope') && lane.band ? (
        <path clipPath={clip} {...hooks.slot('envelope')} d={lane.band} />
      ) : null}
      {paint.map((key) => (
        <g key={key} clipPath={key === 'threshold' ? undefined : clip}>
          {paths[key]}
        </g>
      ))}
    </g>
  );
}
