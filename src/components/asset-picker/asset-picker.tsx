'use client';

import { useEffect, useRef, useState } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, mediaStrings, richTextStrings } from '../../core/strings/index.js';
import {
  type RemoteSearch,
  type RemoteSource,
  useRemoteSearch,
  useRemoteSource,
} from '../../utils/use-remote-search.js';
import { Button } from '../button/button.js';
import { SearchField } from '../search-field/search-field.js';
import { assetPickerHooks as hooks } from './asset-picker-hooks.js';
import type { AssetPickerItem, AssetPickerLoader } from './asset-picker-types.js';
import { AssetResults } from './asset-results.js';

export type { AssetPickerItem, AssetPickerLoader, AssetPickerPage } from './asset-picker-types.js';

export interface AssetPickerProps extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /**
   * Finds the assets matching a query, or with `cursor` the next page; the empty query, searched
   * as the picker mounts, browses, as `loadItems` does on the other pickers. It should stop when
   * `signal` aborts. It may be a new function on every render: the latest one runs, and only
   * `searchKey` starts a new search.
   */
  loadItems: AssetPickerLoader;
  /**
   * Names what `loadItems` searches, such as a folder or a kind of asset: a new value searches the
   * current query again from its first page.
   */
  searchKey?: Key | undefined;
  /** Called with the chosen asset when the reader confirms it. */
  onSelect: (item: AssetPickerItem) => void;
  /** Called when the reader cancels; without it there is no Cancel button. */
  onCancel?: (() => void) | undefined;
  /** Milliseconds to wait after the last keystroke before searching. Defaults to 240. */
  searchDelay?: number | undefined;
}

/**
 * A new source (a new `searchKey`) ends the running search, so the picker searches its current query
 * again from it rather than sitting idle with no results.
 */
function useSearchAgainWith<T>(source: RemoteSource | undefined, search: RemoteSearch<T>) {
  const previousRef = useRef(source);
  useEffect(() => {
    if (previousRef.current === source) return;
    previousRef.current = source;
    search.searchNow(search.query);
  }, [source, search]);
}

/**
 * Browses and searches assets through the caller's `search`, shows them as a grid of thumbnails,
 * and returns the selected asset. The host owns alternative text, sizing and placement.
 */
export function AssetPicker({
  loadItems: load,
  searchKey,
  onSelect,
  onCancel,
  searchDelay,
  className,
  ref,
  ...rest
}: AssetPickerProps) {
  const strings = useText(commonStrings, mediaStrings, richTextStrings);
  const source = useRemoteSource(true, searchKey);
  const search = useRemoteSearch({ load, source, minSearchLength: 0, searchDelay });
  useSearchAgainWith(source, search);
  const [chosenKey, choose] = useState<Key | null>(null);
  const choice =
    chosenKey === null ? undefined : search.results.findLast(({ id }) => id === chosenKey);
  // A search that no longer lists the chosen asset drops it, so Insert never places an asset the
  // reader cannot see; the next page only adds results, so it keeps it.
  if (chosenKey !== null && !choice) choose(null);
  return (
    <div {...rest} {...hooks.root({ className, props: rest })} ref={ref} role="group">
      <SearchField {...hooks.slot('search')} label={strings.assetSearch} onChange={search.search} />
      <AssetResults search={search} chosenKey={chosenKey} onChoose={choose} />
      <div {...hooks.slot('actions')}>
        {onCancel ? <Button onPress={onCancel}>{strings.cancel}</Button> : null}
        <Button
          variant="primary"
          isDisabled={!choice}
          onPress={() => {
            if (choice) onSelect(choice);
          }}
        >
          {strings.insert}
        </Button>
      </div>
    </div>
  );
}
