'use client';

import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { dashboardStrings } from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { chartHooks, linkedChartHooks as hooks } from './chart-hooks.js';
import { ChartLegend } from './chart-legend.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { legendItems, type useChannelVisibility } from './linked-legend.js';
import type { DrawnChannel } from './linked-model.js';

type Visibility = ReturnType<typeof useChannelVisibility>;

/** The layers the channel hides: the host's when controlled, then the reader's last choice. */
export function hiddenLayers(visibility: Visibility, channel: LinkedChartChannel) {
  const own = visibility(channel);
  return new Set<Key>(own.hiddenKeys ?? own.defaultHiddenKeys ?? []);
}

/** One vertical group per channel, color-coded with its traces, beside the plot. */
export function OverlayLegend({
  lanes,
  visibility,
  onHighlight,
}: {
  lanes: readonly DrawnChannel[];
  visibility: Visibility;
  onHighlight: (channel: Key) => void;
}) {
  const s = useText(dashboardStrings);
  return (
    <div {...chartHooks.slot('legend')}>
      {lanes.map(({ channel }, series) => {
        const own = visibility(channel);
        const items = legendItems(channel, {
          measured: channel.label + (channel.unit ? ' (' + channel.unit + ')' : ''),
          reference: s.chartComparison,
          envelope: s.chartBand,
          baseline: s.chartBaseline,
          threshold: s.chartThreshold,
        });
        return (
          <div
            key={toKeyIdentity(channel.id)}
            {...hooks.slot('legend-group', { series, key: channel.id })}
          >
            <ChartLegend
              aria-label={channel.label + ' · ' + s.chartLegend}
              orientation="vertical"
              items={items}
              hiddenKeys={hiddenLayers(visibility, channel)}
              onHiddenKeysChange={own.onHiddenKeysChange}
              onHighlight={() => onHighlight(channel.id)}
            />
          </div>
        );
      })}
    </div>
  );
}
