'use client';

// Dropping a dragged tab on a view's body: its middle takes the tab into the view, each edge
// splits the view to put the tab in a new view on that side.

import { type DOMAttributes, type RefObject, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useDrop } from '../../primitives/index.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isTabDrag } from '../tabs/tabs.js';
import type { SplitTabsDrop } from './split-tabs-layout.js';

/** The part of a view's body a dragged tab is over. */
type SplitTabsDropZone = 'center' | 'left' | 'right' | 'top' | 'bottom';

interface ZoneOptions {
  width: number;
  height: number;
  x: number;
  y: number;
}

interface BodyDropOptions {
  ref: RefObject<HTMLElement | null>;
  groupId: string;
  isRtl: boolean;
  draggingKey: RefObject<Key | null>;
  /** Whether moving the dragged tab `key` to `drop` changes anything. */
  canDrop: (key: Key, drop: SplitTabsDrop) => boolean;
  onDrop: (key: Key, drop: SplitTabsDrop) => void;
}

/** A view body's drop target props, and the zone a dragged tab would land in. */
interface SplitTabsBodyDrop {
  dropProps: DOMAttributes<HTMLElement>;
  zone: SplitTabsDropZone | null;
}

/** The share of a body's width or height, from each edge, that splits it. */
const edgeShare = 0.25;

/** The zone under a point local to a body of `width` by `height`: the nearest edge band, else the middle. */
function resolveSplitTabsZone({ width, height, x, y }: ZoneOptions): SplitTabsDropZone {
  const distances: [SplitTabsDropZone, number][] = [
    ['left', width > 0 ? x / width : 1],
    ['right', width > 0 ? (width - x) / width : 1],
    ['top', height > 0 ? y / height : 1],
    ['bottom', height > 0 ? (height - y) / height : 1],
  ];
  const [zone, distance] = distances.reduce((nearest, entry) =>
    entry[1] < nearest[1] ? entry : nearest,
  );
  return distance < edgeShare ? zone : 'center';
}

/** Where a tab dropped in `zone` of the view `groupId` lands, in reading order. */
function resolveSplitTabsDrop(options: {
  zone: SplitTabsDropZone;
  groupId: string;
  isRtl: boolean;
}): SplitTabsDrop {
  const { zone, groupId, isRtl } = options;
  switch (zone) {
    case 'center':
      return { type: 'group', groupId };
    case 'top':
    case 'bottom':
      return {
        type: 'split',
        groupId,
        orientation: 'vertical',
        position: zone === 'top' ? 'before' : 'after',
      };
    case 'left':
    case 'right':
      return {
        type: 'split',
        groupId,
        orientation: 'horizontal',
        position: (zone === 'left') !== isRtl ? 'before' : 'after',
      };
  }
}

/**
 * A view body's drop target for tabs dragged in the surface: the zone under the pointer while a
 * drop there would move the tab, and the move on drop.
 */
export function useSplitTabsBodyDrop(options: BodyDropOptions): SplitTabsBodyDrop {
  const { ref, groupId, isRtl, draggingKey, canDrop, onDrop } = options;
  const [zone, setZone] = useState<SplitTabsDropZone | null>(null);
  const resolve = (point: { x: number; y: number }) => {
    // The tabs hold the dragged tab's collection key.
    const dragged = draggingKey.current;
    const key = dragged === null ? null : fromCollectionKey(dragged);
    const box = ref.current?.getBoundingClientRect() ?? { width: 0, height: 0 };
    const at = resolveSplitTabsZone({ width: box.width, height: box.height, ...point });
    const drop = resolveSplitTabsDrop({ zone: at, groupId, isRtl });
    return key !== null && canDrop(key, drop) ? { key, drop, zone: at } : null;
  };
  const show = (point: { x: number; y: number }) => setZone(resolve(point)?.zone ?? null);
  const operationAt = (
    types: { has: (type: string) => boolean },
    allowed: readonly string[],
    point: { x: number; y: number },
  ) => (isTabDrag(types) && allowed.includes('move') && resolve(point) ? 'move' : 'cancel');
  const { dropProps } = useDrop({
    ref,
    // A keyboard drag lands in the middle.
    getDropOperation: (types, allowed) => {
      const box = ref.current?.getBoundingClientRect();
      return operationAt(types, allowed, { x: (box?.width ?? 0) / 2, y: (box?.height ?? 0) / 2 });
    },
    getDropOperationForPoint: (...[types, allowed, x, y]) => operationAt(types, allowed, { x, y }),
    onDropEnter: show,
    onDropMove: show,
    onDropExit: () => setZone(null),
    onDrop: (point) => {
      setZone(null);
      const found = resolve(point);
      if (found) onDrop(found.key, found.drop);
    },
  });
  return { dropProps, zone };
}
