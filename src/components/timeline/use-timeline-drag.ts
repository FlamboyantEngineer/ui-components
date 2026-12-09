'use client';

import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import { isElement } from '../../utils/is-element.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import {
  type ItemDays,
  type ReadItem,
  resolveDragChange,
  type TimelineDragEdge,
  type TimelineRange,
} from './timeline-geometry.js';

interface TimelineDragOptions {
  read: ReadItem;
  /** The item's own days as the host gives them, without a draft; `null` when they are unreadable. */
  source: ReadItem | null;
  dayWidth: number;
  /** The axis runs right to left, so a drag to the left moves later. */
  isRtl: boolean;
  /** Whether a drag may move the item, and whether it may resize a bar from its handles. */
  canMove: boolean;
  canResize: boolean;
  /** The change a drag in progress shows, or `null` when it ends. */
  onDraft: (change: ItemDays | null) => void;
  /** The change a finished drag asks for. */
  onCommit: (change: ItemDays) => void;
  /** The host's range, which the item keeps a day in, if it gives one. */
  bounds: TimelineRange | undefined;
}

interface Drag {
  /** Viewport pixels per chart pixel, so pointer travel counts days at any ancestor scale. */
  scale: number;
  originX: number;
  edge: TimelineDragEdge;
  origin: ReadItem;
  days: number;
  /** Whether the pointer has travelled past the threshold, so the press is a drag. */
  hasMoved: boolean;
  change: ItemDays | null;
  bounds: TimelineRange | undefined;
}

/** Pointer travel, in pixels, past which a press becomes a drag and does not select. */
const dragThreshold = 3;

function readEdge(target: EventTarget, kind: ReadItem['kind']): TimelineDragEdge {
  if (kind === 'milestone' || !isElement(target)) return 'move';
  const edge = target.closest('[data-edge]')?.getAttribute('data-edge');
  return edge === 'start' || edge === 'end' ? edge : 'move';
}

/** Whether what the press grabbed may be dragged: the body moves, a handle resizes. */
function canDrag(
  edge: TimelineDragEdge,
  options: Pick<TimelineDragOptions, 'canMove' | 'canResize'>,
) {
  return edge === 'move' ? options.canMove : options.canResize;
}

function resolveDraft({ origin, edge, days, bounds }: Drag): ItemDays | null {
  const next = resolveDragChange(origin, { edge, days, bounds });
  return next.start === origin.start && next.end === origin.end ? null : next;
}

/**
 * Shows a draft through `onDraft` and drops it when the item unmounts. The draft lives above this
 * item: when the item leaves the chart mid-drag (a switch to the table, a collapsed group, a removed
 * row), the pointer helper ends the gesture silently, so the item drops its own draft as it
 * unmounts and the chart comes back to the source dates.
 */
function useOwnedDraft(onDraft: TimelineDragOptions['onDraft']) {
  const owned = useRef<{ hasDraft: boolean; onDraft: TimelineDragOptions['onDraft'] }>({
    hasDraft: false,
    onDraft,
  });
  useLayoutEffect(() => {
    owned.current.onDraft = onDraft;
  });
  useLayoutEffect(() => {
    const current = owned.current;
    return () => {
      if (current.hasDraft) current.onDraft(null);
      current.hasDraft = false;
    };
  }, []);
  return (days: ItemDays | null) => {
    owned.current.hasDraft = days !== null;
    onDraft(days);
  };
}

/**
 * Moves an item, or one end of a bar, by whole days under a captured pointer once the pointer has
 * travelled past the drag threshold. The days follow the pointer as a draft and are committed when
 * the pointer is released; a cancelled drag, or a press that never became one, commits nothing.
 */
export function useTimelineDrag({
  read,
  source,
  dayWidth,
  isRtl,
  canMove,
  canResize,
  onDraft,
  onCommit,
  bounds,
}: TimelineDragOptions) {
  const moved = useRef(false);
  const [isDragging, setDragging] = useState(false);
  const showDraft = useOwnedDraft(onDraft);
  const move = (event: PointerEvent<HTMLElement>, active: Drag) => {
    // Later days lie to the left of a right-to-left axis.
    const travel = (event.clientX - active.originX) * (isRtl ? -1 : 1);
    // A press becomes a drag only past the threshold, so a click with a little jitter never
    // edits, even at scales where one pixel is most of a day.
    if (!active.hasMoved) {
      if (Math.abs(travel) < dragThreshold) return;
      active.hasMoved = true;
      moved.current = true;
      setDragging(true);
    }
    const days = Math.round(travel / (dayWidth * active.scale));
    if (days === active.days) return;
    active.days = days;
    const change = resolveDraft(active);
    if (change?.start === active.change?.start && change?.end === active.change?.end) return;
    active.change = change;
    showDraft(change);
  };
  const handlers = usePointerDrag<HTMLElement, Drag>({
    isDisabled: !canMove && !canResize,
    // A gesture belongs to the dates, kind and geometry it started from. When the host replaces
    // them mid-drag the gesture is given up, so its draft never overwrites the newer dates.
    resetKey: [source?.kind, source?.start, source?.end, dayWidth, isRtl, canMove, canResize].join(
      '|',
    ),
    onCancel: () => {
      setDragging(false);
      showDraft(null);
    },
    onStart: (event) => {
      const edge = readEdge(event.target, read.kind);
      if (!canDrag(edge, { canMove, canResize })) return null;
      moved.current = false;
      const chart = event.currentTarget.closest('.ui-timeline') ?? event.currentTarget;
      return {
        scale: measureScale(chart).x,
        originX: event.clientX,
        edge,
        origin: read,
        days: 0,
        hasMoved: false,
        change: null,
        bounds,
      };
    },
    onMove: move,
    onEnd: (event, active, isCancelled) => {
      if (!isCancelled) move(event, active);
      // No click follows a cancelled gesture or lost capture to consume the flag, and a stale one
      // would swallow the next Enter or Space on the item.
      if (event.type !== 'pointerup') moved.current = false;
      setDragging(false);
      if (!isCancelled && active.change) onCommit(active.change);
      showDraft(null);
    },
  });

  return {
    isDragging,
    /** Whether the last press dragged, so the click it ends does not select; reading resets it. */
    consumeDrag: () => {
      const hasMoved = moved.current;
      moved.current = false;
      return hasMoved;
    },
    handlers,
  };
}
