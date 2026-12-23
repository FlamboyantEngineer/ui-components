'use client';

import { type ReactNode, useEffect } from 'react';
import { PopoverContext, useSlottedContext } from '../../primitives/index.js';
import { capturePointer, releasePointer } from '../../utils/pointer-drag.js';

/** Keep a popup that overlaps its trigger from receiving the opening mouse release. */
function captureOpeningPress(trigger: Element) {
  let pointer: number | undefined;
  let bounds: DOMRect;
  // Follows the press under way; a trigger at rest listens for its start alone.
  let following: AbortController | undefined;
  const release = () => {
    // First, so the lost capture the release causes finds nothing to end.
    following?.abort();
    if (pointer !== undefined) releasePointer(trigger, pointer);
    pointer = undefined;
  };
  const move = (event: Event) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- these listeners are added only for pointer events (see the addEventListener calls in this function).
    const press = event as PointerEvent;
    if (
      press.pointerId === pointer &&
      (press.clientX < bounds.left ||
        press.clientX > bounds.right ||
        press.clientY < bounds.top ||
        press.clientY > bounds.bottom)
    )
      release();
  };
  const end = (event: Event) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- these listeners are added only for pointer events (see the addEventListener calls in this function).
    if ((event as PointerEvent).pointerId === pointer) release();
  };
  const down = (event: Event) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- these listeners are added only for pointer events (see the addEventListener calls in this function).
    const press = event as PointerEvent;
    if (
      press.button !== 0 ||
      press.pointerType !== 'mouse' ||
      trigger.getAttribute('aria-expanded') !== 'false'
    )
      return;
    release();
    pointer = press.pointerId;
    bounds = trigger.getBoundingClientRect();
    following = new AbortController();
    const { signal } = following;
    trigger.addEventListener('pointermove', move, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      trigger.addEventListener(type, end, { signal });
    // React Aria releases capture during pointerdown, before this microtask runs.
    queueMicrotask(() => {
      if (pointer === press.pointerId)
        capturePointer({ currentTarget: trigger, pointerId: pointer });
    });
  };
  trigger.addEventListener('pointerdown', down);
  return () => {
    release();
    trigger.removeEventListener('pointerdown', down);
  };
}

/** Reads the trigger ref supplied by React Aria without adding a wrapper element. */
export function MenuTriggerPress({ children }: { children: ReactNode }) {
  const triggerRef = useSlottedContext(PopoverContext)?.triggerRef;
  useEffect(() => {
    const trigger = triggerRef?.current;
    return trigger ? captureOpeningPress(trigger) : undefined;
  }, [triggerRef]);
  return children;
}
