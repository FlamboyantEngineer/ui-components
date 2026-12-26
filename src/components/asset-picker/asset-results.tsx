'use client';

import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings, mediaStrings } from '../../core/strings/index.js';
import { readSingleKey } from '../../utils/read-single-key.js';
import type { RemoteSearch } from '../../utils/use-remote-search.js';
import { CardGrid, CardGridItem } from '../card/card.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { PickerLoadFailed } from '../field/field.js';
import { Image } from '../image/image.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { assetPickerHooks as hooks } from './asset-picker-hooks.js';
import type { AssetPickerItem } from './asset-picker-types.js';

interface AssetResultsProps {
  search: RemoteSearch<AssetPickerItem>;
  chosenKey: Key | null;
  onChoose: (key: Key) => void;
}

/**
 * The search's assets as a single-selection grid of thumbnails with their names; choosing one
 * reports its key, and the grid asks for the next page as its end scrolls into view. A next page that
 * failed is said below the grid, with a retry.
 */
export function AssetResults({ search, chosenKey, onChoose }: AssetResultsProps) {
  const strings = useText(commonStrings, fieldStrings, mediaStrings);
  const variant = search.isLoading ? 'loading' : search.hasFailed ? 'error' : 'empty';
  const description = {
    loading: strings.loading,
    error: strings.searchFailed,
    empty: strings.assetsEmpty,
  }[variant];
  let status = '';
  if (search.isLoading || search.results.length === 0) status = description;
  else if (search.hasFailedMore) status = strings.searchFailed;
  return (
    <>
      <VisuallyHidden role="status">{status}</VisuallyHidden>
      <CardGrid
        {...hooks.slot('results')}
        aria-label={strings.assetResults}
        items={search.results}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={chosenKey === null ? [] : [chosenKey]}
        onSelectionChange={(keys: 'all' | Set<Key>) => {
          const key = readSingleKey(keys);
          if (key !== undefined) onChoose(key);
        }}
        onLoadMore={search.hasMore ? search.loadMore : undefined}
        loadingState={search.isLoadingMore ? 'loadingMore' : undefined}
        emptyState={
          // The region above says it.
          <EmptyState role="presentation" variant={variant} size="sm" description={description} />
        }
      >
        {(item) => (
          <CardGridItem id={item.id} textValue={item.name} {...hooks.slot('item')}>
            <Image
              {...hooks.slot('thumbnail')}
              src={item.thumbnailSrc}
              alt=""
              fallback={strings.assetThumbnailUnavailable}
            />
            <span {...hooks.slot('name')}>{item.name}</span>
          </CardGridItem>
        )}
      </CardGrid>
      {search.hasFailedMore ? (
        <div {...hooks.slot('load-failed')}>
          <PickerLoadFailed onRetry={search.loadMore} />
        </div>
      ) : null}
    </>
  );
}
