'use client';

import { type RefObject, useMemo, useState } from 'react';
import { useNow, useTimeZone } from '../../core/clock.js';
import { HistoryGlyph, SearchGlyph } from '../../core/glyphs.js';
import { Glyph, useText } from '../../core/provider.js';
import type { ChatHistoryAgeUnit } from '../../core/strings/chat-widget.js';
import { chatListStrings, chatWidgetStrings } from '../../core/strings/index.js';
import {
  Autocomplete,
  Input,
  ListBox,
  ListBoxItem,
  Text,
  TextField,
} from '../../primitives/index.js';
import { FilterNotice, FilterStatus } from '../../utils/filter-status.js';
import { leaveComposingSearchKeys } from '../../utils/is-composing-key.js';
import { ListVirtualizer } from '../../utils/list-virtualizer.js';
import { DEFAULT_DROPDOWN_OFFSET } from '../../utils/overlay-defaults.js';
import { readSingleKey } from '../../utils/read-single-key.js';
import { readTimeInstant } from '../../utils/read-time-instant.js';
import { useHighlightKeptInView } from '../../utils/use-highlight-kept-in-view.js';
import { useOpenListVirtualization } from '../../utils/use-open-list-virtualization.js';
import { Button } from '../button/button.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { createTextFilter } from '../text-match/match-ranges.js';
import { chatHooks as hooks } from './chat-hooks.js';
import type { ChatConversation } from './chat-list-row.js';

/** The height a row of a long menu takes until it is measured, in pixels. */
const historyLayout = { estimatedRowSize: 32 };

const minuteMs = 60_000;
const dayMinutes = 24 * 60;

/** How long ago a conversation was active: a unit and the whole number of them. */
interface ChatHistoryAge {
  unit: ChatHistoryAgeUnit;
  count: number;
}

/** Elapsed time in whole units, with 30-day months and 365-day years; the future reads as now. */
export function toHistoryAge(elapsedMs: number): ChatHistoryAge {
  const minutes = Math.max(0, Math.floor(elapsedMs / minuteMs));
  const days = Math.floor(minutes / dayMinutes);
  if (minutes === 0) return { unit: 'now', count: 0 };
  if (minutes < 60) return { unit: 'minute', count: minutes };
  if (days === 0) return { unit: 'hour', count: Math.floor(minutes / 60) };
  if (days < 7) return { unit: 'day', count: days };
  if (days < 30) return { unit: 'week', count: Math.floor(days / 7) };
  if (days < 365) return { unit: 'month', count: Math.floor(days / 30) };
  return { unit: 'year', count: Math.floor(days / 365) };
}

/** Each conversation's age as the menu shows it, or undefined without a readable time. */
function useAges(conversations: readonly ChatConversation[], getNow: (() => Date) | undefined) {
  const strings = useText(chatWidgetStrings);
  const zone = useTimeZone();
  // The menu opens on a press, so the clock is readable by then.
  const now = useNow(getNow)?.getTime() ?? Number.NaN;
  return useMemo(() => {
    const ages = new Map<string, string>();
    for (const { id, time } of conversations) {
      const instant = time ? readTimeInstant(time, zone) : Number.NaN;
      if (Number.isNaN(instant) || Number.isNaN(now)) continue;
      const { unit, count } = toHistoryAge(now - instant);
      ages.set(id, strings.chatHistoryAge(unit, count));
    }
    return ages;
  }, [conversations, zone, now, strings]);
}

/** Whether a title holds every typed term, the terms read once for all the titles of a query. */
function createTitleFilter() {
  let typed = '';
  let isMatch = createTextFilter(typed);
  return (title: string, query: string) => {
    if (query !== typed) isMatch = createTextFilter(query);
    typed = query;
    return isMatch?.(title) ?? true;
  };
}

/** A conversation of the menu: its title and, with a readable time, its age. */
function ChatHistoryRow({
  conversation: { id, title },
  age,
}: {
  conversation: ChatConversation;
  age: string | undefined;
}) {
  return (
    <ListBoxItem id={id} textValue={title} {...hooks.slot('history-item')}>
      <Text slot="label" {...hooks.slot('history-title')}>
        {title}
      </Text>
      {age === undefined ? null : (
        <Text slot="description" {...hooks.slot('history-time')}>
          {age}
        </Text>
      )}
    </ListBoxItem>
  );
}

