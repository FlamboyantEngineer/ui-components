'use client';

import type { RefObject } from 'react';
import { useCarriedFocus } from './use-carried-focus.js';
import { useCarriedScroll } from './use-carried-scroll.js';
import type { RevealLayout } from './use-collection-handle.js';
import { useFocusKeptInView } from './use-focus-kept-in-view.js';
import { useMergedRefs } from './use-merged-refs.js';

interface RemountedCollectionOptions {
  /** Changes whenever the collection mounts afresh, as when it starts to virtualize or reorder. */
  mode: string;
  /** Whether the collection virtualizes and measures its rows. */
  measuresRows: boolean;
  /** Holds the layout of a virtualized collection, which places the rows it has not drawn. */
  layoutRef: RefObject<RevealLayout | null>;
}

/**
 * Keeps the reader's place in a collection that can virtualize: focus and the row at the top of the
 * view carry over when it mounts afresh for another `mode`, and while its rows are measured the
 * focused one stays in view. Returns the scrolling element's ref to attach, and the one to read.
 */
export function useRemountedCollection<E extends HTMLElement>({
  mode,
  measuresRows,
  layoutRef,
}: RemountedCollectionOptions) {
  const scrollerRef = useCarriedScroll<E>(mode, layoutRef);
  const carriedRef = useCarriedFocus<E>(mode);
  useFocusKeptInView(scrollerRef, measuresRows, mode);
  return { attachRef: useMergedRefs(scrollerRef, carriedRef), scrollerRef };
}
