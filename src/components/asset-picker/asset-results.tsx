'use client';

import type { Key } from '../../core/props.js';
import { useStrings } from '../../core/provider.js';
import type { RemoteSearch } from '../../utils/use-remote-search.js';
import { Button } from '../button/button.js';
import { CardGrid, CardGridItem } from '../card/card.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { Image } from '../image/image.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { assetPickerHooks as hooks } from './asset-picker-hooks.js';
import type { AssetPickerItem } from './asset-picker-types.js';

interface AssetResultsProps {
  search: RemoteSearch<AssetPickerItem>;
  chosenKey: Key | null;
  onChoose: (item: AssetPickerItem) => void;
}

/**
 * The search's assets as a single-selection grid of thumbnails with their names; choosing one
 * reports it, and the grid asks for the next page as its end scrolls into view. A next page that
 * failed is said below the grid, with a retry.
 */
export function AssetResults({ search, chosenKey, onChoose }: AssetResultsProps) {
  const strings = useStrings();
  const variant = search.isLoading ? 'loading' : search.hasFailed ? 'error' : 'empty';
  const description = {
    loading: strings.loading,
    error: strings.searchFailed,
    empty: strings.assetsEmpty,
  }[variant];
  return (
    <>
      <VisuallyHidden role="status">
        {search.isLoading || search.results.length === 0 ? description : ''}
      </VisuallyHidden>
      <CardGrid
        {...hooks.slot('results')}
        aria-label={strings.assetResults}
        items={search.results}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={chosenKey === null ? [] : [chosenKey]}
        onSelectionChange={(keys: 'all' | Set<Key>) => {
          const [key] = keys === 'all' ? [] : [...keys];
          const item = search.results.findLast((asset) => asset.id === key);
          if (item) onChoose(item);
        }}
        onLoadMore={search.hasMore ? search.loadMore : undefined}
        isLoadingMore={search.isLoadingMore}
        emptyState={<EmptyState variant={variant} size="sm" description={description} />}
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
          <span role="status">{strings.searchFailed}</span>
          <Button size="sm" variant="ghost" onPress={search.loadMore}>
            {strings.retry}
          </Button>
        </div>
      ) : null}
    </>
  );
}
