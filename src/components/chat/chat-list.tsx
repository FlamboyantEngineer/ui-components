'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, LoadingState, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatListStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { FilterStatus } from '../../utils/filter-status.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { memoizeCollection, useItemSnapshot } from '../../utils/memoize-collection.js';
import { useListVirtualization } from '../../utils/use-list-virtualization.js';
import type { AttributionProps } from '../attribution/attribution.js';
import {
  ContextMenu,
  useMenuController,
  useMenuControllerState,
} from '../context-menu/context-menu.js';
import type { LoadMoreProps } from '../load-more/load-more.js';
import { splitMatchTerms, textMatchesTerms } from '../text-match/match-ranges.js';
import { ConversationBody } from './chat-list-grid.js';
import { ListFooter, useListLoadMore } from './chat-list-load-more.js';
import { type ChatListMenu, openRowMenu } from './chat-list-menu.js';
import { type ChatListLoadingRows, ListHeader, ListHeading } from './chat-list-parts.js';
import { type ChatConversation, listHooks } from './chat-list-row.js';
import { chatMatchOptions } from './chat-model.js';
import { useConversationSelection } from './use-conversation-selection.js';

export interface ChatListProps
  extends
    RefProps<HTMLDivElement>,
    BaseProps,
    AriaLabellingProps,
    Pick<AttributionProps, 'fallbackAfterDays' | 'getNow' | 'timeZone'> {
  /** The conversations, in the order to list them. */
  conversations: readonly ChatConversation[];
  /** The open conversation's id, controlled (`null` for none). Left out, the list keeps it. */
  selectedKey?: string | null | undefined;
  /** Called with the id of the conversation the reader opens. */
  onSelectionChange?: ((id: string) => void) | undefined;
  /**
   * Called with the search text as it changes, for a host that searches itself and passes the
   * matching `conversations`. Without it, the list keeps the conversations whose title and last
   * message hold every word of the text.
   */
  onSearchChange?: ((query: string) => void) | undefined;
  /** Shows the search field above the rows. */
  showSearch?: boolean | undefined;
  /** Starts a new conversation. Shows the New chat row. */
  onNew?: (() => void) | undefined;
  /** A heading above the rows, such as "Recents", which names the list unless a label is given. */
  heading?: ReactNode;
  /**
   * Requests the next conversations. Shows a Load more row below the rows; leave it out once there
   * are no more. A returned promise keeps the row pending until it settles.
   */
  onLoadMore?: LoadMoreProps['onLoadMore'];
  /** Asks the stylesheet to fade the last rows toward the Load more row (`data-edge-fades`). Defaults to `false`. */
  showEdgeFades?: boolean | undefined;
  /** Receives a failed `onLoadMore`, a throw or a rejected promise; without it the error is rethrown. */
  onLoadMoreError?: LoadMoreProps['onLoadMoreError'];
  /**
   * What is loading: `loading` while the conversations are fetched puts placeholder rows in their
   * place; `loadingMore` while the next ones load adds placeholder rows after the rows and keeps the
   * Load more row pending, as a promise `onLoadMore` returns does until it settles.
   */
  loadingState?: LoadingState | undefined;
  /**
   * The shape of the placeholder rows: `titles` a title line, `icons` an icon and a title, `avatars`
   * an avatar, a title and a last message. Defaults to `titles`.
   */
  loadingRows?: ChatListLoadingRows | undefined;
  /** Shown while there are no conversations. Defaults to the provider's `noConversations` string. */
  emptyState?: ReactNode;
  /** Renders the menu for the open row only. */
  renderContextMenu?: ((conversation: ChatConversation) => ReactElement) | undefined;
  /** Rows returning false keep the browser's own menu. Defaults to all rows with a renderer. */
  hasContextMenu?: ((conversation: ChatConversation) => boolean) | undefined;
}

const noConversations: readonly ChatConversation[] = [];
const allowEveryRow = () => true;

/**
 * The search text and what takes it as it is typed. The text searches only while its field shows: a
 * hidden field could not clear it.
 */
function useSearchText(showSearch: boolean, onSearchChange: ChatListProps['onSearchChange']) {
  const [typed, setTyped] = useState('');
  const onSearch = (value: string) => {
    setTyped(value);
    onSearchChange?.(value);
  };
  return [showSearch ? typed : '', onSearch] as const;
}

/** The conversations the search keeps: all of them while the host searches or the text is blank. */
function useShownConversations(
  items: readonly ChatConversation[],
  query: string,
  isHostSearch: boolean,
) {
  const conversations = useItemSnapshot(items);
  const text = query.trim();
  // Kept between renders: the list renders again as menus open and times move on.
  return useMemo(() => {
    if (isHostSearch || !text) return conversations;
    const terms = splitMatchTerms(text, chatMatchOptions);
    return conversations.filter(({ title, lastMessage = '' }) =>
      textMatchesTerms(`${title}\n${lastMessage}`, terms, chatMatchOptions),
    );
  }, [conversations, text, isHostSearch]);
}

/**
 * The list's one context menu: the conversation it is open for, whether a conversation has one, the
 * target the rows open it through and the menu itself.
 */
