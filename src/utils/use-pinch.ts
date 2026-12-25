'use client';

import { useEffect } from 'react';
import { cancelPointer } from './pointer-drag.js';
import { useLatest } from './use-latest.js';

/** One step of two fingers on a surface. */
interface PinchStep {
  /** How far apart the fingers are now, over how far they were at the last step. */
  factor: number;
  /** The middle between the fingers at the last step, in client pixels. */
  from: { x: number; y: number };
  /** The middle between them now. */
  to: { x: number; y: number };
}

interface Finger {
  x: number;
  y: number;
  target: EventTarget | null;
  pointerType: string;
}

/** The middle and the distance of the two fingers down, or `null` with one or none. */
function readSpan(fingers: ReadonlyMap<number, Finger>) {
  const [a, b] = fingers.values();
  if (!a || !b) return null;
  return {
    middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    // Fingers on one point would divide by nothing.
    distance: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
  };
}

/**
 * Reports each step of two fingers moving on `element`, which must keep touches from the browser
 * (`touch-action: none`). The second finger ends what the first had begun, as cancelled, wherever
 * in the element it began; once either lifts, the other does nothing until it is lifted too.
 */
export function usePinch(element: HTMLElement | null, onPinch: (step: PinchStep) => void): void {
  const latest = useLatest(onPinch);
  useEffect(() => {
    if (!element) return undefined;
    const fingers = new Map<number, Finger>();
    let isHandingOver = false;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      // The first finger of a touch: any still held here lifted out of sight.
      if (event.isPrimary) fingers.clear();
      if (fingers.size === 2) return;
      const { clientX: x, clientY: y, target, pointerType } = event;
      const [first] = fingers;
      fingers.set(event.pointerId, { x, y, target, pointerType });
      if (!first) return;
      const [pointerId, finger] = first;
      isHandingOver = true;
      if (finger.target) cancelPointer(finger.target, { ...finger, pointerId });
      isHandingOver = false;
      // Both report here from now on, also once they slide off what they landed on.
      for (const id of fingers.keys()) element.setPointerCapture?.(id);
    };
    const onMove = (event: PointerEvent) => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      const before = readSpan(fingers);
      finger.x = event.clientX;
      finger.y = event.clientY;
      const now = readSpan(fingers);
      if (!before || !now) return;
      const factor = now.distance / before.distance;
      latest.current({ factor, from: before.middle, to: now.middle });
    };
    const onEnd = (event: PointerEvent) => {
      // The cancellation sent above comes by here; its finger is still down.
      if (!isHandingOver) fingers.delete(event.pointerId);
    };
    element.addEventListener('pointerdown', onDown, true);
    element.addEventListener('pointermove', onMove, true);
    element.addEventListener('pointerup', onEnd, true);
    element.addEventListener('pointercancel', onEnd, true);
    return () => {
      element.removeEventListener('pointerdown', onDown, true);
      element.removeEventListener('pointermove', onMove, true);
      element.removeEventListener('pointerup', onEnd, true);
      element.removeEventListener('pointercancel', onEnd, true);
    };
  }, [element, latest]);
}
