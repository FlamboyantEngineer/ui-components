'use client';

import { useMemo, useRef, useState } from 'react';
import { type PersistentStateCodec, useStorage } from '../../core/provider.js';
import { createJsonCodec } from '../../utils/json-codec.js';
import { useLatest } from '../../utils/use-latest.js';
import { useOwnedPreview } from '../../utils/use-owned-preview.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useStableArray } from '../../utils/use-stable-array.js';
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
   * Changes when the storage, the key or the panes' units and bounds change. A drag or a preview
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

/** Two percent panes store the first pane's size as a number, as they always have; others a list. */
function createSizesCodec(panes: readonly SplitViewPane[]): PersistentStateCodec<number[]> {
  const isPair = panes.length === 2 && panes.every((pane) => pane.unit !== 'pixel');
  return createJsonCodec(
    (value): number[] => {
      if (isPair && isSize(value)) return [value, 100 - value];
      const isList = Array.isArray(value) && value.length === panes.length && value.every(isSize);
      if (!isList) throw new TypeError('Stored split sizes do not fit the panes');
      return value;
    },
    (sizes) => (isPair ? sizes[0] : sizes),
  );
}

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

/** Stored positions belong to a persistence owner; within it, committed sizes follow pane IDs. */
function useStoredPaneIds(owner: WeakKey, ids: readonly string[]): [readonly string[], () => void] {
  const [state, setState] = useState({ owner, ids });
  let current = state;
  if (state.owner !== owner) {
    current = { owner, ids };
    setState(current);
  }
  return [current.ids, () => setState({ owner, ids })];
}

/**
 * The sizes committed outside a drag, which persist under `persistKey` unless the split is
 * controlled, and the owner (storage, key and pane shape) they belong to.
 */
function useCommittedSizes(options: SplitSizesOptions) {
  const { panes } = options;
  const persistedKey = options.sizes ? undefined : options.persistKey;
  const adapter = useStorage();
  const persistence = useShallowStable({
    key: persistedKey,
    storage: persistedKey === undefined ? undefined : adapter,
  });
  const owner = useShallowStable({ ...persistence, shape: usePaneShape(panes) });
  const codec = useMemo(() => createSizesCodec(panes), [panes]);
  const getInitial = () => resolveInitialSplitSizes(panes, options.defaultSizes);
  const ids = panes.map((pane) => pane.id);
  const [stored, setStored] = usePersistedValue<number[]>({
    value: undefined,
    defaultValue: getInitial,
    persistKey: persistedKey,
    codec,
  });
  const [storedIds, setStoredIds] = useStoredPaneIds(persistence, ids);
  return {
    owner,
    committed: alignSplitSizes(stored, { from: storedIds, to: ids, initial: getInitial() }),
    setCommitted: (next: number[]) => {
      setStored(next);
      setStoredIds();
    },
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

/**
 * The panes' sizes: the controlled `sizes`, else the live sizes during a drag, else the committed
 * sizes, which persist. Collapsing and opening a pane are reported, and the size a pane had before
 * collapsing is kept to open it again.
 */
export function useSplitSizes(options: SplitSizesOptions): SplitSizes {
  const { panes } = options;
  const controlled = options.sizes;
  const { owner, committed, setCommitted } = useCommittedSizes(options);
  const [preview, setPreview] = useOwnedPreview<readonly number[]>(owner);
  const current = normalizeSplitSizes(panes, controlled ?? preview ?? committed);
  const latestRef = useLatest(current);
  // The sizes a drag began from, under the owner it began in, to return to if it is abandoned.
  const dragStart = useRef<Owned<readonly number[]> | null>(null);
  const reopen = useReopenSizes(owner);
  const reportCollapse = (previous: readonly number[], next: readonly number[]) => {
    panes.forEach((pane, index) => {
      const size = next[index] ?? 0;
      const was = isSplitPaneCollapsed(pane, previous[index] ?? 0);
      const is = isSplitPaneCollapsed(pane, size);
      if (!was && is) {
        reopen().set(pane.id, previous[index] ?? 0);
        options.onCollapse?.(pane.id);
      } else if (was && !is) options.onExpand?.(pane.id);
    });
  };
  const update = (sizes: readonly number[], phase: SplitSizesPhase) => {
    const next = normalizeSplitSizes(panes, sizes);
    const isEnd = phase !== 'change';
    if (isEnd) dragStart.current = null;
    else dragStart.current ??= { owner, value: latestRef.current };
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
    dragStart.current = null;
    // A drag abandoned because its owner changed reports nothing: the new owner's sizes show.
    if (start?.owner === owner) {
      const restored = normalizeSplitSizes(panes, controlled ? start.value : committed);
      reportCollapse(latestRef.current, restored);
      latestRef.current = restored;
    }
    setPreview(null);
    options.onSizesChangeCancel?.();
  };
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
