'use client';

import { type RefObject, useLayoutEffect } from 'react';
import type { Orientation } from '../../core/props.js';
import { useScrollStripOverflow } from '../../utils/use-scroll-strip-overflow.js';
import { dockPanelHooks as hooks } from './dock-panel-hooks.js';

/**
 * Decorative fades over each edge of a scrolling list that hides content there. They measure the
 * list once a frame as it scrolls, resizes or changes, only while they are drawn; the list's owner
 * takes the wheel.
 */
export function DockPanelFades({
  listRef,
  orientation,
}: {
  listRef: RefObject<HTMLElement | null>;
  orientation: Orientation;
}) {
  const { overflow, syncOverflow } = useScrollStripOverflow(listRef, { orientation, wheel: false });
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    list.addEventListener('scroll', syncOverflow, { passive: true });
    return () => list.removeEventListener('scroll', syncOverflow);
  }, [listRef, syncOverflow]);
  return (
    <>
      <span
        {...hooks.slot('fade', { edge: 'start', orientation })}
        hidden={!overflow.start}
        aria-hidden="true"
      />
      <span
        {...hooks.slot('fade', { edge: 'end', orientation })}
        hidden={!overflow.end}
        aria-hidden="true"
      />
    </>
  );
}
