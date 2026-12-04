'use client';

import { type RefObject, useLayoutEffect } from 'react';

/**
 * Spares a list's selection indicators their measuring when the whole list unmounts. React Aria's
 * `SelectionIndicator` reads its computed style and box as it unmounts, so the list's next
 * indicator can slide from there; that read forces a layout of the half-removed page, and when the
 * list itself goes no indicator follows. The indicator skips the read when it is exiting, and a
 * parent's layout cleanup runs before its children's, so the list marks its indicators exiting as
 * it unmounts. A change of tab or segment within a list still slides: the list stays mounted.
 *
 * `selector` names the list's indicators inside the element of `ref`.
 */
export function useIndicatorRelease(ref: RefObject<Element | null>, selector: string) {
  useLayoutEffect(
    () => () => {
      const indicators = [...(ref.current?.querySelectorAll(selector) ?? [])];
      for (const indicator of indicators) indicator.setAttribute('data-exiting', '');
      // Strict Mode's rehearsed unmount keeps the elements: give them their own state back.
      queueMicrotask(() => {
        for (const indicator of indicators) {
          if (indicator.isConnected) indicator.removeAttribute('data-exiting');
        }
      });
    },
    [ref, selector],
  );
}
