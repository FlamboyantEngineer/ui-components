'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Key } from '../core/props.js';
import { useLatest } from './use-latest.js';

/** One page of a search's results; a `cursor` means another page follows. */
export interface RemotePage<T> {
  items: readonly T[];
  /** Passed back to the loader to fetch the next page; absent on the last page. */
  cursor?: string | undefined;
}

/**
 * Fetches the results matching a query, or with `cursor` the page after the one that returned it;
 * it should stop when `signal` aborts. A loader without pages returns the results alone.
 */
export type RemoteLoader<T> = (
  query: string,
  signal: AbortSignal,
  cursor?: string,
) => Promise<readonly T[] | RemotePage<T>>;

/**
 * What a search's results come from: a caller's loader together with the `searchKey` that names what
 * it searches. It is never the loader function, which may be a new one on every render; only a new
 * key, or a loader given where there was none, is a new source. Made by `useRemoteSource`.
 */
export interface RemoteSource {
  readonly searchKey: Key | undefined;
}

/**
 * The source of the results of a caller's `loadItems`: the same object while a loader is given and
 * `searchKey` keeps its value, whatever the loader's identity; `undefined` without a loader.
 */
export function useRemoteSource(
  hasLoader: boolean,
  searchKey: Key | undefined,
): RemoteSource | undefined {
  return useMemo(() => (hasLoader ? { searchKey } : undefined), [hasLoader, searchKey]);
}

interface RemoteSearchOptions<T> {
  /**
   * Without a loader nothing is searched. The latest loader always runs: a new function is not a
   * new source and starts no search.
   */
  load?: RemoteLoader<T> | undefined;
  /**
   * What the results come from (`useRemoteSource`). A new source ends the running search and the
   * paging of the results.
   */
  source: RemoteSource | undefined;
  /** Shortest trimmed query that runs a search. Defaults to 1. */
  minSearchLength?: number | undefined;
  /** Milliseconds to wait after the last keystroke before searching. Defaults to 240. */
  searchDelay?: number | undefined;
  /** Searches the empty query on mount unless the caller runs its own initial search. */
  searchOnMount?: boolean | undefined;
  /** Results belong only to the current source, even while its first page is pending. */
  isSearchScoped?: boolean | undefined;
}

export interface RemoteSearch<T> {
  /** The results of the latest search, its pages appended. */
  results: readonly T[];
  isLoading: boolean;
  /** The next page is loading. */
  isLoadingMore: boolean;
  /** The latest results have another page. */
  hasMore: boolean;
  /** The latest search failed: nothing is listed until the next search. */
  hasFailed: boolean;
  /** The next page failed: the pages shown stay, and `loadMore` asks for that page again. */
  hasFailedMore: boolean;
  /** The query of the latest search. */
  query: string;
  /** The query is too short to search. */
  isTooShort: boolean;
  /** The shortest query that searches. */
  minSearchLength: number;
  /** Searches `query` once typing pauses for the search delay. */
  search: (query: string) => void;
  /** Searches `query` at once, as when a list opens or the source changes. */
  searchNow(query: string): void;
  /** Stops pending work and keeps the results already shown. */
  cancel(): void;
  /** Loads the next page of the latest results, or again the page that failed. */
  loadMore: () => void;
}

const defaultSearchDelay = 240;

/**
 * Runs `load` for one page, as a page: the first page is asked for with the query alone, as a loader
 * without pages expects, and results returned alone are a last page.
 */
export async function loadRemotePage<T>(
  load: RemoteLoader<T>,
  { query, signal, cursor }: { query: string; signal: AbortSignal; cursor?: string | undefined },
): Promise<RemotePage<T>> {
  const result =
    cursor === undefined ? await load(query, signal) : await load(query, signal, cursor);
  return 'items' in result ? result : { items: result };
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
  });
}

/**
 * One search: its query, its source and the pages it has loaded so far. A `cursor` belongs to the
 * search whose page returned it, and `scope` (aborted when a newer search starts) is that search's
 * lifetime.
 */
interface SearchState<T> {
  query: string;
  source: RemoteSource | undefined;
  items: readonly T[];
  cursor: string | undefined;
  status: 'idle' | 'loading' | 'loadingMore' | 'failed' | 'failedMore';
  scope: AbortController;
}

/**
 * Whether the shown results offer their next page: not while searching, after a failed search or
 * after a failed page, which waits for a retry rather than asking again as the end shows.
 */
const canPage = (status: SearchState<unknown>['status']) =>
  status === 'idle' || status === 'loadingMore';

function createState<T>(
  query: string,
  source: RemoteSource | undefined,
  items: readonly T[] = [],
): SearchState<T> {
  return { query, source, items, cursor: undefined, status: 'idle', scope: new AbortController() };
}

