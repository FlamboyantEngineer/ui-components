'use client';

import { useLayoutEffect, useRef } from 'react';

/** The caller's attributes that React Aria replaces on a collection. */
export interface KeptCollectionAttributes {
  id?: string | undefined;
  'aria-describedby'?: string | undefined;
}

const readTokens = (value: string | null | undefined) => (value ?? '').split(/\s+/).filter(Boolean);

/** The description ids: the caller's, then React Aria's own, without those the caller gave before. */
function mergeDescription(current: string | null, wanted: string | undefined, previous: string) {
  const caller = readTokens(wanted);
  const left = new Set([...readTokens(previous), ...caller]);
  const own = readTokens(current).filter((token) => !left.has(token));
  return [...caller, ...own].join(' ');
}

/**
 * Keeps the caller's `id` and `aria-describedby` on a collection. React Aria gives a collection
 * that can take drops its own id and clears its description, and on a touch screen it replaces the
 * description of a list with item actions by a long-press hint, even after a render of its own. The
 * caller's id wins; the description holds the caller's ids, then any React Aria adds. Returns the
 * ref for the collection.
 */
export function useKeptCollectionAttributes<E extends Element>(
  attributes: KeptCollectionAttributes,
) {
  const ref = useRef<E>(null);
  const appliedDescription = useRef('');
  const { id, 'aria-describedby': describedBy } = attributes;
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const apply = () => {
      if (id !== undefined && element.getAttribute('id') !== id) element.setAttribute('id', id);
      const current = element.getAttribute('aria-describedby');
      const merged = mergeDescription(current, describedBy, appliedDescription.current);
      appliedDescription.current = describedBy ?? '';
      if (merged === (current ?? '')) return;
      if (merged) element.setAttribute('aria-describedby', merged);
      else element.removeAttribute('aria-describedby');
    };
    apply();
    // React Aria can set its own values in a render that this component does not take part in.
    const observer = new MutationObserver(apply);
    observer.observe(element, { attributes: true, attributeFilter: ['id', 'aria-describedby'] });
    return () => observer.disconnect();
  });
  return ref;
}
