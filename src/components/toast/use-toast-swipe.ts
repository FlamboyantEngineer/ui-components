'use client';

// Swiping a toast away: the pointer drags it along one direction, and a release past the threshold
// dismisses it.

import { useState } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import { type ElementScale, measureScale } from '../../utils/element-scale.js';
import type { OverlaySide } from '../../utils/overlay-position.js';
import { capturePointer } from '../../utils/pointer-drag.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';

interface ToastSwipeOptions {
  direction: OverlaySide;
  /** Pixels a release must pass to dismiss. */
  threshold: number;
  onDismiss: () => void;
}

/** Pixels a pointer moves before the drag counts as a swipe rather than a press. */
const swipeSlop = 8;

/** The pointer's travel toward `direction`, in pixels; negative when it moves the other way. */
function toTravel(direction: OverlaySide, deltaX: number, deltaY: number): number {
  if (direction === 'right') return deltaX;
  if (direction === 'left') return -deltaX;
  return direction === 'bottom' ? deltaY : -deltaY;
}

/** The travel from the swipe's start toward `direction`, in the toast's own layout pixels. */
function readTravel(
  direction: OverlaySide,
  event: { clientX: number; clientY: number },
  start: { x: number; y: number; scale: ElementScale },
): number {
  const { scale } = start;
  return toTravel(
    direction,
    (event.clientX - start.x) / scale.x,
    (event.clientY - start.y) / scale.y,
  );
}

/**
 * Clears a text selection that touches the toast: a press on text that a drag across the swipe's
 * axis left selected would start a native drag and drop, which takes the pointer from the swipe.
 */
function clearSelectionIn(element: HTMLElement) {
  const selection = element.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed) return;
  for (let index = 0; index < selection.rangeCount; index += 1) {
    if (selection.getRangeAt(index).intersectsNode(element)) {
      selection.removeAllRanges();
      return;
    }
  }
}

const cancelClick = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/** Swallows the click that follows a swipe, so ending a swipe on a button does not press it. */
function swallowNextClick(element: HTMLElement) {
  element.addEventListener('click', cancelClick, { capture: true, once: true });
  // The click, if any, follows the pointer release in the same task.
  setTimeout(() => element.removeEventListener('click', cancelClick, { capture: true }));
}

/**
 * Pointer handlers that drag a toast toward `direction`. While dragging it is swiping and its
 * travel is published as `--ui-toast-swipe-x` or `--ui-toast-swipe-y`; a release past `threshold`
 * dismisses it and keeps the travel for its exit, a shorter one returns it to rest.
 */
export function useToastSwipe({ direction, threshold, onDismiss }: ToastSwipeOptions) {
  const [travel, setTravel] = useState(0);
  const [isSwiping, setSwiping] = useState(false);
  const swipeProps = usePointerDrag<
    HTMLElement,
    { x: number; y: number; scale: ElementScale; isSwiping: boolean }
  >({
    capture: false,
    onStart: (event) => {
      clearSelectionIn(event.currentTarget);
      return {
        x: event.clientX,
        y: event.clientY,
        scale: measureScale(event.currentTarget),
        isSwiping: false,
      };
    },
    onMove: (event, current) => {
      const distance = readTravel(direction, event, current);
      if (!current.isSwiping && Math.abs(distance) < swipeSlop) return;
      if (!current.isSwiping) {
        current.isSwiping = true;
        capturePointer(event);
        // A text selection left by the drag would turn the next drag into a native drag and drop.
        event.currentTarget.ownerDocument.getSelection()?.removeAllRanges();
        setSwiping(true);
      }
      setTravel(Math.max(0, distance));
    },
    onEnd: (event, current, isCancelled) => {
      if (!current.isSwiping) return;
      setSwiping(false);
      swallowNextClick(event.currentTarget);
      const distance = readTravel(direction, event, current);
      if (!isCancelled && distance >= threshold) onDismiss();
      else setTravel(0);
    },
  });

  const isHorizontal = direction === 'left' || direction === 'right';
  const signed = direction === 'left' || direction === 'top' ? -travel : travel;
  const style =
    travel === 0 ? {} : measuredProperty(isHorizontal ? 'toast-swipe-x' : 'toast-swipe-y', signed);
  return { swipeProps, isSwiping, style };
}
