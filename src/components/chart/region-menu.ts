'use client';

import type { TextOfModules } from '../../core/strings.js';
import type {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import type { MenuEntry } from '../menu/menu.js';
import type { ChartPlacement } from './chart-placement.js';
import type { NumericViewport } from './chart-viewport.js';
import type { LinkedChartAxis } from './linked-model.js';
import { zoomCursorsEntry } from './placement-menu.js';
import { type BusRadixes, radixEntries } from './use-bus-radix.js';
import type { PlotPoint } from './use-plot-pointer.js';
import type { GutterAxisAt, LinkedChartYAxes } from './use-y-zoom.js';
import { axisEntries } from './y-axis-menu.js';

/**
 * The menu a pointer opens off the data area: below the plot, the x axis's zoom entries; in the
 * gutter left of it, the entries of the y axis whose strip is under the pointer. Elsewhere the
 * plot menu opens.
 */
export function regionMenuAt(options: {
  view: NumericViewport;
  placement: ChartPlacement;
  axes: readonly LinkedChartAxis[];
  yAxes: LinkedChartYAxes;
  radixes: BusRadixes;
  /** The axis whose gutter strip is under a point. */
  axisAt: GutterAxisAt;
  /** The bottom of the plot's drawing area, in plot coordinates. */
  bottom: number;
  s: TextOfModules<
    [typeof commonStrings, typeof contentStrings, typeof dashboardStrings, typeof fieldStrings]
  >;
}) {
  const { view, placement, axes, yAxes, radixes, axisAt, bottom, s } = options;
  return (point: PlotPoint): MenuEntry[] | undefined => {
    if (point.y > bottom)
      return [
        zoomCursorsEntry(view, placement, s),
        { id: 'reset', label: s.chartResetView, onAction: view.reset },
      ];
    const axis = axisAt(point);
    if (!axis) return undefined;
    // A bus's axis offers its radix, an amplitude axis Set range; an axis with neither and no zoom
    // or pan opens the plot menu.
    const entries = [
      ...axis.members.flatMap((channel) => radixEntries(channel, radixes, s)),
      ...axisEntries(axis, axes, { yAxes, s }),
    ];
    return entries.length > 0 ? entries : undefined;
  };
}
