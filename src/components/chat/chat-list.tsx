'use client';

import { type KeyboardEvent, type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, LoadingState, RefProps, Selection } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatListStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { GridList, useFilter } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { memoizeCollection } from '../../utils/memoize-collection.js';
import type { AttributionProps } from '../attribution/attribution.js';
import {
  ContextMenu,
  useMenuController,
  useMenuControllerState,
} from '../context-menu/context-menu.js';
import type { LoadMoreProps } from '../load-more/load-more.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { ListFooter, useListLoadMore } from './chat-list-load-more.js';
import { type ChatListMenu, openRowMenu } from './chat-list-menu.js';
import {
  type ChatListLoadingRows,
  ListEmptyState,
  ListHeader,
  ListHeading,
} from './chat-list-parts.js';
import { type ChatConversation, ChatListRow, listHooks } from './chat-list-row.js';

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
   * matching `conversations`. Without it, the list keeps the conversations whose title or last
   * message contains the text.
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
  /**
   * The `Menu` a row's context menu shows, opened by a secondary click, a long touch, the Context
   * Menu key or Shift+F10. A conversation it returns nothing for keeps the browser's own menu.
   */
  renderContextMenu?: ((conversation: ChatConversation) => ReactNode) | undefined;
  /** Moves focus into the list when it mounts: to the search field when shown, else the selected row, else the first. */
  autoFocus?: boolean | undefined;
}

/** The search text and its setter. The text searches only while its field shows: a hidden field could not clear it. */
function useSearchText(showSearch: boolean) {
  const [typed, setTyped] = useState('');
  return [showSearch ? typed : '', setTyped] as const;
}

/** The conversations the search keeps: all of them while the host searches or the text is blank. */
function useShownConversations(
  { conversations, onSearchChange }: Pick<ChatListProps, 'conversations' | 'onSearchChange'>,
  query: string,
) {
  const { contains } = useFilter({ sensitivity: 'base' });
  const text = query.trim();
  const isHostSearch = onSearchChange !== undefined;
  // Kept between renders: the list renders again as menus open and times move on.
  return useMemo(() => {
    if (isHostSearch || !text) return conversations;
    return conversations.filter(
      (conversation) =>
        contains(conversation.title, text) || contains(conversation.lastMessage ?? '', text),
    );
  }, [conversations, text, isHostSearch, contains]);
}

/**
 * The list's one context menu: the conversation it is open for, whether a conversation has one, the
 * target the rows open it through and the menu itself.
 */
function useConversationMenu(
  renderContextMenu: ChatListProps['renderContextMenu'],
  conversations: readonly ChatConversation[],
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
  const conversation = isOpen ? conversations.find((entry) => entry.id === menuKey) : undefined;
  const content = conversation ? renderContextMenu?.(conversation) : undefined;
  const hasContent = !isEmptyNode(content);
  // A conversation that leaves the list, or loses its menu, takes its open menu with it.
  useEffect(() => {
    if (isOpen && !hasContent) controller.close();
  }, [isOpen, hasContent, controller]);
  return {
    target,
    onKeyDown: renderContextMenu
      ? (event: KeyboardEvent<HTMLElement>) => openRowMenu(target, event)
      : undefined,
    openKey: conversation && hasContent ? conversation.id : null,
    hasMenu: (entry: ChatConversation) => !isEmptyNode(renderContextMenu?.(entry)),
    element: renderContextMenu ? (
      <ContextMenu
        controller={controller}
        aria-label={conversation ? strings.conversationMenu(conversation.title) : undefined}
      >
        {hasContent ? content : null}
      </ContextMenu>
    ) : null,
  };
}

/** The one selected conversation, held by the caller (`selectedKey`) or by the list. */
function useConversationSelection(
  selectedKey: ChatListProps['selectedKey'],
  onSelectionChange: ChatListProps['onSelectionChange'],
) {
  const [ownSelection, setOwnSelection] = useState<string | null>(null);
  const selected = selectedKey === undefined ? ownSelection : selectedKey;
  return {
    selectedKeys: selected === null ? [] : [selected],
    select: (keys: Selection) => {
      const [key] = keys === 'all' ? [] : [...keys];
      if (key === undefined) return;
      setOwnSelection(String(key));
      onSelectionChange?.(String(key));
    },
  };
}

