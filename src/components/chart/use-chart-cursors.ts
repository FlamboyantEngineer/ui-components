'use client';

import { useControllableState } from '../../core/controllable-state.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { DrawnChannel } from './linked-model.js';

/**
 * A movable measurement cursor at `value` in x source units. Its `id` is stable across insertions
 * and deletions; the cursors with ids `A` and `B` are the pair the readings measure between.
 */
export interface LinkedChartCursor {
  id: Key;
  /** Editable display name. Defaults to the id as text. */
  label?: string | undefined;
  value: number;
  /** A host-owned cursor, such as a measurement origin: the reader moves it but cannot rename or delete it. */
  isPermanent?: boolean | undefined;
}

export interface ChartCursorProps {
  /** The cursors, controlled. Defaults to `A` and `B` at the ends of the capture. */
  cursors?: readonly LinkedChartCursor[] | undefined;
  /** The cursors at first, uncontrolled. */
  defaultCursors?: readonly LinkedChartCursor[] | undefined;
  /** Called with every cursor after the reader moves, adds, renames or deletes one. */
  onCursorsChange?: ((cursors: readonly LinkedChartCursor[]) => void) | undefined;
}

/** The selection key of a cursor, apart from markers and every other mark. */
export function cursorKey(id: Key): string {
  return 'cursor:' + toKeyIdentity(id);
}

/** A cursor's display name: its label, else its id as text. */
export function cursorLabel(cursor: LinkedChartCursor): string {
  return cursor.label ?? String(cursor.id);
}

function nextId(cursors: readonly LinkedChartCursor[]) {
  const used = new Set(cursors.flatMap((c) => [String(c.id), cursorLabel(c)]));
  for (let index = 1; ; index++) {
    let name = '';
    for (let n = index; n > 0; n = Math.floor((n - 1) / 26))
      name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    if (!used.has(name)) return name;
  }
}

function atPosition(
  id: 'A' | 'B',
  value: number,
  cursors: readonly LinkedChartCursor[],
): LinkedChartCursor {
  const saved = cursors.find((c) => c.id === id);
  if (saved) return { ...saved, value };
  // Another cursor already reads as `A` or `B`: the new one keeps the id under a free label.
  return cursors.some((c) => c.label === id)
    ? { id, value, label: nextId(cursors) }
    : { id, value };
}

export function useChartCursors(
  props: ChartCursorProps,
  model: { extent: ScaleInterval; lanes: DrawnChannel[] },
  selectCursor: (id: Key) => void,
) {
  const s = useText(contentStrings, dashboardStrings);
  const [stored, setStored] = useControllableState(props.cursors, props.defaultCursors, (next) => {
    if (next) props.onCursorsChange?.(next);
  });
  const cursors: readonly LinkedChartCursor[] = stored ?? [
    { id: 'A', value: model.extent[0] },
    { id: 'B', value: model.extent[1] },
  ];
  const a = cursors.find((c) => c.id === 'A');
  const b = cursors.find((c) => c.id === 'B');
  const pair: ScaleInterval = [a?.value ?? model.extent[0], b?.value ?? model.extent[1]];
  return {
    cursors,
    pair,
    hasPair: Boolean(a && b),
    differenceLabel: (b ? cursorLabel(b) : 'B') + ' − ' + (a ? cursorLabel(a) : 'A'),
    /** Places the A and B cursors, adding either that is missing. */
    setPair: (next: ScaleInterval) => {
      if (!next.every(Number.isFinite)) return;
      const first = atPosition('A', next[0], cursors);
      setStored([
        first,
        atPosition('B', next[1], [...cursors, first]),
        ...cursors.filter((c) => c.id !== 'A' && c.id !== 'B'),
      ]);
    },
    moveCursor: (id: Key, value: number) => {
      selectCursor(id);
      if (Number.isFinite(value) && cursors.some((c) => c.id === id && c.value !== value))
        setStored(cursors.map((c) => (c.id === id ? { ...c, value } : c)));
    },
    renameCursor: (id: Key, input: string) => {
      const label = input.trim();
      if (!label || cursors.some((c) => c.id !== id && cursorLabel(c) === label))
        throw new Error(s.chartCursorNameError);
      setStored(cursors.map((c) => (c.id === id ? { ...c, label } : c)));
    },
    insertCursor: (value: number) => {
      const id = nextId(cursors);
      setStored([...cursors, { id, value }]);
      selectCursor(id);
    },
    deleteCursor: (id: Key) => setStored(cursors.filter((c) => c.id !== id || c.isPermanent)),
  };
}
