'use client';

import { type PointerEvent, useState } from 'react';
import { isElement } from '../../utils/is-element.js';
import { capturePointer, swallowNextClick } from '../../utils/pointer-drag.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';

/** The distance in pixels a pointer travels before the carousel reads its direction. */
const swipeSlop = 10;

/** The distance a swipe must travel to change slides: this many pixels or a fifth of the viewport. */
const swipeDistance = 48;

interface CarouselSwipeOptions {
  isEnabled: boolean;
  /** Reading direction, which turns a leftward swipe into "next" or "previous". */
  direction: 'ltr' | 'rtl';
  /** Moves one step in reading order. */
  onStep: (delta: -1 | 1) => void;
}

/** Content a swipe never starts on: controls, editable text and anything draggable of its own. */
const ownGestureSelector = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[draggable="true"]',
  '[role="button"]',
  '[role="slider"]',
  '[role="scrollbar"]',
  '[role="textbox"]',
  '[data-carousel-no-swipe]',
].join(',');

/** The travel that makes a swipe: the fixed distance, or a fifth of a narrower viewport. */
function findSwipeDistance(viewport: HTMLElement): number {
  return Math.min(swipeDistance, viewport.clientWidth / 5 || swipeDistance);
}

/** The step in reading order a swipe makes: toward the start of the reading direction goes back. */
function findStep(dx: number, direction: 'ltr' | 'rtl'): -1 | 1 {
  return dx > 0 === (direction === 'ltr') ? -1 : 1;
}

function startsOwnGesture(target: EventTarget | null, viewport: Element): boolean {
  const owner = isElement(target) ? target.closest(ownGestureSelector) : null;
  return owner !== null && viewport.contains(owner);
}

/** Where a press started, and which way it went once past the slop. */
interface SwipeStart {
  x: number;
  y: number;
  axis: 'horizontal' | 'vertical' | null;
}

/**
 * Swipe navigation for a carousel's viewport: a touch, pen or mouse drag that travels mostly across
 * the slides and far enough moves one step, a leftward drag moving on in left-to-right reading.
 * Drags along the page stay the page's scroll, a second finger (a pinch) and a cancelled or lost
 * pointer abandon the drag, and a drag that starts on a control, editable text or draggable content
 * stays theirs. While dragging, the offset is measured for the stylesheet.
 */
export function useCarouselSwipe({ isEnabled, direction, onStep }: CarouselSwipeOptions) {
  const [offset, setOffset] = useState<number | null>(null);
  const [abandoned, setAbandoned] = useState(0);
  const abandon = () => setAbandoned((count) => count + 1);
  const drag = usePointerDrag<HTMLElement, SwipeStart>({
    capture: false,
    isDisabled: !isEnabled,
    resetKey: abandoned,
    onStart: (event) =>
      startsOwnGesture(event.target, event.currentTarget)
        ? null
        : { x: event.clientX, y: event.clientY, axis: null },
    onMove: (event, start) => {
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (start.axis === null) {
        if (Math.hypot(dx, dy) < swipeSlop) return;
        start.axis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
        if (start.axis === 'horizontal') capturePointer(event);
        else abandon();
      }
      if (start.axis === 'vertical') return;
      // A horizontal drag is the carousel's, not a text selection.
      event.preventDefault();
      setOffset(dx);
    },
    onEnd: (event, start, isCancelled) => {
      setOffset(null);
      if (isCancelled || start.axis !== 'horizontal') return;
      // A drag across the slides is no click on what it started over, whether or not it moved.
      swallowNextClick(event.currentTarget);
      const dx = event.clientX - start.x;
      if (Math.abs(dx) >= findSwipeDistance(event.currentTarget)) onStep(findStep(dx, direction));
    },
    onCancel: () => setOffset(null),
  });
  const handlers = {
    ...drag,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.isPrimary === false) abandon();
      drag.onPointerDown(event);
    },
    // A touch's implicit capture on what it started over passes to the viewport; only the
    // viewport's own loss of the capture abandons the swipe.
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
      if (event.target === event.currentTarget) drag.onLostPointerCapture(event);
    },
  };
  return {
    isEnabled,
    isSwiping: isEnabled && offset !== null,
    offset: isEnabled ? offset : null,
    handlers: isEnabled ? handlers : {},
  };
}
