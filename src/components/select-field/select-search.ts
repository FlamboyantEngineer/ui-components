'use client';

import { useEffect, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import {
  loadRemotePage,
  type RemoteLoader,
  type RemotePage,
  type RemoteSearch,
  useRemoteSearch,
  useRemoteSource,
} from '../../utils/use-remote-search.js';
import { mergeSelectOptions, type SelectFieldOption } from './select-options.js';

/** One page of a search's results; a `cursor` means another page follows. */
export type SelectFieldPage = RemotePage<SelectFieldOption>;

/**
 * Fetches the options matching a query, or with `cursor` the page after the one that returned it; it
 * should stop when `signal` aborts.
 */
export type SelectFieldLoader = RemoteLoader<SelectFieldOption>;

interface SelectSearchOptions {
  loadItems?: SelectFieldLoader | undefined;
  /** Names what `loadItems` searches: a new key searches the latest query again. */
  searchKey?: Key | undefined;
  /** Shortest trimmed query that runs a search. Defaults to 1. */
  minSearchLength?: number | undefined;
  /** Milliseconds to wait after the last keystroke before searching. Defaults to 240. */
  searchDelay?: number | undefined;
}

export interface SelectSearch extends RemoteSearch<SelectFieldOption> {
  /** The field currently searches through a loader. */
  isRemote: boolean;
  /** Every option a search has returned while the field is mounted, so chosen ones keep labels. */
  seen: readonly SelectFieldOption[];
}

/**
 * Searches options through the caller's loader with the shared remote search, remembering every
 * option a search returns. The latest loader always runs; a new `searchKey`, or a loader given where
 * there was none, searches the latest query again from its first page.
 */
export function useSelectSearch({
  loadItems,
  searchKey,
  minSearchLength,
  searchDelay,
}: SelectSearchOptions): SelectSearch {
  const [seen, setSeen] = useState<readonly SelectFieldOption[]>([]);
  const source = useRemoteSource(loadItems !== undefined, searchKey);
  const search = useRemoteSearch<SelectFieldOption>({
    load: loadItems
      ? async (query, signal, cursor) => {
          const page = await loadRemotePage(loadItems, { query, signal, cursor });
          if (!signal.aborted) setSeen((previous) => mergeSelectOptions(page.items, previous));
          return page;
        }
      : undefined,
    source,
    minSearchLength,
    searchDelay,
  });
  const searchedWith = useRef(source);
  // Searching reaches outside React, so a new source searches once it renders.
  useEffect(() => {
    if (searchedWith.current === source) return;
    searchedWith.current = source;
    if (source) search.searchNow(search.query);
  }, [source, search]);
  return { ...search, isRemote: Boolean(loadItems), seen };
}
