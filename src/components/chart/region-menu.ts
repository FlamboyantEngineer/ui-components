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
import type { LinkedChartYAxes } from './use-y-zoom.js';
import { axisEntries } from './y-axis-menu.js';
import { findGutterAxis } from './y-zoom.js';

/**
 * The menu a pointer opens off the data area: below the plot, the x axis's zoom entries; in the
 * gutter left of it, the entries of the y axis whose strip is under the pointer, when the host
 * allows y zoom or pan. Elsewhere the plot menu opens.
 */
export function regionMenuAt(options: {
  view: NumericViewport;
  placement: ChartPlacement;
  axes: readonly LinkedChartAxis[];
  yAxes: LinkedChartYAxes;
  radixes: BusRadixes;
  /** The bottom of the plot's drawing area, in plot coordinates. */
  bottom: number;
  s: TextOfModules<
    [typeof commonStrings, typeof contentStrings, typeof dashboardStrings, typeof fieldStrings]
  >;
}) {
  const { view, placement, axes, yAxes, radixes, bottom, s } = options;
  const plotLeft = view.axis.range[0];
  return (point: PlotPoint): MenuEntry[] | undefined => {
    if (point.y > bottom)
      return [
        zoomCursorsEntry(view, placement, s),
        { id: 'reset', label: s.chartResetView, onAction: view.reset },
      ];
    const index = findGutterAxis(point.x, { plotLeft, count: axes.length });
    const axis = index === undefined ? undefined : axes[index];
    if (!axis) return undefined;
    // A bus's axis offers its radix whether or not the host allows y zoom or pan.
    const entries = [
      ...axis.members.flatMap((channel) => radixEntries(channel, radixes, s)),
      ...(yAxes ? axisEntries(axis, axes, { yAxes, s }) : []),
    ];
    return entries.length ? entries : undefined;
  };
}
