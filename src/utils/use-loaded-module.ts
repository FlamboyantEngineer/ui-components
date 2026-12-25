'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createValueStore, type ValueStore } from './value-store.js';

/** A part of a component that is downloaded apart from it, once for the page. */
export interface ModuleLoader<M> {
  /** What was downloaded, or `null` until then. */
  loaded: ValueStore<M | null>;
  /** Downloads it, or tries again after a failure; rejects when the download fails. */
  load: () => Promise<void>;
}

/** Downloads through `download`, an `import()`, at the first `load`. */
export function createModuleLoader<M>(download: () => Promise<M>): ModuleLoader<M> {
  const loaded = createValueStore<M | null>(null);
  return {
    loaded,
    load: async () => {
      if (loaded.get() === null) loaded.set(await download());
    },
  };
}

export interface LoadedModule<M> {
  /** `null` until it is downloaded, and in a server's markup. */
  module: M | null;
  /** The last download failed, and `load` tries again. */
  hasFailed: boolean;
  /** Settles once the download did; it never rejects. */
  load: () => Promise<void>;
}

/** The loader's module, downloaded once `isWanted`, and whether the last download failed. */
export function useLoadedModule<M>(loader: ModuleLoader<M>, isWanted: boolean): LoadedModule<M> {
  const module = useSyncExternalStore(loader.loaded.subscribe, loader.loaded.get, () => null);
  const [hasFailed, setFailed] = useState(false);
  const load = useCallback(
    () =>
      loader.load().then(
        () => setFailed(false),
        () => setFailed(true),
      ),
    [loader],
  );
  useEffect(() => {
    if (isWanted) void load();
  }, [isWanted, load]);
  return { module, hasFailed: hasFailed && module === null, load };
}
