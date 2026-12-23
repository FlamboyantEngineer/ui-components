'use client';

import { useEffect, useState } from 'react';

/**
 * The container's scroll position, read again at most once a frame as it scrolls, and whenever
 * the measurements change.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- any value serves as the identity whose change resets the state.
export function useScrollTop(container: HTMLElement | null, measured: unknown): number {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const view = container?.ownerDocument.defaultView;
    if (!container || !view) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      setTop(container.scrollTop);
    };
    const onScroll = () => {
      if (frame === 0) frame = view.requestAnimationFrame(read);
    };
    read();
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
      if (frame !== 0) view.cancelAnimationFrame(frame);
    };
  }, [container, measured]);
  return top;
}
