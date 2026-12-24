'use client';

// Rows that reorder by their drag handles: what the rows of one list share, one row's drag and drop,
// and the Alt+Arrow keys that move a row one place.

import { type HTMLAttributes, type KeyboardEvent, type RefObject, useMemo, useRef } from 'react';
import type { PressEvent } from '../core/events.js';
import type { Key } from '../core/props.js';
import { isComposingKey } from './is-composing-key.js';
import { isEditableTarget } from './is-editable-target.js';
import { isFromWithin } from './is-element.js';
import { dropBeside, type ItemMoveBeside } from './list-moves.js';
import { armElementDrag } from './pointer-drag.js';
import { useDragType } from './use-drag-type.js';
import { useItemDrag } from './use-item-drag.js';
import { useLatest } from './use-latest.js';
import { isMoveChord } from './use-reorder-drag-and-drop.js';

/** What the drag and drop of one list's rows shares. */
export interface RowReorder<K extends Key> {
  /** Unique to the list, so other lists and drop targets refuse its rows. */
  dragType: string;
  dragging: RefObject<K | null>;
  isDisabled: boolean;
  /** The move a drop of the dragged row on `targetKey` makes, among the rows last rendered. */
  resolveDrop: (targetKey: K) => ItemMoveBeside<K> | null;
  onMove: (move: ItemMoveBeside<K>) => void;
}

interface RowReorderOptions<K extends Key> {
  /** What the rows are, in the drag's media type. */
  dragKind: string;
  /** The rows' keys, in order. */
  keys: readonly K[];
  onMove: (move: ItemMoveBeside<K>) => void;
  isDisabled?: boolean | undefined;
}

interface RowDragOptions<K extends Key> {
  key: K;
  /** The text a dragged row carries to other drop targets. */
  textValue: string;
  /** `null` while the rows do not reorder. */
  reorder: RowReorder<K> | null;
  /** Holds this row alone in place. */
  isDisabled?: boolean | undefined;
}

/** One row's drag and drop: props for the row and its handle, and its states. */
interface RowDrag {
  ref: RefObject<HTMLLIElement | null>;
  /** Spread on the row: it drags and takes drops. */
  props: HTMLAttributes<HTMLElement>;
  /** Spread on the handle: a pointer press arms the drag, a keyboard press starts it. */
  handleProps: {
    onPressStart: (event: PressEvent) => void;
    onPress: (event: PressEvent) => void;
    /** The drag instructions React Aria gives the handle. */
    'aria-describedby': string | undefined;
  };
  isDragging: boolean;
  dropPosition: ItemMoveBeside<Key>['position'] | null;
}

const stepKeys = new Map<string, -1 | 1>([
  ['ArrowUp', -1],
  ['ArrowDown', 1],
]);

/** The shared part of a list's row reordering, the same object until the list turns on or off. */
export function useRowReorder<K extends Key>(options: RowReorderOptions<K>): RowReorder<K> {
  const { dragKind, isDisabled = false } = options;
  const latest = useLatest(options);
  const dragType = useDragType(dragKind);
  const dragging = useRef<K | null>(null);
  return useMemo(
    () => ({
      dragType,
      dragging,
      isDisabled,
      resolveDrop: (targetKey) => {
        const key = dragging.current;
        return key === null ? null : dropBeside(latest.current.keys, { key, targetKey });
      },
      onMove: (move) => latest.current.onMove(move),
    }),
    [dragType, isDisabled, latest],
  );
}

/**
 * One row's drag and drop: it drags from its handle, by pointer or by keyboard and screen reader
 * from the handle's press, and takes drops of the list's other rows. The row turns draggable only
 * while its handle is pressed, so a press or a text selection elsewhere in it never drags it.
 */
export function useRowDrag<K extends Key>(options: RowDragOptions<K>): RowDrag {
  const { key, textValue, reorder } = options;
  const ref = useRef<HTMLLIElement>(null);
  const { dragProps, startDrag, describedBy, isDragging, dropPosition } = useItemDrag({
    ref,
    key,
    textValue,
    dragType: reorder?.dragType ?? '',
    dragging: reorder?.dragging ?? null,
    isDisabled: !reorder || reorder.isDisabled || (options.isDisabled ?? false),
    resolveMove: () => reorder?.resolveDrop(key) ?? null,
    onMove: (move) => reorder?.onMove(move),
  });
  const { draggable: _draggable, ...rowProps } = dragProps;
  const arm = (event: PressEvent) => {
    if (event.pointerType === 'keyboard' || event.pointerType === 'virtual') return;
    if (ref.current) armElementDrag(ref.current);
  };
  return {
    ref,
    props: reorder ? rowProps : {},
    handleProps: { onPressStart: arm, onPress: startDrag, 'aria-describedby': describedBy },
    isDragging,
    dropPosition,
  };
}

/**
 * The step an Alt+ArrowUp (-1) or Alt+ArrowDown (1) pressed in a row asks for, or `undefined`. Keys
 * from an overlay the row opened reach it through React and are not its own; a text control keeps
 * the chord for its caret, and an input method for its candidates.
 */
export function readRowStep(event: KeyboardEvent<HTMLElement>): -1 | 1 | undefined {
  if (!isMoveChord(event) || !isFromWithin(event)) return undefined;
  if (isComposingKey(event.nativeEvent) || isEditableTarget(event.target)) return undefined;
  return stepKeys.get(event.key);
}
