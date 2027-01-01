'use client';

import type { TextOfModules } from '../../core/strings.js';
import type { dashboardStrings } from '../../core/strings/index.js';
import type { MenuEntry } from '../menu/menu.js';
import { channelTitle, type LinkedChartAxis } from './linked-model.js';
import { type LinkedChartYAxes, showsZero } from './use-y-zoom.js';

type Strings = TextOfModules<[typeof dashboardStrings]>;
type PlaceZero = (axis: LinkedChartAxis, pixel: number) => void;

/**
 * An axis's name in menus: its channel's label and unit, as the legend names it, or for a shared
 * axis its unit, as its title reads.
 */
function axisTitle(axis: LinkedChartAxis) {
  const [first] = axis.members;
  if (!first) return '';
  if (axis.members.length > 1) return first.unit ?? first.label;
  return channelTitle(first);
}

/** Center zero, then Align zero with each other axis whose zero is in view. */
function zeroEntries(
  axis: LinkedChartAxis,
  axes: readonly LinkedChartAxis[],
  { placeZero, s }: { placeZero: PlaceZero; s: Strings },
): MenuEntry[] {
  const [bottom, top] = axis.y.range;
  return [
    {
      id: 'center-zero:' + axis.key,
      label: s.chartCenterZero,
      onAction: () => placeZero(axis, (bottom + top) / 2),
    },
    ...axes.flatMap((other) =>
      other !== axis && showsZero(other)
        ? [
            {
              id: 'align-zero:' + axis.key + ':' + other.key,
              label: s.chartAlignZero(axisTitle(other)),
              onAction: () => placeZero(axis, other.y.map(0)),
            },
          ]
        : [],
    ),
  ];
}

type YAxes = LinkedChartYAxes;

/**
 * One axis's own entries: zero placement on a linear axis when the host allows y pan, Set range on
 * an amplitude axis, then reset, which a state axis offers only with y zoom or pan.
 */
export function axisEntries(
  axis: LinkedChartAxis,
  axes: readonly LinkedChartAxis[],
  { yAxes, s }: { yAxes: YAxes; s: Strings },
): MenuEntry[] {
  const { placeZero } = yAxes;
  return [
    ...(placeZero && axis.kind === 'linear' && !axis.states
      ? zeroEntries(axis, axes, { placeZero, s })
      : []),
    ...(axis.states
      ? []
      : [
          {
            id: 'set-range:' + axis.key,
            label: s.chartSetRange,
            onAction: () => yAxes.openRange(axis),
          },
        ]),
    // A state axis changes only by zoom or pan, so it offers reset only where they are allowed.
    ...(axis.states && !yAxes.zoom && !yAxes.startPan
      ? []
      : [
          {
            id: 'reset-axis:' + axis.key,
            label: s.chartResetYAxis,
            isDisabled: !yAxes.isAxisChanged(axis),
            onAction: () => yAxes.resetAxis(axis),
          },
        ]),
  ];
}

/**
 * The keyboard plot menu's y axis entries, which a pointer finds on the axes themselves: a submenu
 * per amplitude axis (Vertical axes), or per axis when the host allows y pan, then Reset vertical
 * axes.
 */
export function yAxisMenu(
  axes: readonly LinkedChartAxis[],
  yAxes: LinkedChartYAxes,
  s: Strings,
): MenuEntry[] {
  const listed = yAxes.placeZero ? axes : axes.filter((axis) => !axis.states);
  const perAxis: MenuEntry[] =
    listed.length > 0
      ? [
          {
            id: 'y-axes',
            label: s.chartYAxes,
            items: listed.map((axis) => ({
              id: 'y-axis:' + axis.key,
              label: axisTitle(axis),
              items: axisEntries(axis, axes, { yAxes, s }),
            })),
          },
        ]
      : [];
  return [
    ...perAxis,
    {
      id: 'reset-y',
      label: s.chartResetYAxes,
      isDisabled: !yAxes.isChanged,
      onAction: yAxes.reset,
    },
  ];
}
