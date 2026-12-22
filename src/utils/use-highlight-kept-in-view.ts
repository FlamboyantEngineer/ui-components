'use client';

import { type RefCallback, useCallback } from 'react';

/** Gestures that scroll a list by hand; after one, the reader owns the scroll until a key. */
const HAND_SCROLLS = ['wheel', 'pointerdown', 'touchstart'] as const;

/**
 * Keeps the highlighted option of a virtualized list that measures its rows in view while they are
 * measured, as `useFocusKeptInView` does for a focused row: a list driven from a text box
 * highlights an option (`data-focused`) while DOM focus stays in the box. Opening the list or moving
 * the highlight scrolls to where the option was estimated to be; once the rows around it are
 * measured they can push it out of view, so it is revealed each time the content changes size,
 * until the reader scrolls by hand. The next key hands the scroll back to the highlight. Give the
 * returned ref to the element whose child holds the rows.
 */
export function useHighlightKeptInView(isActive: boolean): RefCallback<HTMLElement> {
  return useCallback(
    (list: HTMLElement | null) => {
      const document = list?.ownerDocument;
      const view = document?.defaultView;
      if (!isActive || !list || !document || !view?.ResizeObserver) return undefined;
      let isHandScrolled = false;
      const release = () => {
        isHandScrolled = true;
      };
      const resume = () => {
        isHandScrolled = false;
      };
      const reveal = () => {
        if (isHandScrolled) return;
        list
          .querySelector('[data-focused]')
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      };
      const observer = new view.ResizeObserver(reveal);
      for (const child of list.children) observer.observe(child);
      const options = { capture: true, passive: true };
      document.addEventListener('keydown', resume, options);
      for (const type of HAND_SCROLLS) document.addEventListener(type, release, options);
      return () => {
        observer.disconnect();
        document.removeEventListener('keydown', resume, options);
        for (const type of HAND_SCROLLS) document.removeEventListener(type, release, options);
      };
    },
    [isActive],
  );
}
