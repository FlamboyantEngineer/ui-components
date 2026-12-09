'use client';

import { useState } from 'react';
import { callSettling } from '../../utils/is-thenable.js';
import { useLatest } from '../../utils/use-latest.js';
import { useLifetimeSignal } from '../../utils/use-lifetime-signal.js';
import { type CascaderOption, toCascaderPathKey } from './cascader-options.js';

/**
 * Loads the options under a branch: called with the branch, the path down to it and a signal that
 * aborts when the field unmounts. It resolves the branch's children; a rejection shows the failure
 * with a Retry button.
 */
export type CascaderLoader = (
  option: CascaderOption,
  context: { path: readonly CascaderOption[]; signal: AbortSignal },
) => Promise<readonly CascaderOption[]>;

/**
 * Where the children of one branch stand. Loaded children keep the opening of the panels they were
 * loaded in: a later opening loads them again while they stay in view.
 */
type CascaderLoad =
  | { status: 'loading'; options?: readonly CascaderOption[] | undefined }
  | { status: 'failed' }
  | { status: 'ready'; options: readonly CascaderOption[]; opening: number };

const toKey = (path: readonly CascaderOption[]) =>
  toCascaderPathKey(path.map((option) => option.id));

/**
 * The loads by path, and a signal for them that aborts when the field unmounts or a hidden
 * `Activity` takes its effects down. The state survives a hidden `Activity`, so the loads that
 * were running go back to needing a load (keeping children loaded before in view), and the next
 * showing loads them again.
 */
function useLoadState() {
  const [byPath, setByPath] = useState<ReadonlyMap<string, CascaderLoad>>(() => new Map());
  const settle = (key: string, load: CascaderLoad) =>
    setByPath((state) => new Map(state).set(key, load));
  const begin = useLifetimeSignal(() =>
    setByPath((state) => {
      const kept = new Map<string, CascaderLoad>();
      for (const [key, load] of state) {
        if (load.status !== 'loading') kept.set(key, load);
        else if (load.options)
          kept.set(key, { status: 'ready', options: load.options, opening: -1 });
      }
      return kept;
    }),
  );
  return { byPath, settle, begin };
}

/** Counts the openings of the panels: each one starts a new opening. */
function useOpening(isOpen: boolean) {
  const [opening, setOpening] = useState({ count: 0, isOpen });
  if (opening.isOpen !== isOpen) setOpening({ count: opening.count + (isOpen ? 1 : 0), isOpen });
  return opening.count;
}

/**
 * The children the host loaded for branches, by path. A branch loads when it is first shown in an
 * opening of the panels, and again in each later opening, keeping its earlier children in view until
 * the answer comes; a failed branch loads again through `retry`. The loader is read when a load
 * starts, so an inline function works; a host that swaps data sources remounts the field with a
 * `key`. Every load aborts when the field unmounts or is hidden, and an answer after that is dropped.
 */
export function useCascaderLoads(loader: CascaderLoader | undefined, isOpen: boolean) {
  const { byPath, settle, begin } = useLoadState();
  const latestLoader = useLatest(loader);
  const opening = useOpening(isOpen);
  const start = (path: readonly CascaderOption[]) => {
    const branch = path.at(-1);
    const signal = begin();
    const loader = latestLoader.current;
    if (!loader || !branch || signal.aborted) return;
    const key = toKey(path);
    const before = byPath.get(key);
    settle(key, {
      status: 'loading',
      options: before?.status === 'ready' ? before.options : undefined,
    });
    // A loader that throws at once fails like one that rejects.
    void Promise.resolve(callSettling(() => loader(branch, { path, signal }))).then(
      (options) => {
        if (!signal.aborted) settle(key, { status: 'ready', options, opening });
      },
      () => {
        if (!signal.aborted) settle(key, { status: 'failed' });
      },
    );
  };
  const needs = (path: readonly CascaderOption[]) => {
    const load = byPath.get(toKey(path));
    return load === undefined || (load.status === 'ready' && load.opening !== opening);
  };
  return {
    hasLoader: loader !== undefined,
    /** A branch's loaded children, kept in view while they load again. */
    readChildren: (path: readonly CascaderOption[]) => byPath.get(toKey(path)),
    /** Whether a branch has not loaded in this opening and is neither loading nor failed. */
    needs,
    /** Loads a branch's children unless this opening loaded them, or they are loading or failed. */
    load: (path: readonly CascaderOption[]) => {
      if (needs(path)) start(path);
    },
    /** Loads a failed branch's children again. */
    retry: (path: readonly CascaderOption[]) => {
      if (byPath.get(toKey(path))?.status === 'failed') start(path);
    },
  };
}
