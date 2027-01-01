'use client';

import { useMemo } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { ChartPlacement } from './chart-placement.js';
import { LinkedLane } from './linked-lane.js';
import type { useChannelVisibility } from './linked-legend.js';
import type { LinkedLineChartProps, LinkedModel } from './linked-line-chart.js';
import type { LinkedChartHighlight } from './linked-measurements.js';
import { LinkedOverlay } from './linked-overlay.js';

/** One plot per channel, or one overlay plot for all of them. */
export function LinkedPlots({
  props,
  model,
  placement,
  visibility,
  highlights,
}: {
  props: LinkedLineChartProps;
  model: LinkedModel;
  placement: ChartPlacement;
  visibility: ReturnType<typeof useChannelVisibility>;
  highlights: readonly LinkedChartHighlight[];
}) {
  const { view, width, height, lanes } = model;
  const strings = useText(commonStrings, contentStrings, dashboardStrings);
  const { xLabel = strings.chartXAxis, xReferences = [] } = props;
  const xTicks = useMemo(() => view.axis.ticks(), [view.axis]);
  return props.layout === 'overlay' ? (
    <LinkedOverlay
      label={
        typeof props.label === 'string'
          ? props.label
          : strings.itemList(
              lanes.map((lane) => lane.channel.label),
              'unit',
            )
      }
      lanes={lanes}
      axes={model.axes}
      visibility={visibility}
      placement={placement}
      view={view}
      width={width}
      height={height}
      references={xReferences}
      xTicks={xTicks}
      xLabel={xLabel}
      highlights={highlights}
      getPlotActions={props.getPlotActions}
      yAxes={model.yAxes}
      radixes={model.radixes}
      setSurface={model.setSurface}
    />
  ) : (
    lanes.map((lane) => (
      <LinkedLane
        key={toKeyIdentity(lane.channel.id)}
        lane={lane}
        visibility={visibility(lane.channel)}
        width={width}
        height={height}
        view={view}
        placement={placement}
        references={xReferences}
        legendPlacement={props.legendPlacement ?? 'top-end'}
        xTicks={xTicks}
        xLabel={xLabel}
        highlights={highlights}
        getPlotActions={props.getPlotActions}
        yAxis={model.axes.find((axis) => axis.key === lane.axis)}
        yAxes={model.yAxes}
        radixes={model.radixes}
        allLanes={lanes}
      />
    ))
  );
}
