'use client';

import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { GridListLoadMoreItem } from '../../primitives/index.js';
import { EmptyState } from '../empty-state/empty-state.js';

/** The row after the rows while more load, or that asks for more when it scrolls into view. */
export function ListViewLoader({
  className,
  isLoading,
  onLoadMore,
}: {
  className: string;
  isLoading: boolean;
  onLoadMore: (() => void) | undefined;
}) {
  const strings = useText(commonStrings);
  return (
    <GridListLoadMoreItem
      className={className}
      isLoading={isLoading}
      // React Aria calls it whenever the end is in view; a request already loading waits.
      onLoadMore={isLoading ? undefined : onLoadMore}
    >
      <EmptyState variant="loading" size="sm" description={strings.loading} />
    </GridListLoadMoreItem>
  );
}