/** The search state, read synchronously by the handlers and rendered from React state. */
function useSearchState<T>(source: RemoteSource | undefined) {
  const [state, setState] = useState<SearchState<T>>(() => createState('', source));
  const current = useRef(state);
  const commit = (next: SearchState<T>) => {
    current.current = next;
    setState(next);
  };
  useEffect(() => () => current.current.scope.abort(), []);
  return { state, current, commit };
}

type SearchRef<T> = { current: SearchState<T> };

/**
 * Loads the page after the latest results, or again the page that failed, and appends it while
 * its search is still the latest; a failure keeps the results and their cursor.
 */
async function loadNextPage<T>(
  current: SearchRef<T>,
  commit: (next: SearchState<T>) => void,
  options: {
    run: RemoteLoader<T> | undefined;
    isLatestSource: (source: RemoteSource | undefined) => boolean;
  },
) {
  const from = current.current;
  const { run } = options;
  const canLoad = from.status === 'idle' || from.status === 'failedMore';
  if (!run || !canLoad || from.cursor === undefined || !options.isLatestSource(from.source)) return;
  const isCurrent = () => current.current.scope === from.scope && !from.scope.signal.aborted;
  commit({ ...from, status: 'loadingMore' });
  try {
    const page = await loadRemotePage(run, {
      query: from.query.trim(),
      signal: from.scope.signal,
      cursor: from.cursor,
    });
    if (!isCurrent()) return;
    commit({ ...from, items: [...from.items, ...page.items], cursor: page.cursor, status: 'idle' });
  } catch {
    if (isCurrent()) commit({ ...from, status: 'failedMore' });
  }
}

/**
 * Searches through the caller's loader as the query changes, after a pause in typing, and loads the
 * next page of the results on request. Each search owns its pages: starting another aborts it, and
 * whatever it returns after that is dropped, so only the latest search's pages show and its cursor
 * is only ever passed back with its own query and source. A new source aborts the running search and
 * keeps results without a next page unless this picker scopes them to the source. While a search runs
 * the previous results stay in view without a next page; a failed search lists nothing and reports
 * the failure until the next search. A failed next page keeps the pages already shown and its cursor,
 * so `loadMore` asks for the same page again.
 */
export function useRemoteSearch<T>({
  load,
  source,
  minSearchLength = 1,
  searchDelay = defaultSearchDelay,
  searchOnMount = true,
  isSearchScoped = false,
}: RemoteSearchOptions<T>): RemoteSearch<T> {
  const { state, current, commit } = useSearchState<T>(source);
  const loader = useLatest(load);
  const latestSource = useLatest(source);
  const isCurrent = (scope: AbortController) =>
    current.current.scope === scope && !scope.signal.aborted;
  const cancel = () => {
    const from = current.current;
    if (from.status !== 'loading' && from.status !== 'loadingMore') return;
    from.scope.abort();
    commit(createState(from.query, from.source, from.items));
  };
  const start = async (query: string, isImmediate: boolean) => {
    if (!load) return;
    current.current.scope.abort();
    const trimmed = query.trim();
    if (trimmed.length < minSearchLength) return commit(createState(query, source));
    const next = {
      ...createState(query, source, current.current.items),
      status: 'loading' as const,
    };
    commit(next);
    const { signal } = next.scope;
    try {
      if (!isImmediate) await wait(searchDelay, signal);
      if (!isCurrent(next.scope)) return;
      const page = await loadRemotePage(loader.current ?? load, { query: trimmed, signal });
      if (isCurrent(next.scope))
        commit({ ...next, items: page.items, cursor: page.cursor, status: 'idle' });
    } catch {
      if (isCurrent(next.scope)) commit({ ...next, items: [], status: 'failed' });
    }
  };
  const loadMore = () =>
    void loadNextPage(current, commit, {
      run: loader.current,
      isLatestSource: (from) => from === latestSource.current,
    });
  // Like a list that loads as it mounts, the empty query searches at once where it is long enough.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the first search runs once
  useEffect(() => (searchOnMount ? void start('', true) : undefined), []);
  // A search belongs to the source it ran against: another source ends it and its paging.
  useEffect(() => {
    const from = current.current;
    if (from.source === source) return;
    from.scope.abort();
    commit(createState(from.query, source, isSearchScoped ? [] : from.items));
  }, [source, current, commit, isSearchScoped]);
  const isTooShort = state.query.trim().length < minSearchLength;
  return {
    results: isSearchScoped && state.source !== source ? [] : state.items,
    isLoading: Boolean(load) && state.status === 'loading' && !isTooShort,
    isLoadingMore: state.status === 'loadingMore',
    hasMore:
      state.cursor !== undefined && canPage(state.status) && state.source === source && !isTooShort,
    hasFailed: state.status === 'failed',
    hasFailedMore: state.status === 'failedMore' && state.source === source && !isTooShort,
    query: state.query,
    isTooShort,
    minSearchLength,
    search: (query) => void start(query, false),
    searchNow: (query) => void start(query, true),
    cancel,
    loadMore,
  };
}
