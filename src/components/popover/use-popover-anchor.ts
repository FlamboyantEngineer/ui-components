'use client';

import type { RefObject } from 'react';
import { PopoverContext, useSlottedContext } from '../../primitives/index.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { useTargetElement } from '../../utils/use-target-element.js';

/**
 * React Aria tracks the ref's identity and only observes content resizes. Give placement a
 * ref per element and supply its physical width when the border box changes, including changes
 * to padding alone. Until the first observation React Aria supplies its initial measurement.
 */
export function usePopoverAnchor(
  triggerRef: RefObject<Element | null> | undefined,
  match: boolean,
) {
  const opener = useSlottedContext(PopoverContext)?.triggerRef;
  const anchor = useTargetElement(match ? (triggerRef ?? opener) : null);
  const placementRef = useShallowStable({ current: anchor });
  const [width, setWidth] = useStateFor<number | undefined>(anchor, undefined);
  useResizeObserver([{ element: anchor, box: 'border-box' }], (entries) => {
    if (anchor && entries.some((entry) => entry.target === anchor)) {
      // A sibling can replace the anchor without rendering this panel. Its final zero-size
      // report clears the old measurement so useTargetElement reads the shared ref again.
      const next = anchor.isConnected ? anchor.getBoundingClientRect().width : undefined;
      if (next !== width) setWidth(next);
    }
  });
  return {
    placementRef: anchor ? placementRef : undefined,
    measurement: width === undefined ? undefined : { '--trigger-width': `${width}px` },
  };
}
