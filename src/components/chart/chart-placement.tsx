'use client';

import type { KeyboardEvent, PointerEvent } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import { clamp } from '../../utils/clamp.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import type { LinearScale } from '../../utils/linear-scale.js';
import { capturePointer } from '../../utils/pointer-drag.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartReferenceLine } from './chart-references.js';
import type { NumericViewport } from './chart-viewport.js';
import { cursorSnapRadius, readCursorSample, snapCursorX } from './cursor-sampling.js';
import { type DrawnChannel, writeReading } from './linked-model.js';
import { cursorKey, cursorLabel, type useChartCursors } from './use-chart-cursors.js';
import type { useChartDifferentials } from './use-chart-differentials.js';
import { useMarkHandover } from './use-mark-handover.js';
import type { useReadingSelection } from './use-reading-selection.js';

export interface ChartPlacement extends ReturnType<typeof useChartCursors> {
  differentials: ReturnType<typeof useChartDifferentials>;
  selection: ReturnType<typeof useReadingSelection>;
  markers: readonly ChartReferenceLine[];
  addMarker: (x: number) => void;
  setMarker: (key: Key, x: number) => void;
  removeMarker: (key: Key) => void;
}

interface MovableMark {
  id: string;
  label: string;
  x: number;
  kind: 'cursor' | 'marker';
  tone?: ChartReferenceLine['tone'];
  move: (x: number) => void;
  rename?: ((label: string) => void) | undefined;
  remove?: (() => void) | undefined;
}

export function getChartMarks(
  placement: ChartPlacement,
  lanes: readonly DrawnChannel[],
): MovableMark[] {
  const { cursors, moveCursor, deleteCursor, markers, setMarker, removeMarker } = placement;
  return [
    ...cursors.map((c) => ({
      id: cursorKey(c.id),
      label: cursorLabel(c),
      x: c.value,
      kind: 'cursor' as const,
      move: (x: number) => moveCursor(c.id, snapCursorX(lanes, x)),
      rename: c.isPermanent ? undefined : (label: string) => placement.renameCursor(c.id, label),
      remove: c.isPermanent ? undefined : () => deleteCursor(c.id),
    })),
    ...markers.map((m) => ({
      id: toKeyIdentity(m.id),
      label: m.label,
      x: m.value,
      kind: 'marker' as const,
      tone: m.tone,
      move: (x: number) => setMarker(m.id, x),
      remove: () => removeMarker(m.id),
    })),
  ];
}

/** A mark as the keyboard moves it along its axis. */
interface SliderMark {
  kind?: 'cursor' | 'marker';
  value: number;
  move: (v: number) => void;
  remove?: (() => void) | undefined;
}

const isMarkKey = (e: KeyboardEvent) =>
  !isComposingKey(e.nativeEvent) && !e.ctrlKey && !e.altKey && !e.metaKey;

function moveMarkByKey(e: KeyboardEvent, mark: SliderMark, axis: LinearScale) {
  if (!isMarkKey(e)) return;
  const low = Math.min(...axis.range),
    high = Math.max(...axis.range);
  const span = axis.range[1] - axis.range[0];
  const minimum = mark.kind === 'cursor' ? cursorSnapRadius + 1 : 0;
  const step = Math.sign(span) * Math.max(minimum, Math.abs(span) * (e.shiftKey ? 0.1 : 0.01));
  const pos = axis.map(mark.value);
  switch (e.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      mark.move(axis.invert(clamp(pos - step, low, high)));
      break;
    case 'ArrowRight':
    case 'ArrowUp':
      mark.move(axis.invert(clamp(pos + step, low, high)));
      break;
    case 'Home':
      mark.move(axis.domain[0]);
      break;
    case 'End':
      mark.move(axis.domain[1]);
      break;
    case 'Delete':
      if (!mark.remove) return;
      // A key held down removes one mark, not the ones focus moves on to.
      if (!e.repeat) mark.remove();
      break;
    default:
      return;
  }
  e.preventDefault();
  e.stopPropagation();
}

