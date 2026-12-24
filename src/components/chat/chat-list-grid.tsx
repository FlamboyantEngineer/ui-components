'use client';

// The grid list of a `ChatList`'s conversations, which draws only the rows in view of a long list.

import { type ReactNode, useRef } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { GridList } from '../../primitives/index.js';
import { containedListWidth } from '../../utils/contained-width.js';
import { MeasuredListVirtualizer } from '../../utils/measured-list-virtualizer.js';
import { useCarriedScroll } from '../../utils/use-carried-scroll.js';
import type { RevealLayout } from '../../utils/use-collection-handle.js';
import { useRemountedCollection } from '../../utils/use-remounted-collection.js';
import type { AttributionProps } from '../attribution/attribution.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import type { ChatListMenu } from './chat-list-menu.js';
import { type ChatListLoadingRows, ListEmptyState } from './chat-list-parts.js';
import { type ChatConversation, ChatListRow, listHooks } from './chat-list-row.js';
import type { useConversationSelection } from './use-conversation-selection.js';

/** The height a row of a long list takes until it is measured, in pixels: a title's. */
const estimatedRowHeight = 36;

interface ConversationBodyProps extends AriaLabellingProps {
  /** What scrolls above the rows. */
  heading: ReactNode;
  /** What scrolls below the rows. */
  footer: ReactNode;
  query: string;
  items: Iterable<ChatConversation>;
  selection: ReturnType<typeof useConversationSelection>;
  menu: {
    /** What the rows open the list's menu through. */
    target: ChatListMenu;
    /** The conversation whose menu is open. */
    openKey: string | null;
    /** Whether a conversation has a menu; none has without it. */
    hasMenu: ((conversation: ChatConversation) => boolean) | undefined;
  };
  /** Whether only the rows in view are drawn. */
  isVirtualized: boolean;
  isLoading: boolean;
  loadingRows: ChatListLoadingRows;
  emptyState: ReactNode;
  timeOptions: Pick<AttributionProps, 'fallbackAfterDays' | 'getNow' | 'timeZone'>;
}

/**
 * The scrolling body: the heading, the grid list of rows (all or those in view, marking the search
 * text, or what stands in for them) and the footer.
 */
export function ConversationBody({
  heading,
  footer,
  query,
  items,
  selection,
  menu,
  isLoading,
  loadingRows,
  emptyState,
  timeOptions,
  isVirtualized,
  ...labelling
}: ConversationBodyProps) {
  const { fallbackAfterDays, getNow, timeZone } = timeOptions;
  const layoutRef = useRef<RevealLayout>(null);
  const mode = String(isVirtualized);
  // The body scrolls, not the list, so it keeps the reader's place as the list mounts afresh.
  const bodyRef = useCarriedScroll<HTMLDivElement>(mode, layoutRef);
  const { attachRef } = useRemountedCollection<HTMLDivElement>({
    mode,
    measuresRows: isVirtualized,
    layoutRef,
  });
  return (
    <div {...listHooks.slot('body')} ref={bodyRef}>
      {heading}
      <TextMatchProvider query={query} ignoreAccents>
        <MeasuredListVirtualizer
          layoutRef={layoutRef}
          height={isVirtualized ? estimatedRowHeight : null}
          isMeasured
        >
          <GridList
            {...labelling}
            ref={attachRef}
            {...listHooks.slot('list', { virtualized: isVirtualized })}
            style={isVirtualized ? containedListWidth : undefined}
            items={items}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={selection.selectedKeys}
            onSelectionChange={selection.select}
            dependencies={[menu.hasMenu, menu.openKey, fallbackAfterDays, getNow, timeZone]}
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
                menu={menu.hasMenu?.(conversation) ? menu.target : undefined}
                isMenuOpen={menu.openKey === conversation.id}
                fallbackAfterDays={fallbackAfterDays}
                getNow={getNow}
                timeZone={timeZone}
              />
            )}
          </GridList>
        </MeasuredListVirtualizer>
      </TextMatchProvider>
      {footer}
    </div>
  );
}
