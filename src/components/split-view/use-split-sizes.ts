'use client';

import { useLayoutEffect, useRef } from 'react';
import type { Orientation } from '../../core/props.js';
import { type PersistentStateCodec, useStorage } from '../../core/provider.js';
import { createJsonCodec } from '../../utils/json-codec.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useStateFor } from '../../utils/use-state-for.js';
import {
  alignSplitSizes,
  collapseSplitPane,
  expandSplitPane,
  isSplitPaneCollapsed,
  normalizeSplitSizes,
  resolveInitialSplitSizes,
  type SplitViewPane,
} from './split-layout.js';

export interface SplitSizesOptions {
  panes: readonly SplitViewPane[];
  /** Every pane's size (controlled). */
  sizes?: readonly number[] | undefined;
  defaultSizes?: readonly number[] | undefined;
  persistKey?: string | undefined;
  onSizesChange?: ((sizes: number[]) => void) | undefined;
  onSizesChangeEnd?: ((sizes: number[]) => void) | undefined;
  onSizesChangeCancel?: (() => void) | undefined;
  onCollapse?: ((id: string) => void) | undefined;
  onExpand?: ((id: string) => void) | undefined;
}

type SplitSizesPhase = 'change' | 'end' | 'set';

export interface SplitSizes {
  /** Every pane's size, fitted to the panes. */
  current: readonly number[];
  /**
   * Changes with the storage, key, axis, pane order, units and bounds. A drag or a preview
   * begun for an earlier owner is abandoned, so it never lands in the new one.
   */
  owner: WeakKey;
  /**
   * Applies new sizes: `change` live during a drag or a key step, `end` committed (and saved) when
   * it ends, `set` both at once.
   */
  update: (next: readonly number[], phase: SplitSizesPhase) => void;
  /**
   * Abandons a drag without an end: returns to the sizes before it, pairs each collapse or opening
   * it reported, and reports the cancel.
   */
  cancel: () => void;
  /** Collapses the pane with this ID if it can. */
  collapse: (id: string) => void;
  /** Opens the collapsed pane with this ID at its size before collapsing. */
  expand: (id: string) => void;
}

/** The sizes as stored: each beside the ID of its pane, so a changed pane order reads them right. */
interface StoredSplitSizes {
  ids: readonly string[];
  sizes: readonly number[];
}

const sizesCodec: PersistentStateCodec<StoredSplitSizes> = createJsonCodec((value) => {
  if (typeof value !== 'object' || value === null || !('ids' in value) || !('sizes' in value))
    throw new TypeError('Stored split sizes have no pane IDs');
  const { ids, sizes } = value;
  const isIdList = Array.isArray(ids) && ids.every((id) => typeof id === 'string');
  const isSizeList = Array.isArray(sizes) && sizes.every(isSize);
  if (!isIdList || !isSizeList || ids.length !== sizes.length)
    throw new TypeError('Stored split sizes do not pair IDs with sizes');
  return { ids, sizes };
});

function isSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * The panes' units and bounds, which decide what stored sizes and a drag's values mean; the same
 * list while they hold the same values.
 */
function usePaneShape(panes: readonly SplitViewPane[]) {
  return useStableArray(
    panes.map((pane) => ({
      unit: pane.unit ?? 'percent',
      minSize: pane.minSize,
      maxSize: pane.maxSize,
      isCollapsible: pane.isCollapsible ?? false,
      collapsedSize: pane.collapsedSize,
    })),
  );
}

/** Reopening sizes, held for the owner they were taken under. */
interface Owned<T> {
  owner: WeakKey;
  value: T;
}

/**
 * The sizes committed outside a drag, which persist under `persistKey` unless the split is
 * controlled, and the owner (storage, key and pane shape) they belong to.
 */
function useCommittedSizes(options: SplitSizesOptions, axis: Orientation | undefined) {
  const { panes } = options;
  const persistedKey = options.sizes ? undefined : options.persistKey;
  const adapter = useStorage();
  const persistence = useShallowStable({
    key: persistedKey,
    storage: persistedKey === undefined ? undefined : adapter,
  });
  const layout = useShallowStable({ ...persistence, shape: usePaneShape(panes) });
  // Moving panes cancels a positional drag but keeps the reopening history attached to each ID.
  const ids = useStableArray(panes.map((pane) => pane.id));
  const owner = useShallowStable({ layout, axis, ids });
  const primaryReopen = useReopenSizes(layout);
  const stackedReopen = useReopenSizes(layout);
  const initial = resolveInitialSplitSizes(panes, options.defaultSizes);
  const defaults = { value: undefined, defaultValue: { ids, sizes: initial }, codec: sizesCodec };
  // Keep both sets mounted, including without a storage adapter. The children stay mounted too.
  const primary = usePersistedValue({
    ...defaults,
    persistKey: axis && persistedKey !== undefined ? `${persistedKey}:horizontal` : persistedKey,
  });
  const stacked = usePersistedValue({
    ...defaults,
    persistKey: axis && persistedKey !== undefined ? `${persistedKey}:vertical` : undefined,
  });
  const [stored, setStored] = axis === 'vertical' ? stacked : primary;
  return {
    owner,
    reopen: axis === 'vertical' ? stackedReopen : primaryReopen,
    committed: alignSplitSizes(stored.sizes, { from: stored.ids, to: ids, initial }),
    setCommitted: (next: number[]) => setStored({ ids, sizes: next }),
  };
}

