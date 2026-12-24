'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import { autoUpdateOverlay } from '../../utils/overlay-auto-update.js';
import { isBoxInView } from './box-in-view.js';

interface TargetInViewOptions {
  isOpen: boolean;
  triggerRef: RefObject<Element | null>;
  getTargetRect: (() => DOMRect | null) | undefined;
  targetKey: string;
}

/**
 * Whether the toolbar's target can be seen: its box (the trigger's own without `getTargetRect`)
 * meets the viewport and every scroller around the trigger. Measured as the toolbar opens, when
 * `targetKey` changes, and once a frame while anything scrolls, the window resizes or the trigger
 * changes size. A target box of null keeps the last answer.
 */
export function useTargetInView({
  isOpen,
  triggerRef,
  getTargetRect,
  targetKey,
}: TargetInViewOptions): boolean {
  const [inView, setInView] = useState(true);
  const readTarget = useRef(getTargetRect);
  useEffect(() => {
    readTarget.current = getTargetRect;
  }, [getTargetRect]);
  useEffect(() => {
    const trigger = triggerRef.current;
    if (!isOpen || !trigger) return undefined;
    return autoUpdateOverlay({
      anchor: trigger,
      update: () => {
        const box = readTarget.current ? readTarget.current() : trigger.getBoundingClientRect();
        if (box) setInView(isBoxInView(trigger, box));
      },
    });
  }, [isOpen, triggerRef, targetKey]);
  return inView;
}