function useConversationMenu(
  conversations: readonly ChatConversation[],
  {
    renderContextMenu,
    hasContextMenu,
  }: Pick<ChatListProps, 'renderContextMenu' | 'hasContextMenu'>,
) {
  const strings = useText(chatListStrings, commonStrings, contentStrings);
  const controller = useMenuController();
  const { isOpen } = useMenuControllerState(controller);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [target] = useState<ChatListMenu>(() => ({
    controller,
    onOpen: setMenuKey,
    rows: new Map(),
  }));
  const hasMenu = renderContextMenu ? (hasContextMenu ?? allowEveryRow) : undefined;
  const conversation =
    isOpen && hasMenu
      ? conversations.find((entry) => entry.id === menuKey && hasMenu(entry))
      : undefined;
  // A conversation that leaves the list, or loses its menu, takes its open menu with it.
  useEffect(() => {
    if (isOpen && !conversation) controller.close();
  }, [isOpen, conversation, controller]);
  return {
    target,
    onKeyDown: renderContextMenu
      ? (event: KeyboardEvent<HTMLElement>) => openRowMenu(target, event)
      : undefined,
    openKey: conversation?.id ?? null,
    hasMenu,
    element:
      renderContextMenu && (!isOpen || conversation) ? (
        <ContextMenu
          controller={controller}
          aria-label={conversation ? strings.conversationMenu(conversation.title) : undefined}
        >
          {conversation ? renderContextMenu(conversation) : null}
        </ContextMenu>
      ) : null,
  };
}

/**
 * The rows to draw and whether only those in view are, as every long list decides it. While focus is
 * in an open row menu, a list that crosses the threshold keeps the rows it has, so the menu keeps
 * its row; focus in the search field or on Load more, beside the rows, holds nothing.
 */
function useConversationRows(conversations: readonly ChatConversation[]) {
  const { items, isVirtualized, onFocusCapture } = useListVirtualization({
    items: conversations,
    getSectionItems: undefined,
    stickyHeaders: false,
    virtualized: undefined,
  });
  return {
    items,
    isVirtualized,
    onFocusCapture: (event: FocusEvent<HTMLElement>) => {
      const isBeside =
        event.currentTarget.contains(event.target) && !event.target.closest('[role="grid"]');
      if (!isBeside) onFocusCapture(event);
    },
  };
}

/** The root's state attributes: loading, loading more and its rows' shape, more to load, edge fades. */
function listState({
  isLoading,
  isLoadingMore,
  loadingRows,
  onLoadMore,
  showEdgeFades,
}: {
  isLoading: boolean;
  isLoadingMore: boolean;
  loadingRows: ChatListLoadingRows;
  onLoadMore: ChatListProps['onLoadMore'];
  showEdgeFades: boolean;
}) {
  return {
    loading: isLoading,
    loadingMore: !isLoading && isLoadingMore,
    loadingRows: isLoading || isLoadingMore ? loadingRows : undefined,
    hasMore: Boolean(onLoadMore),
    edgeFades: showEdgeFades,
  };
}

/**
 * A list of conversations to open: a New chat row, an optional search field and heading, a React Aria
 * grid list of rows with an icon or avatar, title, marks, activity, time, last message and unread
 * count, then a Load more row. One conversation is selected at a time; arrow keys move between rows,
 * and each row's context menu holds the host's commands for it. Above 100 conversations only the
 * rows in view are drawn. Memoized: a parent render with the
 * same props, `conversations` holding the same objects, draws no row.
 */
export const ChatList = memoizeCollection(function ChatList({
  conversations,
  selectedKey,
  onSelectionChange,
  onSearchChange,
  showSearch = false,
  onNew,
  heading,
  onLoadMore,
  onLoadMoreError,
  showEdgeFades = false,
  loadingState,
  loadingRows = 'titles',
  emptyState,
  renderContextMenu,
  hasContextMenu,
  fallbackAfterDays,
  getNow,
  timeZone,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  className,
  ...rest
}: ChatListProps) {
  const strings = useText(chatListStrings, commonStrings, contentStrings);
  const isLoading = loadingState === 'loading';
  const headingId = useId();
  const hasHeading = !isEmptyNode(heading);
  const [query, onSearch] = useSearchText(showSearch, onSearchChange);
  const items = isLoading ? noConversations : conversations;
  const shown = useShownConversations(items, query, onSearchChange !== undefined);
  const selection = useConversationSelection(selectedKey, onSelectionChange);
  const menu = useConversationMenu(shown, { renderContextMenu, hasContextMenu });
  const { isLoadingMore, ...loadMore } = useListLoadMore(
    onLoadMore,
    loadingState === 'loadingMore',
    shown,
  );
  const rows = useConversationRows(shown);
  const labelledBy = ariaLabelledby ?? (hasHeading && !ariaLabel ? headingId : undefined);
  return (
    <div
      {...rest}
      {...listHooks.root({
        className,
        props: rest,
        data: listState({ isLoading, isLoadingMore, loadingRows, onLoadMore, showEdgeFades }),
      })}
      onKeyDown={menu.onKeyDown}
      onFocusCapture={rows.onFocusCapture}
    >
      <FilterStatus isFilterable={showSearch}>
        <ListHeader query={query} onSearch={onSearch} onNew={onNew} showSearch={showSearch} />
        <ConversationBody
          heading={<ListHeading id={headingId} heading={heading} />}
          footer={
            isLoading ? null : (
              <ListFooter
                {...loadMore}
                onLoadMoreError={onLoadMoreError}
                isLoadingMore={isLoadingMore}
                shape={loadingRows}
              />
            )
          }
          {...{ query, selection, menu, isLoading, loadingRows, emptyState }}
          items={rows.items ?? shown}
          isVirtualized={rows.isVirtualized}
          aria-label={labelledBy ? undefined : (ariaLabel ?? strings.conversations)}
          aria-labelledby={labelledBy}
          timeOptions={{ fallbackAfterDays, getNow, timeZone }}
        />
      </FilterStatus>
      {menu.element}
    </div>
  );
});

export type { ChatListLoadingRows } from './chat-list-parts.js';
export type {
  ChatConversation,
  ChatConversationStatus,
  ChatListParticipant,
} from './chat-list-row.js';