/** The sizes collapsed panes reopen at, by pane ID, kept only under the owner they collapsed in. */
function useReopenSizes(owner: WeakKey): () => Map<string, number> {
  const reopened = useRef<Owned<Map<string, number>>>({ owner, value: new Map() });
  return () => {
    if (reopened.current.owner !== owner) reopened.current = { owner, value: new Map() };
    return reopened.current.value;
  };
}

interface SplitDrag extends Owned<readonly number[]> {
  /** Only panes whose collapse state this gesture reported can need a correction. */
  reported: Map<string, boolean>;
}

function reconcileCollapse(
  { panes, onCollapse, onExpand }: SplitSizesOptions,
  reported: ReadonlyMap<string, boolean>,
  restored: readonly number[],
) {
  panes.forEach((pane, index) => {
    const previous = reported.get(pane.id);
    if (previous === undefined) return;
    const collapsed = isSplitPaneCollapsed(pane, restored[index] ?? 0);
    if (previous !== collapsed) (collapsed ? onCollapse : onExpand)?.(pane.id);
  });
}

/**
 * The panes' sizes: the controlled `sizes`, else the live sizes during a drag, else the committed
 * sizes, which persist. Collapsing and opening a pane are reported, and the size a pane had before
 * collapsing is kept to open it again.
 */
export function useSplitSizes(options: SplitSizesOptions, axis?: Orientation): SplitSizes {
  const { panes } = options;
  const controlled = options.sizes;
  const { owner, reopen, committed, setCommitted } = useCommittedSizes(options, axis);
  const [preview, setPreview] = useStateFor<readonly number[] | null>(owner, null);
  const current = normalizeSplitSizes(panes, controlled ?? preview ?? committed);
  const latestRef = useLatest(current);
  // The sizes a drag began from, under the owner it began in, to return to if it is abandoned.
  const dragStart = useRef<SplitDrag | null>(null);
  const reportCollapse = (previous: readonly number[], next: readonly number[]) => {
    panes.forEach((pane, index) => {
      const size = next[index] ?? 0;
      const was = isSplitPaneCollapsed(pane, previous[index] ?? 0);
      const is = isSplitPaneCollapsed(pane, size);
      if (was === is) return;
      dragStart.current?.reported.set(pane.id, is);
      if (is) {
        reopen().set(pane.id, previous[index] ?? 0);
        options.onCollapse?.(pane.id);
      } else options.onExpand?.(pane.id);
    });
  };
  const update = (sizes: readonly number[], phase: SplitSizesPhase) => {
    const next = normalizeSplitSizes(panes, sizes);
    if (phase === 'set' && next.every((size, index) => size === latestRef.current[index])) return;
    const isEnd = phase !== 'change';
    if (isEnd) dragStart.current = null;
    else dragStart.current ??= { owner, value: latestRef.current, reported: new Map() };
    reportCollapse(latestRef.current, next);
    latestRef.current = next;
    if (!controlled) {
      if (isEnd) setCommitted(next);
      setPreview(isEnd ? null : next);
    }
    if (phase !== 'end') options.onSizesChange?.(next);
    if (isEnd) options.onSizesChangeEnd?.(next);
  };
  const cancel = () => {
    const start = dragStart.current;
    if (!start) return;
    dragStart.current = null;
    const sizes = controlled && start.owner === owner ? start.value : (controlled ?? committed);
    const restored = normalizeSplitSizes(panes, sizes);
    latestRef.current = restored;
    setPreview(null);
    reconcileCollapse(options, start.reported, restored);
    options.onSizesChangeCancel?.();
  };
  // A separator removed with its pane only cleans up on unmount. Cancel here first, with the
  // surviving panes and their new sizes, so its old callback cannot restore the previous layout.
  useLayoutEffect(() => {
    if (dragStart.current && dragStart.current.owner !== owner) cancel();
  });
  const indexOf = (id: string) => panes.findIndex((pane) => pane.id === id);
  return {
    current,
    owner,
    update,
    cancel,
    collapse(id) {
      const index = indexOf(id);
      if (index < 0) return;
      const next = collapseSplitPane(panes, latestRef.current, index);
      if (next !== latestRef.current) update(next, 'set');
    },
    expand(id) {
      const index = indexOf(id);
      const pane = panes[index];
      if (!pane) return;
      const size = reopen().get(pane.id);
      const next = expandSplitPane(panes, latestRef.current, { index, size });
      if (next !== latestRef.current) update(next, 'set');
    },
  };
}
