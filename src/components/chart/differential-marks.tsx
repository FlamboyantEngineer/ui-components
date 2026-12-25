'use client';

import { useCallback } from 'react';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { differentialKey } from './chart-differentials.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import { type ChartPlacement, sliderMarkProps } from './chart-placement.js';
import type { DrawnChannel } from './linked-model.js';
import { useMarkHandover } from './use-mark-handover.js';

export function getDifferentialMarks(placement: ChartPlacement, lane: DrawnChannel) {
  return placement.differentials.readings.flatMap((reading) => {
    const pair = reading.differential;
    if (pair.axis === 'y' && pair.channelId !== lane.channel.id) return [];
    const scale = lane[pair.axis];
    const row = differentialKey(pair.id);
    return (['from', 'to'] as const).flatMap((side) => {
      const value = reading[side];
      if (value === null || value < scale.domain[0] || value > scale.domain[1]) return [];
      return [
        {
          id: row + side,
          row,
          axis: pair.axis,
          scale,
          label: pair.label,
          side,
          value,
          snapped: typeof pair[side] !== 'number',
          move: (v: number) => placement.differentials.change(pair.id, side, v),
          remove: () => placement.differentials.remove(pair.id),
        },
      ];
    });
  });
}

type Mark = ReturnType<typeof getDifferentialMarks>[number];

function handleGeometry(mark: Mark, lane: DrawnChannel) {
  const [left, right] = lane.x.range;
  const [bottom, top] = lane.y.range;
  const pos = mark.scale.map(mark.value);
  const start = mark.side === 'from';
  if (mark.axis === 'y')
    return { x: left + (start ? 15 : 34), y: pos, line: { x1: left, x2: right, y1: pos, y2: pos } };
  return { x: pos, y: bottom - (start ? 12 : 30), line: { x1: pos, x2: pos, y1: top, y2: bottom } };
}

/**
 * Keeps a finger that moves a value-axis mark from scrolling the page. The plot leaves vertical
 * touch moves to the page, and browsers ignore `touch-action` on the parts of an SVG, so the moves
 * are taken as they come, which needs a listener that is not passive. Returns its removal.
 */
function holdVerticalTouch(mark: SVGGElement): () => void {
  const hold = (event: TouchEvent) => {
    const { axis, snapped } = mark.dataset;
    if (axis !== 'y' || snapped === 'true' || event.touches.length !== 1) return;
    if (event.cancelable) event.preventDefault();
  };
  mark.addEventListener('touchmove', hold, { passive: false });
  return () => mark.removeEventListener('touchmove', hold);
}

export function DifferentialMarks({
  marks,
  lane,
  placement,
  dragged,
}: {
  marks: readonly Mark[];
  lane: DrawnChannel;
  placement: ChartPlacement;
  dragged: string | undefined;
}) {
  const strings = useText(commonStrings, contentStrings, dashboardStrings, fieldStrings);
  const [left, right] = lane.x.range;
  const top = lane.y.range[1];
  const handoverRef = useMarkHandover();
  const markRef = useCallback(
    (mark: SVGGElement) => {
      const endHandover = handoverRef(mark);
      const releaseTouch = holdVerticalTouch(mark);
      return () => {
        releaseTouch();
        if (typeof endHandover === 'function') endHandover();
      };
    },
    [handoverRef],
  );
  return marks.map((mark) => {
    const horizontal = mark.axis === 'y';
    const { x, y, line } = handleGeometry(mark, lane);
    const label = mark.label + ' · ' + (mark.side === 'from' ? strings.chartFrom : strings.chartTo);
    const selected = placement.selection.current === mark.row;
    const nearRight = x > (left + right) / 2;
    return (
      <g
        key={mark.id}
        ref={markRef}
        {...hooks.slot('differential', {
          axis: mark.axis,
          endpoint: mark.side,
          snapped: mark.snapped,
          highlighted: selected,
          dragging: dragged === mark.id,
          'mark-id': mark.id,
          coordinate: mark.value,
        })}
        {...sliderMarkProps(placement.selection, { row: mark.row, axis: mark.scale, mark })}
        aria-label={label}
        aria-valuetext={
          mark.scale.format(mark.value) +
          (horizontal && lane.channel.unit ? ' ' + lane.channel.unit : '')
        }
        aria-orientation={horizontal ? 'vertical' : 'horizontal'}
      >
        <title>{label}</title>
        <line {...line} pointerEvents={mark.snapped ? 'none' : 'stroke'} />
        <rect x={x - 9} y={y - 9} width={18} height={18} fill="transparent" />
        {selected && (
          <text
            direction="ltr"
            aria-hidden="true"
            pointerEvents="none"
            textAnchor={nearRight ? 'end' : 'start'}
            x={x + (nearRight ? -7 : 7)}
            y={y < top + 12 ? y + 12 : y - 5}
          >
            {label}
          </text>
        )}
        <path d={`M${x},${y - 4}l4,4 -4,4 -4,-4Z`} />
      </g>
    );
  });
}
