'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { useLatest } from '../../utils/use-latest.js';
import type { TreeLoadContext } from './tree-props.js';

/**
 * Where loading a branch's children stands: loading by one request, loaded, or failed with a
 * message. A request is identified by a token of its own, so a request whose branch left the items
 * cannot settle the branch that comes back under the same key.
 */
type SettledLoad = 'loaded' | { error: string };
interface PendingLoad {
  request: AbortController;
  previous?: SettledLoad | undefined;
}
type BranchLoad = PendingLoad | SettledLoad;

/** Loading the children of tree branches on demand, branch by branch. */
export interface TreeLoads {
  /** Asks the owner for a branch's children, unless they are loading already. */
  load: (key: Key, reason?: TreeLoadContext['reason']) => void;
  cancel: (key: Key) => void;
  isLoading: (key: Key) => boolean;
  /** Whether a load of the branch's children succeeded. */
  hasLoaded: (key: Key) => boolean;
  /** Why loading a branch's children failed, or `null`. */
  errorOf: (key: Key) => string | null;
}

function isRequest(load: BranchLoad | undefined): load is PendingLoad {
  return typeof load === 'object' && 'request' in load;
}

/** The loads of the branches still listed, or `loads` itself when every one is. */
function pruneLoads(
  loads: ReadonlyMap<Key, BranchLoad>,
  isListed: (key: Key) => boolean,
): ReadonlyMap<Key, BranchLoad> {
  const gone = [...loads].filter(([key]) => !isListed(key));
  if (gone.length === 0) return loads;
  const kept = new Map(loads);
  for (const [key] of gone) kept.delete(key);
  return kept;
}

/** An interrupted refresh leaves a previous load or error in place. */
function finishLoad(
  loads: ReadonlyMap<Key, BranchLoad>,
  key: Key,
  request: { controller: AbortController; result?: SettledLoad },
) {
  const load = loads.get(key);
  if (!isRequest(load) || load.request !== request.controller) return loads;
  const kept = new Map(loads);
  const result = request.result ?? load.previous;
  if (result) kept.set(key, result);
  else kept.delete(key);
  return kept;
}

/** Requests can repeat before loading state renders. Only the current request may settle a key. */
function useBranchRequests(
  isListed: (key: Key) => boolean,
  setLoads: React.Dispatch<React.SetStateAction<ReadonlyMap<Key, BranchLoad>>>,
) {
  const running = useRef(new Map<Key, AbortController>());
  const mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
  }, []);
  // Passive, so a Suspense fallback, which hides the tree for a moment, aborts no request.
  useEffect(() => {
    const requests = running.current;
    return () => {
      mounted.current = false;
      for (const [key, controller] of requests) {
        controller.abort();
        setLoads((current) => finishLoad(current, key, { controller }));
      }
      requests.clear();
    };
  }, [setLoads]);
  useLayoutEffect(() => {
    for (const [key, controller] of running.current) {
      if (isListed(key)) continue;
      running.current.delete(key);
      controller.abort();
    }
  }, [isListed]);
  return { runningRef: running, mountedRef: mounted };
}

/** Loading and refreshing children with per-branch cancellation and retry feedback. */
export function useTreeLoads(
  // oxlint-disable-next-line quality/no-unknown-returns -- the tree awaits a returned promise for its loading state and reads nothing from it
  onLoad: ((key: Key, context: TreeLoadContext) => unknown) | undefined,
  isListed: (key: Key) => boolean,
): TreeLoads {
  const strings = useText(commonStrings, contentStrings);
  const [loads, setLoads] = useState<ReadonlyMap<Key, BranchLoad>>(() => new Map());
  const [prunedFor, setPrunedFor] = useState(() => isListed);
  if (prunedFor !== isListed) {
    setPrunedFor(() => isListed);
    setLoads((current) => pruneLoads(current, isListed));
  }
  const { runningRef, mountedRef } = useBranchRequests(isListed, setLoads);
  const latest = useLatest({ onLoad, isListed });
  return useMemo(() => {
    const finish = (key: Key, controller: AbortController, result?: SettledLoad) => {
      if (runningRef.current.get(key) !== controller) return;
      runningRef.current.delete(key);
      setLoads((current) => finishLoad(current, key, { controller, result }));
    };
    return {
      load(key, reason = 'initial') {
        const { onLoad: run, isListed: listed } = latest.current;
        if (!mountedRef.current || !run || runningRef.current.has(key) || !listed(key)) return;
        const request = new AbortController();
        const { signal } = request;
        runningRef.current.set(key, request);
        setLoads((current) => {
          const old = current.get(key);
          const previous = isRequest(old) ? old.previous : old;
          return new Map(current).set(key, { request, previous });
        });
        Promise.resolve()
          .then(() => (signal.aborted ? undefined : run(key, { signal, reason })))
          .then(
            () => finish(key, request, 'loaded'),
            // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
            (error: unknown) =>
              finish(key, request, { error: toErrorMessage(error, strings.actionFailed) }),
          );
      },
      cancel(key) {
        const request = runningRef.current.get(key);
        if (!request) return;
        finish(key, request);
        request.abort();
      },
      isLoading: (key) => isRequest(loads.get(key)),
      hasLoaded: (key) => loads.get(key) === 'loaded',
      errorOf(key) {
        const entry = loads.get(key);
        return typeof entry === 'object' && 'error' in entry ? entry.error : null;
      },
    };
  }, [loads, strings.actionFailed, latest, runningRef, mountedRef]);
}
