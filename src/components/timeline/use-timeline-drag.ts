'use client';

import { type PointerEvent, useRef, useState } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import { isElement } from '../../utils/is-element.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import {
  type ItemDays,
  type ReadItem,
  resolveDragChange,
  type TimelineDragEdge,
  type TimelineRange,
} from './timeline-geometry.js';
import { timelineHooks as hooks } from './timeline-hooks.js';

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
  /** Where the pointer is now. */
  pointerX: number;
  /** The chart's scrolling box, whose scrolled distance counts as travel. */
  viewport: Element | null;
  originScroll: number;
  /** Stops following the chart's scrolling. */
  unlisten: () => void;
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

/** Shows the days of the pointer's travel, and of the chart's scrolling under it, as the draft. */
function follow(
  active: Drag,
  { dayWidth, isRtl, onDraft }: Pick<TimelineDragOptions, 'dayWidth' | 'isRtl' | 'onDraft'>,
) {
  if (!active.hasMoved) return;
  const scrolled = (active.viewport?.scrollLeft ?? 0) - active.originScroll;
  const travel = (active.pointerX - active.originX) / active.scale + scrolled;
  // Later days lie to the left of a right-to-left axis.
  const days = Math.round((travel * (isRtl ? -1 : 1)) / dayWidth);
  if (days === active.days) return;
  active.days = days;
  const change = resolveDraft(active);
  if (change?.start === active.change?.start && change?.end === active.change?.end) return;
  active.change = change;
  onDraft(change);
}

/** The drag of a press, which follows the chart as the wheel scrolls it under a resting pointer. */
function startDrag(
  event: PointerEvent<HTMLElement>,
  grabbed: Pick<Drag, 'edge' | 'origin' | 'bounds'>,
  onScroll: (drag: Drag) => void,
): Drag {
  const chart = event.currentTarget.closest('.ui-timeline') ?? event.currentTarget;
  const viewport = event.currentTarget.closest(`.${hooks.slotClass('viewport')}`);
  const scroll = () => onScroll(drag);
  const drag: Drag = {
    ...grabbed,
    scale: measureScale(chart).x,
    originX: event.clientX,
    pointerX: event.clientX,
    viewport,
    originScroll: viewport?.scrollLeft ?? 0,
    unlisten: () => viewport?.removeEventListener('scroll', scroll),
    days: 0,
    hasMoved: false,
    change: null,
  };
  viewport?.addEventListener('scroll', scroll);
  return drag;
}

/**
 * Moves an item, or one end of a bar, by whole days under a captured pointer once the pointer has
 * travelled past the drag threshold. The days follow the pointer, and the chart scrolling under it,
 * as a draft and are committed when the pointer is released; a drag cancelled, as by Escape, or a
 * press that never became one, commits nothing.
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
  const sourceDays = [source?.kind, source?.start, source?.end];
  const rangeDays = [bounds?.start, bounds?.end];
  const latest = useLatest({ dayWidth, isRtl, onDraft });
  const move = (event: PointerEvent<HTMLElement>, active: Drag) => {
    active.pointerX = event.clientX;
    // A press becomes a drag only past the threshold, so a click with a little jitter never
    // edits, even at scales where one pixel is most of a day.
    if (!active.hasMoved && Math.abs(active.pointerX - active.originX) >= dragThreshold) {
      active.hasMoved = true;
      moved.current = true;
      setDragging(true);
    }
    follow(active, { dayWidth, isRtl, onDraft });
  };
  const handlers = usePointerDrag<HTMLElement, Drag>({
    isDisabled: !canMove && !canResize,
    // The draft uses the original dates, geometry and bounds. Replacing any of them ends the drag.
    resetKey: [...sourceDays, ...rangeDays, dayWidth, isRtl, canMove, canResize].join('|'),
    // An item that leaves the chart mid-drag (a switch to the table, a collapsed group, a removed row)
    // drops its draft, so the chart comes back to the source dates.
    cancelsOnUnmount: true,
    cancelsOnEscape: () => isDragging,
    onCancel: (active) => {
      active.unlisten();
      setDragging(false);
      onDraft(null);
    },
    onStart: (event) => {
      const edge = readEdge(event.target, read.kind);
      if (!canDrag(edge, { canMove, canResize })) return null;
      return startDrag(event, { edge, origin: read, bounds }, (drag) =>
        follow(drag, latest.current),
      );
    },
    onMove: move,
    onEnd: (event, active, isCancelled) => {
      active.unlisten();
      if (!isCancelled) move(event, active);
      setDragging(false);
      if (!isCancelled && active.change) onCommit(active.change);
      onDraft(null);
    },
  });

  return {
    isDragging,
    /** Whether the last pointer press dragged, so its click does not select; reading resets it. */
    consumeDrag: () => {
      const hasMoved = moved.current;
      moved.current = false;
      return hasMoved;
    },
    handlers: {
      ...handlers,
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button === 0 && event.isPrimary !== false) moved.current = false;
        handlers.onPointerDown(event);
      },
    },
  };
}
