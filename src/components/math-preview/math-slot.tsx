'use client';

import { type ReactNode, useRef } from 'react';
import { useScrollOverflow } from '../../utils/use-scroll-overflow.js';
import { mathPreviewHooks as hooks } from './math-preview-hooks.js';

/**
 * The typeset math. Math wider than its box scrolls inside it (in the reference sheet), so while it
 * does the box takes keyboard focus and publishes `data-overflowing`: the reader can scroll it with
 * the arrow keys.
 */
export function MathSlot({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const isOverflowing = useScrollOverflow(ref, 'horizontal');
  return (
    <span
      ref={ref}
      {...hooks.slot('math', { overflowing: isOverflowing })}
      tabIndex={isOverflowing ? 0 : undefined}
    >
      {children}
    </span>
  );
}
