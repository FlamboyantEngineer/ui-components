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
import { LinkedRows } from './linked-rows.js';
import type { LinkedPlotProps } from './linked-surface.js';

/** One plot per channel, one overlay plot for all of them, or one plot of compact rows. */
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
  const label =
    typeof props.label === 'string'
      ? props.label
      : strings.itemList(
          lanes.map((lane) => lane.channel.label),
          'unit',
        );
  const settings: LinkedPlotProps = {
    placement,
    view,
    width,
    height,
    references: xReferences,
    xTicks,
    xLabel,
    highlights,
    getPlotActions: props.getPlotActions,
    yAxes: model.yAxes,
    radixes: model.radixes,
  };
  if (props.layout === 'rows')
    return <LinkedRows {...settings} label={label} lanes={lanes} axes={model.axes} />;
  if (props.layout === 'overlay')
    return (
      <LinkedOverlay
        {...settings}
        label={label}
        lanes={lanes}
        axes={model.axes}
        visibility={visibility}
        setSurface={model.setSurface}
      />
    );
  return lanes.map((lane) => (
    <LinkedLane
      {...settings}
      key={toKeyIdentity(lane.channel.id)}
      lane={lane}
      visibility={visibility(lane.channel)}
      legendPlacement={props.legendPlacement ?? 'top-end'}
      yAxis={model.axes.find((axis) => axis.key === lane.axis)}
      allLanes={lanes}
    />
  ));
}
