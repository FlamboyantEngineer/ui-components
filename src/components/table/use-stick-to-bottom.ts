'use client';

import { type RefObject, useEffect } from 'react';
import { observeSizes } from '../../utils/observe-changes.js';

/** How far from the end, in the area's pixels, still counts as at the end: rounding of scaled offsets. */
const endSlack = 2;

function isAtEnd(scroller: HTMLElement): boolean {
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= endSlack;
}

/**
 * Keeps the table's last row in view while the reader is at the end (UIC-TABLE-7.7): the area starts
 * at its end, and whenever the rows or the area change size it scrolls to the end again, as long as
 * the reader's last scroll left it there. Scrolling up stops following; scrolling back to the end
 * follows again. Changing `mode` mounts the area afresh, which starts following again.
 */
export function useStickToBottom(
  scrollRef: RefObject<HTMLElement | null>,
  isOn: boolean,
  mode: string,
) {
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!isOn || !scroller) return undefined;
    let follows = true;
    const follow = () => {
      if (follows) scroller.scrollTop = scroller.scrollHeight;
    };
    const onScroll = () => {
      follows = isAtEnd(scroller);
    };
    follow();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const stop = observeSizes([scroller, ...scroller.children], follow);
    return () => {
      stop();
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [scrollRef, isOn, mode]);
}
