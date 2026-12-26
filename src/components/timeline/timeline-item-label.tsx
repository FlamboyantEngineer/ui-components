'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { timelineHooks as hooks } from './timeline-hooks.js';
import type { PlacedItem } from './timeline-layout.js';

/**
 * An item's visible label. A milestone's stands after its diamond, or before it where the range ends
 * too soon after the diamond to show the label and there is room before it.
 */
export function TimelineItemLabel({ placed }: { placed: PlacedItem }) {
  const { item, read, left } = placed;
  const { label } = item;
  const isMilestone = read.kind === 'milestone';
  const ref = useRef<HTMLSpanElement>(null);
  const [isBefore, setBefore] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    const button = element?.closest('button');
    const row = button?.parentElement;
    if (!isMilestone || !element || !button || !row?.clientWidth) return;
    const needed = element.offsetWidth + button.offsetWidth;
    setBefore(left + needed > row.clientWidth && needed <= left);
  }, [isMilestone, label, left]);
  return (
    <span
      {...hooks.slot('item-label', { side: isMilestone && isBefore ? 'start' : undefined })}
      ref={ref}
    >
      {label}
    </span>
  );
}
