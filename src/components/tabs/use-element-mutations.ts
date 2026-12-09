'use client';

import { useLayoutEffect, useRef } from 'react';
import { useLatest } from '../../utils/use-latest.js';

/**
 * Calls `onChange` for the mutations `options` names under the element `getElement` returns after
 * each commit (none for `null`), and once when it starts watching an element. One observer watches
 * an element for as long as it is the same element, whatever renders between; a new element gets a
 * new observer, and unmounting stops it.
 */
export function useElementMutations(
  getElement: () => Element | null | undefined,
  onChange: () => void,
  options: MutationObserverInit,
) {
  const latest = useLatest({ onChange, options });
  const watched = useRef<{ element: Element; stop: () => void } | null>(null);
  useLayoutEffect(() => {
    const element = getElement() ?? null;
    if (watched.current?.element === element) return;
    watched.current?.stop();
    watched.current = null;
    if (!element) return;
    const notify = () => latest.current.onChange();
    notify();
    const Observer = element.ownerDocument.defaultView?.MutationObserver;
    if (!Observer) return;
    const observer = new Observer(notify);
    observer.observe(element, latest.current.options);
    watched.current = { element, stop: () => observer.disconnect() };
  });
  useLayoutEffect(
    () => () => {
      watched.current?.stop();
      watched.current = null;
    },
    [],
  );
}
