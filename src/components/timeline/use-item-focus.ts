'use client';

// Keeps focus on the chart when the host moves or removes the item holding it (specs/TIMELINE.md,
// UIC-TIMELINE-2.7).

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useFocusRecovery } from '../../utils/use-focus-recovery.js';
import { findNeighbour } from '../../utils/use-removal-focus.js';
import type { TimelineLayout } from './timeline-layout.js';
import type { VisibleRow } from './timeline-rows.js';

/** Records the button drawn for an item; the function it returns forgets the button again. */
export type RegisterTimelineItem = (id: Key, button: HTMLElement) => () => void;

/** The items' buttons by key identity, and the item of each button, also of one that left. */
function createItemButtons() {
  const buttons = new Map<string, HTMLElement>();
  const items = new WeakMap<Element, string>();
  const register: RegisterTimelineItem = (id, button) => {
    const identity = toKeyIdentity(id);
    buttons.set(identity, button);
    items.set(button, identity);
    return () => {
      // An item drawn again in another row has registered its new button by then.
      if (buttons.get(identity) === button) buttons.delete(identity);
    };
  };
  return { buttons, items, register };
}

/** The ref that registers an item's button. */
export function useItemRegistration(register: RegisterTimelineItem, id: Key) {
  return useCallback(
    (button: HTMLElement | null) => (button ? register(id, button) : undefined),
    [register, id],
  );
}

/**
 * When the focused item is drawn again in another row, focus stays on it; when it goes, focus moves
 * to the item after it in row order, else the one before it.
 */
export function useItemFocus(
  viewportRef: RefObject<HTMLElement | null>,
  chart: { rows: readonly VisibleRow[]; rowItems: TimelineLayout['rowItems'] },
): RegisterTimelineItem {
  const [{ buttons, items, register }] = useState(createItemButtons);
  const previous = useRef(chart);
  useFocusRecovery(viewportRef, (lost) => {
    const identity = items.get(lost);
    if (identity === undefined) return null;
    const { rows, rowItems } = previous.current;
    const order = rows.flatMap(({ row }) =>
      (rowItems.get(row.id) ?? []).map(({ item }) => toKeyIdentity(item.id)),
    );
    const neighbour = findNeighbour(order, identity, new Set(buttons.keys()));
    return buttons.get(identity) ?? (neighbour === undefined ? null : buttons.get(neighbour));
  });
  useLayoutEffect(() => {
    previous.current = chart;
  });
  return register;
}
