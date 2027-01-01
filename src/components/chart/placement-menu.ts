'use client';

import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { MenuEntry } from '../menu/menu.js';
import type { ChartPlacement } from './chart-placement.js';
import type { NumericViewport } from './chart-viewport.js';
import { snapCursorX } from './cursor-sampling.js';
import { differentialMenu } from './differential-menu.js';
import { type LinkedChartGetPlotActions, toActionEntries } from './linked-actions.js';
import { findNearestSample } from './linked-channel.js';
import type { DrawnChannel, LinkedChartAxis } from './linked-model.js';
import { type BusRadixes, radixMenu } from './use-bus-radix.js';
import { cursorKey, cursorLabel } from './use-chart-cursors.js';
import type { PlotPoint } from './use-plot-pointer.js';
import type { LinkedChartYAxes } from './use-y-zoom.js';
import { yAxisMenu } from './y-axis-menu.js';

type Strings = TextOfModules<
  [typeof commonStrings, typeof contentStrings, typeof dashboardStrings, typeof fieldStrings]
>;

function laneSources(lane: DrawnChannel, at: number, s: Strings) {
  const { measurements: m } = lane;
  return [
    ['sample', s.chartNearest, findNearestSample(lane.line.displayed, at, lane.x)?.x],
    ['min', s.chartMinimum, m.min],
    ['max', s.chartMaximum, m.max],
    ['rising', s.chartRising, m.rising],
    ['falling', s.chartFalling, m.falling],
    ['outside', s.chartOutside, m.outside],
  ] as const;
}

/** One channel lists its sources directly. Several channels each get a submenu of their own. */
function placementEntries(
  { lanes, at, s }: { lanes: readonly DrawnChannel[]; at: number; s: Strings },
  prefix: string,
  move: (x: number, source: string) => void,
): MenuEntry[] {
  const items = (
    id: string,
    sources: ReadonlyArray<readonly [string, string, number | undefined]>,
  ) =>
    sources.map(([source, label, value]) => ({
      id: id + '-' + source,
      label,
      isDisabled: value === undefined,
      onAction: () => {
        if (value !== undefined) move(value, source);
      },
    }));
  const here = items(prefix, [['position', s.chartHere, at]]);
  if (lanes.length === 1 && lanes[0])
    return [...here, ...items(prefix, laneSources(lanes[0], at, s))];
  return [
    ...here,
    ...lanes.map((lane) => {
      const id = prefix + ':' + toKeyIdentity(lane.channel.id);
      return { id, label: lane.channel.label, items: items(id, laneSources(lane, at, s)) };
    }),
  ];
}

function peakPairEntry(lanes: readonly DrawnChannel[], placement: ChartPlacement, s: Strings) {
  const place = (lane: DrawnChannel) => {
    const { min, max } = lane.measurements;
    return {
      isDisabled: min === undefined || max === undefined,
      onAction: () => {
        if (min !== undefined && max !== undefined) placement.setPair([min, max]);
      },
    };
  };
  if (lanes.length === 1 && lanes[0])
    return { id: 'p2p', label: s.chartPeakPair, ...place(lanes[0]) };
  return {
    id: 'p2p',
    label: s.chartPeakPair,
    items: lanes.map((lane) => ({
      id: 'p2p:' + toKeyIdentity(lane.channel.id),
      label: lane.channel.label,
      ...place(lane),
    })),
  };
}

/** Zoom between cursors: fits the view to the A and B cursors. */
export function zoomCursorsEntry(
  view: NumericViewport,
  placement: ChartPlacement,
  s: Strings,
): MenuEntry {
  return {
    id: 'zoom-cursors',
    label: s.chartZoomCursors,
    isDisabled: !placement.hasPair || placement.pair[0] === placement.pair[1],
    onAction: () => view.change([Math.min(...placement.pair), Math.max(...placement.pair)]),
  };
}

/** The plot menu: cursor, marker and differential placement, zoom, then the host's actions. */
export function usePlacementMenu(
  lanes: readonly DrawnChannel[],
  placement: ChartPlacement,
  {
    view,
    axes,
    yAxes,
    radixes,
    getPlotActions,
  }: {
    view: NumericViewport;
    /** The plot's y axes, which the y axis entries act on. */
    axes: readonly LinkedChartAxis[];
    yAxes: LinkedChartYAxes;
    radixes: BusRadixes;
    getPlotActions?: LinkedChartGetPlotActions | undefined;
  },
) {
  const s = useText(commonStrings, contentStrings, dashboardStrings, fieldStrings);
  return (at: number, target?: string, point?: PlotPoint): MenuEntry[] => {
    const context = { lanes, at, s };
    const hit = placement.cursors.find((c) => cursorKey(c.id) === target);
    const channelId = lanes.length === 1 ? lanes[0]?.channel.id : undefined;
    return [
      ...(hit && !hit.isPermanent
        ? [
            {
              id: 'delete-cursor',
              label: s.chartDeleteCursor,
              onAction: () => placement.deleteCursor(hit.id),
            },
          ]
        : []),
      {
        id: 'insert-cursor',
        label: s.chartInsertCursor,
        onAction: () => placement.insertCursor(snapCursorX(lanes, at)),
      },
      ...placement.cursors.map((c) => ({
        id: 'place:' + cursorKey(c.id),
        label: s.chartCursor(cursorLabel(c)),
        items: placementEntries(context, 'place:' + cursorKey(c.id), (x, source) =>
          placement.moveCursor(c.id, source === 'position' ? snapCursorX(lanes, x) : x),
        ),
      })),
      {
        id: 'marker',
        label: s.chartAddMarker,
        items: placementEntries(context, 'marker', placement.addMarker),
      },
      ...placement.markers.map((marker) => ({
        id: 'edit-' + toKeyIdentity(marker.id),
        label: marker.label,
        items: placementEntries(context, 'edit-' + toKeyIdentity(marker.id), (x) =>
          placement.setMarker(marker.id, x),
        ),
      })),
      ...differentialMenu({ model: placement.differentials, lanes, at, strings: s }, target),
      zoomCursorsEntry(view, placement, s),
      // A pointer finds the y axis entries on the axes; the keyboard menu holds them all.
      ...(point ? [] : yAxisMenu(axes, yAxes, s)),
      ...(point
        ? []
        : radixMenu(
            lanes.map((lane) => lane.channel),
            radixes,
            s,
          )),
      peakPairEntry(lanes, placement, s),
      ...toActionEntries(getPlotActions?.({ x: at, channelId }) ?? []),
    ];
  };
}
