'use client';

import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { type DrawnPages, settleDrawnPages, undrawnPages, watchReader } from './kept-pages.js';

export interface NearPages {
  /** Every registered page element, by page index. */
  elements: RefObject<Map<number, HTMLElement>>;
  /** Pages within a screen of the view; `null` when the platform cannot tell, so every page renders. */
  nearPages: ReadonlySet<number> | null;
  /** Pages past that distance that keep their text while they hold the focus or the selection. */
  keptPages: ReadonlySet<number>;
  registerPage: (pageIndex: number, element: HTMLElement | null) => void;
}

interface PageObservation {
  elements: RefObject<Map<number, HTMLElement>>;
  indexes: RefObject<WeakMap<Element, number>>;
  observer: RefObject<IntersectionObserver | null>;
  setDrawnPages: Dispatch<SetStateAction<DrawnPages>>;
}

/** The near pages after a batch of intersection changes. */
function updateNearPages(
  previous: ReadonlySet<number> | null,
  entries: readonly IntersectionObserverEntry[],
  indexes: WeakMap<Element, number>,
): ReadonlySet<number> | null {
  let next: Set<number> | null = null;
  for (const entry of entries) {
    const pageIndex = indexes.get(entry.target);
    if (pageIndex === undefined) continue;
    if (((next ?? previous)?.has(pageIndex) ?? false) === entry.isIntersecting) continue;
    next ??= new Set(previous);
    if (entry.isIntersecting) next.add(pageIndex);
    else next.delete(pageIndex);
  }
  return next ?? previous;
}

/** Observes pages within one scroller height, rebuilding the observer when that height changes. */
function observeNearPages(
  root: HTMLElement | null,
  { elements, indexes, observer, setDrawnPages }: PageObservation,
) {
  const Observer = root?.ownerDocument.defaultView?.IntersectionObserver;
  if (!root || typeof Observer !== 'function') {
    setDrawnPages((previous) => settleDrawnPages(previous, null, elements.current));
    return undefined;
  }
  const view = root.ownerDocument.defaultView;
  let height = -1;
  let isActive = true;
  // A scroller hidden with its panel has no height and no page near: its pages stay as they were,
  // and shown again it is observed anew.
  let isHidden = false;
  const observe = () => {
    if (!isActive || height === root.clientHeight) return;
    isHidden = height > 0 && root.clientHeight === 0;
    height = root.clientHeight;
    if (isHidden) return;
    observer.current?.disconnect();
    const created = new Observer(
      (entries) => {
        if (isHidden || observer.current !== created) return;
        setDrawnPages((previous) => {
          if (observer.current !== created) return previous;
          const near = updateNearPages(previous.near, entries, indexes.current);
          return settleDrawnPages(previous, near, elements.current);
        });
      },
      { root, rootMargin: `${height}px 0px` },
    );
    observer.current = created;
    for (const element of elements.current.values()) created.observe(element);
  };
  setDrawnPages(undrawnPages);
  observe();
  const resize = view?.ResizeObserver ? new view.ResizeObserver(observe) : null;
  resize?.observe(root);
  view?.addEventListener('resize', observe);
  const unwatchReader = watchReader(root.ownerDocument, () =>
    setDrawnPages((previous) =>
      previous.kept.size === 0
        ? previous
        : settleDrawnPages(previous, previous.near, elements.current),
    ),
  );
  return () => {
    isActive = false;
    observer.current?.disconnect();
    observer.current = null;
    resize?.disconnect();
    unwatchReader();
    view?.removeEventListener('resize', observe);
  };
}

/**
 * Tracks which pages are near the view with an `IntersectionObserver` rooted at the scroller, and
 * which pages that left it still hold the reader's focus or selection.
 */
export function useNearPages(scrollerRef: RefObject<HTMLElement | null>): NearPages {
  const elements = useRef(new Map<number, HTMLElement>());
  const indexes = useRef(new WeakMap<Element, number>());
  const observer = useRef<IntersectionObserver | null>(null);
  const [drawnPages, setDrawnPages] = useState(undrawnPages);

  useEffect(
    () => observeNearPages(scrollerRef.current, { elements, indexes, observer, setDrawnPages }),
    [scrollerRef],
  );

  const registerPage = useCallback((pageIndex: number, element: HTMLElement | null) => {
    const previous = elements.current.get(pageIndex) ?? null;
    if (previous === element) return;
    if (previous) {
      observer.current?.unobserve(previous);
      indexes.current.delete(previous);
      setDrawnPages((current) => {
        if (!current.near?.has(pageIndex) && !current.kept.has(pageIndex)) return current;
        const near = current.near && new Set(current.near);
        const kept = new Set(current.kept);
        near?.delete(pageIndex);
        kept.delete(pageIndex);
        return { near, kept };
      });
    }
    if (element) {
      elements.current.set(pageIndex, element);
      indexes.current.set(element, pageIndex);
      observer.current?.observe(element);
    } else {
      elements.current.delete(pageIndex);
    }
  }, []);

  return { elements, nearPages: drawnPages.near, keptPages: drawnPages.kept, registerPage };
}