interface ChatHistoryListProps {
  conversations: readonly ChatConversation[];
  currentId: string | undefined;
  getNow: (() => Date) | undefined;
  onSelect: (conversationId: string) => void;
}

/**
 * The search field over the conversations (React Aria `Autocomplete`): focus stays in the field
 * while the arrow keys move through the matches. A menu that opens with more than 100 conversations
 * draws only the rows in view.
 */
function ChatHistoryList({ conversations, currentId, getNow, onSelect }: ChatHistoryListProps) {
  const strings = useText(chatWidgetStrings, chatListStrings);
  const ages = useAges(conversations, getNow);
  const selectedKeys = currentId === undefined ? [] : [currentId];
  // The menu mounts its list as it opens, so a search or a chat that arrives never swaps the list.
  const isVirtualized = useOpenListVirtualization(conversations.length, { view: 'open' });
  const listRef = useHighlightKeptInView(isVirtualized);
  const [filterTitles] = useState(createTitleFilter);
  const list = (
    <ListBox
      ref={listRef}
      {...hooks.slot('history-list', { virtualized: isVirtualized })}
      aria-label={strings.chatHistory}
      items={conversations}
      selectionMode="single"
      selectedKeys={selectedKeys}
      // Choosing the current conversation deselects it; it still reports that conversation.
      onSelectionChange={(keys) => {
        const key = readSingleKey(keys);
        const id = key === undefined ? currentId : String(key);
        if (id !== undefined) onSelect(id);
      }}
      shouldFocusWrap
      // Escape closes the menu instead of clearing the selection, which would read as a pick.
      escapeKeyBehavior="none"
      autoFocus="first"
      renderEmptyState={({ isEmpty }) => (
        <p {...hooks.slot('history-empty')}>
          {isEmpty && conversations.length > 0 ? (
            <FilterNotice>{strings.noMatchingConversations}</FilterNotice>
          ) : (
            strings.noConversations
          )}
        </p>
      )}
    >
      {(conversation) => (
        <ChatHistoryRow conversation={conversation} age={ages.get(conversation.id)} />
      )}
    </ListBox>
  );
  return (
    <Autocomplete filter={filterTitles}>
      <FilterStatus>
        <TextField
          {...hooks.slot('history-search')}
          aria-label={strings.chatHistorySearch}
          autoFocus
        >
          <Glyph icon={SearchGlyph} className={hooks.slotClass('history-search-icon')} />
          <Input
            {...hooks.slot('history-search-input')}
            type="search"
            placeholder={strings.chatHistorySearch}
            onKeyDownCapture={leaveComposingSearchKeys}
          />
        </TextField>
        {isVirtualized ? (
          <ListVirtualizer layoutOptions={historyLayout}>{list}</ListVirtualizer>
        ) : (
          list
        )}
      </FilterStatus>
    </Autocomplete>
  );
}

interface ChatHistoryMenuProps {
  conversations: readonly ChatConversation[];
  currentId: string | undefined;
  getNow: (() => Date) | undefined;
  /** The element whose end the menu aligns with and whose width it keeps within: the header. */
  anchorRef: RefObject<Element | null>;
  onOpen: (() => void) | undefined;
  onSelect: ((conversationId: string) => void) | undefined;
}

/**
 * The header's history button with its dropdown of recent conversations: a search field above the
 * rows, each its title and age. Picking one reports its id and closes the menu.
 */
export function ChatHistoryMenu({ anchorRef, onOpen, onSelect, ...list }: ChatHistoryMenuProps) {
  const strings = useText(chatWidgetStrings);
  return (
    <PopoverTrigger
      onOpenChange={(isOpen) => {
        if (isOpen) onOpen?.();
      }}
    >
      <Button
        icon={HistoryGlyph}
        label={strings.chatHistory}
        size="sm"
        className={hooks.slotClass('history')}
      />
      <Popover
        triggerRef={anchorRef}
        placement="bottom end"
        offset={DEFAULT_DROPDOWN_OFFSET}
        matchTriggerWidth
        aria-label={strings.chatHistory}
        className={hooks.slotClass('history-menu')}
      >
        {({ close }) => (
          <ChatHistoryList
            {...list}
            onSelect={(id) => {
              close();
              onSelect?.(id);
            }}
          />
        )}
      </Popover>
    </PopoverTrigger>
  );
}
