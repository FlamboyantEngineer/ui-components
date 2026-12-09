'use client';

import { type RefObject, useEffect, useState } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import { observeViewport } from '../../utils/observe-viewport.js';
import { getElementByIdFrom } from '../../utils/owner-window.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useTargetElement } from '../../utils/use-target-element.js';

export interface ScrollSpyOptions {
  /** The ids of the sections to follow, in document order. */
  ids: readonly string[];
  /** How far below the viewport's top a section's top must reach to become current, in pixels. */
  offset?: number | undefined;
}

/**
 * The current section of a scrolled viewport: the last of `ids` whose top has reached `offset` below
 * the viewport's top, the first before any has, and the last once the viewport is scrolled to its
 * end. Ids are looked up in the viewport's tree (its shadow root, else its document); ids without an
 * element there are skipped.
 */
export function resolveScrollSpy(
  viewport: HTMLElement,
  { ids, offset = 0 }: ScrollSpyOptions,
): string | undefined {
  const atEnd =
    viewport.scrollTop > 0 &&
    viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 1;
  // The last matching section wins, so earlier sections need no layout reads after a match.
  const line = atEnd
    ? 0
    : viewport.getBoundingClientRect().top + (offset + 1) * measureScale(viewport).y;
  let first: string | undefined;
  for (let index = ids.length - 1; index >= 0; index -= 1) {
    const id = ids[index];
    if (id === undefined) continue;
    const section = getElementByIdFrom(viewport, id);
    if (!section) continue;
    first = id;
    if (atEnd || section.getBoundingClientRect().top <= line) return id;
  }
  return first;
}

/**
 * Follows which of the sections `ids` is current in a scrolling viewport, such as a `ScrollRegion`'s
 * (its `ref`), for a table of contents to mark. It updates once per animation frame as the viewport
 * scrolls, resizes or its content changes, and at once when the ids change. The ref is read after
 * every commit, so a viewport that mounts late or is replaced is followed.
 */
export function useScrollSpy(
  viewport: RefObject<HTMLElement | null>,
  { ids, offset = 0 }: ScrollSpyOptions,
): string | undefined {
  const sectionIds = useStableArray(ids);
  const element = useTargetElement(viewport);
  const [active, setActive] = useState<{
    viewport: HTMLElement | null;
    section: string | undefined;
  }>({ viewport: element, section: undefined });
  if (active.viewport !== element) setActive({ viewport: element, section: undefined });

  useEffect(() => {
    const view = element?.ownerDocument.defaultView;
    if (!element || !view) return undefined;
    const read = () => {
      const section = resolveScrollSpy(element, { ids: sectionIds, offset });
      setActive((current) =>
        current.viewport === element && current.section !== section
          ? { viewport: element, section }
          : current,
      );
    };
    // Scroll and layout changes can land together, so they share the observer's next read.
    const layout = observeViewport(element, view, { measure: read, subtree: true, fonts: true });
    element.addEventListener('scroll', layout.schedule, { passive: true });
    read();
    return () => {
      layout.disconnect();
      element.removeEventListener('scroll', layout.schedule);
    };
  }, [element, sectionIds, offset]);

  return active.viewport === element ? active.section : undefined;
}