interface ConversationGridProps extends AriaLabellingProps {
  query: string;
  items: readonly ChatConversation[];
  selection: ReturnType<typeof useConversationSelection>;
  menu: ReturnType<typeof useConversationMenu>;
  isLoading: boolean;
  loadingRows: ChatListLoadingRows;
  emptyState: ReactNode;
  timeOptions: Pick<ChatListProps, 'fallbackAfterDays' | 'getNow' | 'timeZone'>;
  /** The host's menu, on which whether each row has a menu depends. */
  renderContextMenu: ChatListProps['renderContextMenu'];
  autoFocus: boolean;
}

/** The grid list of rows, marking the search text, or what stands in for them. */
function ConversationGrid({
  query,
  items,
  selection,
  menu,
  isLoading,
  loadingRows,
  emptyState,
  timeOptions,
  renderContextMenu,
  autoFocus,
  ...labelling
}: ConversationGridProps) {
  const { fallbackAfterDays, getNow, timeZone } = timeOptions;
  return (
    <TextMatchProvider query={query} ignoreAccents>
      <GridList
        {...labelling}
        className={listHooks.slotClass('list')}
        items={items}
        selectionMode="single"
        disallowEmptySelection
        // The one open conversation is never cleared, so Escape goes on to what holds the list.
        escapeKeyBehavior="none"
        autoFocus={autoFocus ? 'first' : undefined}
        selectedKeys={selection.selectedKeys}
        onSelectionChange={selection.select}
        dependencies={[renderContextMenu, menu.openKey, fallbackAfterDays, getNow, timeZone]}
        renderEmptyState={() => (
          <ListEmptyState
            isLoading={isLoading}
            loadingRows={loadingRows}
            isSearching={query.trim() !== ''}
            emptyState={emptyState}
          />
        )}
      >
        {(conversation) => (
          <ChatListRow
            conversation={conversation}
            menu={menu.hasMenu(conversation) ? menu.target : undefined}
            isMenuOpen={menu.openKey === conversation.id}
            fallbackAfterDays={fallbackAfterDays}
            getNow={getNow}
            timeZone={timeZone}
          />
        )}
      </GridList>
    </TextMatchProvider>
  );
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
 * and each row's context menu holds the host's commands for it. Memoized: a parent render with the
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
  autoFocus = false,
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
  const [query, setQuery] = useSearchText(showSearch);
  const shown = useShownConversations({ conversations, onSearchChange }, query);
  const selection = useConversationSelection(selectedKey, onSelectionChange);
  const menu = useConversationMenu(renderContextMenu, shown);
  const { isLoadingMore, ...loadMore } = useListLoadMore(
    onLoadMore,
    loadingState === 'loadingMore',
    shown,
  );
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
    >
      <ListHeader
        query={query}
        onSearch={(value) => {
          setQuery(value);
          onSearchChange?.(value);
        }}
        {...{ onNew, showSearch, autoFocus }}
      />
      <div {...listHooks.slot('body')}>
        <ListHeading id={headingId} heading={heading} />
        <ConversationGrid
          {...{ query, selection, menu, isLoading, loadingRows, emptyState }}
          items={isLoading ? [] : shown}
          aria-label={labelledBy ? undefined : (ariaLabel ?? strings.conversations)}
          aria-labelledby={labelledBy}
          timeOptions={{ fallbackAfterDays, getNow, timeZone }}
          {...{ renderContextMenu }}
          autoFocus={autoFocus && !showSearch}
        />
        {isLoading ? null : (
          <ListFooter
            {...loadMore}
            onLoadMoreError={onLoadMoreError}
            isLoadingMore={isLoadingMore}
            shape={loadingRows}
          />
        )}
      </div>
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
