'use client';

// Says where an item went after Alt+Arrow keys moved it: focus stays on it, so nothing else would.

import { type RefObject, useEffect, useRef } from 'react';
import { VisuallyHidden } from '../components/visually-hidden/visually-hidden.js';
import type { Key } from '../core/props.js';
import { useText } from '../core/provider.js';
import { moveStrings } from '../core/strings/index.js';
import { useAnnouncement } from './use-announcement.js';

/** Where an item sits in its list, as last rendered. */
interface MovePlace {
  /** From 1. */
  position: number;
  count: number;
  /** The parent or column that holds the list, where an item can change it; `null` at a tree's top level. */
  container?: { key: Key; name: string } | null | undefined;
}

/** A move the keys asked for and the owner has not rendered yet. */
interface RequestedMove {
  key: Key;
  name: string;
  from: MovePlace;
}

/** What a component's keyboard moves share with the region that announces them. */
export interface MoveWatch {
  requestRef: RefObject<RequestedMove | null>;
  readPlace: (key: Key) => MovePlace | null;
}

/** A component's moves; `readPlace` finds an item in what the component renders now. */
export function useMoveWatch(readPlace: MoveWatch['readPlace']): MoveWatch {
  return { requestRef: useRef(null), readPlace };
}

/** Notes, before it is reported, that a key moves the item `key`, called `name`. */
export function noteMove({ requestRef, readPlace }: MoveWatch, key: Key, name: string): void {
  const from = readPlace(key);
  requestRef.current = from && { key, name, from };
}

/** The place of the item at `index` among `count`, or `null` for one not found. */
export function toMovePlace(
  index: number,
  count: number,
  container?: MovePlace['container'],
): MovePlace | null {
  return index < 0 ? null : { position: index + 1, count, container };
}

/**
 * The status region of a component's keyboard moves. It speaks once the item has its new place, so
 * a move the owner turns down says nothing. Draw it beside the component, always while it reorders.
 */
export function MoveStatus({ requestRef, readPlace }: MoveWatch) {
  const strings = useText(moveStrings);
  const [announcement, announce] = useAnnouncement();
  // oxlint-disable-next-line @nkzw/require-use-effect-arguments -- the owner may take the move in any later commit.
  useEffect(() => {
    const move = requestRef.current;
    const place = move && readPlace(move.key);
    if (!place) return;
    const { from, name } = move;
    const isSameList = place.container?.key === from.container?.key;
    if (isSameList && place.position === from.position) return;
    requestRef.current = null;
    announce(
      isSameList
        ? strings.itemMoved(name, place.position, place.count)
        : strings.itemMovedInto(name, place.container?.name ?? null, place.position),
    );
  });
  return (
    <VisuallyHidden as="div" role="status">
      {announcement}
    </VisuallyHidden>
  );
}
