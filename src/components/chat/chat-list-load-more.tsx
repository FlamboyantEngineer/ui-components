'use client';

import { type RefCallback, useMemo, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatListStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { isThenable } from '../../utils/is-thenable.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { refocusItem } from '../../utils/use-carried-focus.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { useLatest } from '../../utils/use-latest.js';
import { LoadMore, type LoadMoreProps } from '../load-more/load-more.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { type ChatListLoadingRows, SkeletonRows } from './chat-list-parts.js';
import { listHooks } from './chat-list-row.js';

/** How many placeholder rows follow the rows while the next conversations load. */
const loadingMoreRowCount = 2;

/**
 * Whether the next conversations are loading, given by the host or while a promise `onLoadMore`
 * returned is unsettled, and the request that tracks it. The promise goes on to the Load more row,
 * which reports its failure.
 */
function useLoadingMore(onLoadMore: LoadMoreProps['onLoadMore'], isLoadingMore: boolean) {
  const [requests, setRequests] = useState(0);
  const load = useMemo(() => {
    if (!onLoadMore) return undefined;
    return () => {
      const result = onLoadMore();
      if (!isThenable(result)) return result;
      setRequests((count) => count + 1);
      return Promise.resolve(result).finally(() => setRequests((count) => count - 1));
    };
  }, [onLoadMore]);
  return { load, isLoadingMore: isLoadingMore || requests > 0 };
}

/**
 * What takes focus once Load more is gone: the row of `key` in the list's body, else its last row,
 * else its grid. Nothing yet, given a listed row that is not drawn (a page past the threshold
 * mounts the list afresh): that row takes focus itself once it is.
 */
function findListedRow(
  body: Element | null,
  key: Key | undefined,
  shown: readonly { id: Key }[],
): HTMLElement | null {
  // A row standing in for an empty list has no key, and cannot take focus.
  const rows = [...(body?.querySelectorAll<HTMLElement>('[role="row"][data-key]') ?? [])];
  const wanted = rows.find((row) => row.dataset['key'] === String(key));
  if (wanted) return wanted;
  if (isHTMLElement(body) && shown.some(({ id }) => id === key)) {
    refocusItem(body, { key: String(key), control: -1, after: [], before: [] });
    return null;
  }
  return rows.at(-1) ?? body?.querySelector<HTMLElement>('[role="grid"]') ?? null;
}

/**
 * Load more with focus that survives the last page: `load` records the row listed last when it was
 * pressed, and when the button leaves with focus on it (the host dropped `onLoadMore`), focus moves
 * to that row, so a keyboard reader carries on from where the new rows start.
 */
function useLoadMoreFocus(load: LoadMoreProps['onLoadMore'], shown: readonly { id: Key }[]) {
  const pressedAfter = useRef<Key | undefined>(undefined);
  // The button sits in the list's body, beside the grid.
  const loadMoreRef = useFocusHandover<HTMLButtonElement>((body) =>
    findListedRow(body, pressedAfter.current, shown),
  );
  const latestLastKey = useLatest(shown.at(-1)?.id);
  const marked = useMemo(() => {
    if (!load) return undefined;
    return () => {
      pressedAfter.current = latestLastKey.current;
      return load();
    };
  }, [load, latestLastKey]);
  return { onLoadMore: marked, loadMoreRef };
}

/** Load more for the shown conversations: whether more load, the request, and its button's ref. */
export function useListLoadMore(
  onLoadMore: LoadMoreProps['onLoadMore'],
  isHostLoadingMore: boolean,
  shown: readonly { id: Key }[],
) {
  const { load, isLoadingMore } = useLoadingMore(onLoadMore, isHostLoadingMore);
  return { isLoadingMore, ...useLoadMoreFocus(load, shown) };
}

/** The Load more row after the rows, while the host has more to load, pending while more load. */
function ListLoadMore({
  onLoadMore,
  onLoadMoreError,
  isLoadingMore,
  ref,
}: Partial<Pick<LoadMoreProps, 'onLoadMore' | 'onLoadMoreError' | 'ref'>> & {
  isLoadingMore: boolean;
}) {
  const strings = useText(chatListStrings, commonStrings, contentStrings);
  if (!onLoadMore) return null;
  return (
    <LoadMore
      ref={ref}
      variant="ghost"
      size="md"
      onLoadMore={onLoadMore}
      onLoadMoreError={onLoadMoreError}
      isPending={isLoadingMore}
      label={isLoadingMore ? strings.loading : undefined}
      pendingLabel={strings.loadingMoreConversations}
      className={listHooks.slotClass('load-more')}
    />
  );
}

/** Placeholder rows after the rows while the next conversations load, and their announcement. */
function LoadingMoreRows({
  isLoadingMore,
  shape,
}: {
  isLoadingMore: boolean;
  shape: ChatListLoadingRows;
}) {
  const strings = useText(chatListStrings, commonStrings, contentStrings);
  // The status stays mounted so a screen reader hears its text when the load starts.
  return (
    <>
      {isLoadingMore ? <SkeletonRows count={loadingMoreRowCount} shape={shape} /> : null}
      <VisuallyHidden role="status">
        {isLoadingMore ? strings.loadingMoreConversations : ''}
      </VisuallyHidden>
    </>
  );
}

/**
 * What follows the rows while the list is not loading: placeholder rows while the next
 * conversations load, then, given `onLoadMore`, the Load more row.
 */
export function ListFooter({
  onLoadMore,
  onLoadMoreError,
  isLoadingMore,
  shape,
  loadMoreRef,
}: Partial<Pick<LoadMoreProps, 'onLoadMore' | 'onLoadMoreError'>> & {
  loadMoreRef: RefCallback<HTMLButtonElement>;
  isLoadingMore: boolean;
  shape: ChatListLoadingRows;
}) {
  return (
    <>
      <LoadingMoreRows isLoadingMore={isLoadingMore} shape={shape} />
      <ListLoadMore
        onLoadMore={onLoadMore}
        onLoadMoreError={onLoadMoreError}
        isLoadingMore={isLoadingMore}
        ref={loadMoreRef}
      />
    </>
  );
}