/** A slider percentage stays a valid ARIA decimal even when the data uses scientific notation. */
function markPercent(axis: LinearScale, value: number) {
  const [start, end] = axis.range;
  return Math.round((10_000 * (axis.map(value) - start)) / (end - start)) / 100;
}

/** The cursors the difference row measures between, highlighted with it. */
const pairKeys = new Set([cursorKey('A'), cursorKey('B')]);

/** What every movable mark is and does as a slider: selecting its `row` and moving on the keys. */
export function sliderMarkProps(
  selection: ChartPlacement['selection'],
  { row, axis, mark }: { row: string; axis: LinearScale; mark: SliderMark },
) {
  const select = () => selection.select(row);
  return {
    role: 'slider' as const,
    tabIndex: 0,
    'aria-details': selection.details(row),
    'aria-valuenow': markPercent(axis, mark.value),
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    onFocus: select,
    onPointerDown: (event: PointerEvent) => {
      // The contextmenu event can round a fractional pointer position onto a nearby legend.
      if (event.button === 2) capturePointer(event);
      select();
    },
    onClick: select,
    onKeyDown: (event: KeyboardEvent) => moveMarkByKey(event, mark, axis),
  };
}

/** The readings at a mark, named by channel when one plot draws several. */
function describeReadings(lanes: readonly DrawnChannel[], x: number) {
  return lanes.flatMap((lane) => {
    const reading = writeReading(lane, x);
    if (reading === null) return [];
    const value = reading + (lane.channel.unit ? ' ' + lane.channel.unit : '');
    return [lanes.length > 1 ? lane.channel.label + ' ' + value : value];
  });
}

function MarkDots({ lanes, x }: { lanes: readonly DrawnChannel[]; x: number }) {
  return lanes.map((lane, index) => {
    const sample = readCursorSample(lane, x);
    if (
      sample?.y === null ||
      sample?.y === undefined ||
      sample.y < lane.y.domain[0] ||
      sample.y > lane.y.domain[1]
    )
      return null;
    return (
      <circle
        key={index}
        {...(lanes.length > 1 ? hooks.slot('dot', { series: index }) : {})}
        cx={lane.x.map(x)}
        cy={lane.y.map(sample.y)}
        r={3}
      />
    );
  });
}

/** Each mark is drawn once per plot, with a dot on every channel the plot draws. */
export function MovableChartMarks({
  draggedMark,
  selection,
  marks,
  view,
  lanes,
}: {
  selection: ChartPlacement['selection'];
  draggedMark: string | undefined;
  marks: readonly MovableMark[];
  view: NumericViewport;
  lanes: readonly DrawnChannel[];
}) {
  const strings = useText(commonStrings, fieldStrings);
  const bottom = lanes[0]?.y.range[0] ?? 0;
  const handoverRef = useMarkHandover();
  return (
    <>
      {marks
        .filter((m) => m.x >= view.axis.domain[0] && m.x <= view.axis.domain[1])
        .map((m) => {
          const x = view.axis.map(m.x);
          return (
            <g
              key={m.id}
              ref={handoverRef}
              {...hooks.slot(m.kind, {
                dragging: draggedMark === m.id,
                highlighted:
                  selection.current === m.id ||
                  (selection.current === 'delta' && pairKeys.has(m.id)),
                'mark-id': m.id,
                coordinate: m.x,
                tone: m.tone,
              })}
              {...sliderMarkProps(selection, {
                row: m.id,
                axis: view.axis,
                mark: { ...m, value: m.x },
              })}
              aria-label={m.label}
              aria-valuetext={strings.itemList(
                [view.writeX(m.x), ...describeReadings(lanes, m.x)],
                'unit',
              )}
            >
              <rect x={x - 8} y={0} width={16} height={bottom} fill="transparent" />
              <line x1={x} x2={x} y1={10} y2={bottom} />
              <MarkDots lanes={lanes} x={m.x} />
              <text x={x} y={9} textAnchor="middle">
                {m.label}
              </text>
            </g>
          );
        })}
    </>
  );
}
