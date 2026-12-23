'use client';

// Where the views of a split tabs surface are drawn. Splitting, folding and closing move a view up
// or down the tree of splits, which would mount it again; each view is therefore drawn once, through
// a portal into an element of its own, and the tree's slots only hold those elements.

import { type RefCallback, useLayoutEffect, useState } from 'react';
import { containsFocus, getComposedActiveElement, isFocused } from '../../utils/composed-focus.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { splitTabsHooks as hooks } from './split-tabs-hooks.js';

/** A view's own element, and the slot of the tree that holds it. */
interface ViewPlace {
  element: HTMLElement;
  slotRef: RefCallback<HTMLElement>;
}

/** The places of a surface's views, by view id. */
export interface SplitTabsViewPlaces {
  get: (id: string) => ViewPlace;
  /** Forgets every place but those of the views `ids`. */
  keep: (ids: readonly string[]) => void;
}

const rootSelector = `.${hooks.className}`;

/** What a move may take from a view, and puts back: its scroll positions and its focus. */
function readReaderState(element: HTMLElement): () => void {
  const scrolled = [...element.querySelectorAll('*')].flatMap((node) => {
    const { scrollTop, scrollLeft } = node;
    return scrollTop === 0 && scrollLeft === 0 ? [] : [{ node, scrollTop, scrollLeft }];
  });
  const active = containsFocus(element) ? getComposedActiveElement(element) : null;
  return () => {
    for (const { node, scrollTop, scrollLeft } of scrolled) {
      node.scrollTop = scrollTop;
      node.scrollLeft = scrollLeft;
    }
    if (isHTMLElement(active) && !isFocused(active)) active.focus({ preventScroll: true });
  };
}

/** Moves `element` to the end of `holder`: with `moveBefore`, which keeps frames and media going. */
function moveInto(holder: Element, element: HTMLElement) {
  const isConnected = element.isConnected && holder.isConnected;
  if (isConnected && typeof holder.moveBefore === 'function') holder.moveBefore(element, null);
  else holder.append(element);
}

function createPlace(): ViewPlace {
  // eslint-disable-next-line no-restricted-globals -- the place is made in render, on the client alone, before any slot exists to give its document
  const element = document.createElement('div');
  element.className = hooks.slotClass('view');
  let restore: (() => void) | null = null;
  return {
    element,
    slotRef(slot) {
      if (slot) {
        moveInto(slot, element);
        restore?.();
        restore = null;
        return;
      }
      // React clears a slot's ref before it takes the slot out, so the view waits in the root, still
      // in the document, until the same commit attaches its next slot.
      const root = element.closest(rootSelector);
      if (!root) return;
      restore = readReaderState(element);
      moveInto(root, element);
    },
  };
}

function createPlaces(): SplitTabsViewPlaces {
  const places = new Map<string, ViewPlace>();
  return {
    get(id) {
      const place = places.get(id) ?? createPlace();
      places.set(id, place);
      return place;
    },
    keep(ids) {
      const kept = new Set(ids);
      for (const [id, { element }] of places) {
        if (kept.has(id)) continue;
        places.delete(id);
        element.remove();
      }
    },
  };
}

/** The places of the views `ids`, which last as long as each view is in the layout. */
export function useSplitTabsViewPlaces(ids: readonly string[]): SplitTabsViewPlaces {
  const [places] = useState(createPlaces);
  useLayoutEffect(() => places.keep(ids), [places, ids]);
  return places;
}
