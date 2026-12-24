'use client';

import { type RefObject, useEffect } from 'react';
import { useLatest } from './use-latest.js';
import { toWheelPixels } from './wheel-scroll.js';

/** The vertical wheel travel, in pixels, of one step: one mouse wheel notch or less. */
const pixelsPerStep = 50;

/**
 * Whether a wheel event is a browser zoom gesture: the wheel with Ctrl or Meta held, which a
 * trackpad pinch also reports as Ctrl and the wheel.
 */
export function isZoomWheel(event: Pick<WheelEvent, 'ctrlKey' | 'metaKey'>): boolean {
  return event.ctrlKey || event.metaKey;
}

/**
 * Adds up vertical wheel travel, in pixels, into steps: each call returns `1` once the travel rolled
 * up (away from the reader) reaches one step, `-1` once the travel down does, and `null` until then.
 * A change of direction starts a new step, and one call steps once at most, so a fast notch is still
 * one step. A wheel that counts in lines or pages (`deltaMode` 1 or 2, as Firefox reports a mouse
 * wheel) steps once per event, whatever its pixels add up to.
 */
export function createWheelStepCounter(): (deltaY: number, deltaMode?: number) => 1 | -1 | null {
  let travelled = 0;
  return (deltaY, deltaMode = 0) => {
    if (deltaY === 0) return null;
    if (deltaMode !== 0) {
      travelled = 0;
      return deltaY < 0 ? 1 : -1;
    }
    if (Math.sign(travelled) !== Math.sign(deltaY)) travelled = 0;
    travelled += deltaY;
    if (Math.abs(travelled) < pixelsPerStep && Math.abs(deltaY) < pixelsPerStep) return null;
    travelled = 0;
    return deltaY < 0 ? 1 : -1;
  };
}

interface WheelStepOptions {
  /**
   * The vertical travel of an event to count, in pixels. With `null` the event stays the browser's;
   * with `0` it is kept from the browser and steps nothing.
   */
  readTravel: (event: WheelEvent, pixels: { x: number; y: number }) => number | null;
  /** One step in (`1`, rolled away from the reader) or out (`-1`). */
  onStep: (direction: 1 | -1, event: WheelEvent) => void;
  /** Listens in the capture phase, before the element's own content. */
  capture?: boolean;
}

/**
 * Steps on the wheel over `element` (`createWheelStepCounter`), keeping the events it counts from
 * the browser, and returns the function that stops it. React registers wheel listeners as passive,
 * so only a native listener can prevent the browser's own scrolling and page zoom.
 */
export function listenWheelSteps(
  element: HTMLElement,
  { readTravel, onStep, capture = false }: WheelStepOptions,
): () => void {
  const count = createWheelStepCounter();
  const onWheel = (event: WheelEvent) => {
    const pixels = toWheelPixels(event, { width: element.clientWidth, height: 400 });
    const travel = readTravel(event, pixels);
    if (travel === null) return;
    event.preventDefault();
    const direction = count(travel, event.deltaMode);
    if (direction !== null) onStep(direction, event);
  };
  element.addEventListener('wheel', onWheel, { capture, passive: false });
  return () => element.removeEventListener('wheel', onWheel, { capture });
}

/**
 * The vertical wheel over `target` steps a value: `onStep(1)` for each notch rolled up (away from
 * the reader) and `onStep(-1)` for each notch down, a trackpad's smaller deltas adding up to a step.
 * While it steps, the wheel does not scroll the page. A zoom gesture, a mostly horizontal wheel and
 * a disabled target are left to the browser; a sideways wheel with Shift held, as some platforms
 * report a Shift-modified mouse wheel, steps. The listener runs in the capture phase, so it owns the
 * wheel over the target's own inputs too.
 */
export function useWheelSteps(
  target: RefObject<HTMLElement | null>,
  onStep: (direction: 1 | -1, event: WheelEvent) => void,
  isDisabled = false,
): void {
  const step = useLatest(onStep);
  useEffect(() => {
    const element = target.current;
    if (!element || isDisabled) return;
    return listenWheelSteps(element, {
      capture: true,
      readTravel: (event, pixels) => {
        if (isZoomWheel(event)) return null;
        // Shift turns a mouse wheel sideways on some platforms: it still steps.
        const delta = event.shiftKey && pixels.y === 0 ? { x: 0, y: pixels.x } : pixels;
        if (Math.abs(delta.y) <= Math.abs(delta.x)) return null;
        event.stopPropagation();
        return delta.y;
      },
      onStep: (direction, event) => step.current(direction, event),
    });
  }, [target, isDisabled, step]);
}
