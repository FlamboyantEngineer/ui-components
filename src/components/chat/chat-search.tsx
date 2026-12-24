'use client';

import { type RefObject, useCallback, useEffect, useId, useMemo, useRef } from 'react';
import { SearchGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { chatWidgetStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { useLatest } from '../../utils/use-latest.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { wrapIndex } from '../../utils/wrap-index.js';
import { Button } from '../button/button.js';
import { FindBar, FindBarLandmarkContext } from '../find-bar/find-bar.js';
import type { ChatProps } from './chat.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { findMessageMatches } from './chat-model.js';

interface OpenSearch {
  query: string;
  chosenId?: string;
}

/** The header button's side of the search: whether it is open, its bar and how to turn it. */
export interface SearchToggle {
  isOpen: boolean;
  barId: string;
  ref: RefObject<HTMLButtonElement | null>;
  press: () => void;
}

/** The search within a conversation: its query, the matching messages and the current one. */
interface ChatSearchModel {
  isOpen: boolean;
  query: string;
  /** The ids of the matching messages, oldest first. */
  matches: readonly string[];
  /** The current match, zero-based; -1 without matches. */
  currentIndex: number;
  /** The current match's message, for the transcript to highlight. */
  highlightedId: string | undefined;
  /** What the header's button reads, kept while the search stays open or closed. */
  toggle: SearchToggle;
  close: () => void;
  setQuery: (query: string) => void;
  step: (by: 1 | -1) => void;
  barId: string;
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Moves focus to the current match's message, else back to the toggle, once the bar closes. */
function focusAfterClose(highlightedId: string | undefined, toggle: HTMLButtonElement | null) {
  const messages = toggle?.closest('.ui-chat')?.querySelectorAll<HTMLElement>('.ui-chat-message');
  const message =
    highlightedId && messages
      ? [...messages].find((element) => element.getAttribute('data-message-id') === highlightedId)
      : undefined;
  (message ?? toggle)?.focus();
}

/**
 * Searches the conversation's data rather than its mounted messages, so a virtualized history is
 * searched whole; the newest match is current first, and the steps wrap around.
 */
export function useChatSearch({
  messages,
  conversationId,
  showSearch,
  isTranscriptInert,
}: Pick<
  ChatProps,
  'messages' | 'conversationId' | 'showSearch' | 'isTranscriptInert'
>): ChatSearchModel {
  // The disabled owner is distinct even from an unnamed conversation.
  const [search, setSearch] = useStateFor<OpenSearch | null>(
    showSearch ? conversationId : false,
    null,
  );
  const isOpen = search !== null;
  const query = search?.query ?? '';
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const barId = useId();
  const matches = useMemo(
    () => (isOpen ? findMessageMatches(messages, query) : []),
    [messages, query, isOpen],
  );
  const chosen = search?.chosenId === undefined ? -1 : matches.indexOf(search.chosenId);
  const currentIndex = chosen >= 0 ? chosen : matches.length - 1;
  const highlightedId = matches[currentIndex];
  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);
  const close = () => {
    setSearch(null);
    focusAfterClose(isTranscriptInert ? undefined : highlightedId, toggleRef.current);
  };
  const latestPress = useLatest(() => (isOpen ? close() : setSearch({ query: '' })));
  const press = useCallback(() => latestPress.current(), [latestPress]);
  const toggle = useShallowStable({ isOpen, barId, ref: toggleRef, press });
  return {
    isOpen,
    query,
    matches,
    currentIndex,
    highlightedId,
    barId,
    inputRef,
    toggle,
    close,
    setQuery: (next) => setSearch({ query: next }),
    step: (by) => {
      if (matches.length === 0) return;
      const next = wrapIndex(currentIndex + by, matches.length);
      setSearch({ query, chosenId: matches[next] });
    },
  };
}

/** The button in the header that opens and closes the search. */
export function ChatSearchToggle({ toggle }: { toggle: SearchToggle }) {
  const strings = useText(chatWidgetStrings, commonStrings, contentStrings);
  const { ref, isOpen, barId, press } = toggle;
  return (
    <Button
      ref={ref}
      icon={SearchGlyph}
      label={strings.chatSearch}
      size="sm"
      aria-expanded={isOpen}
      aria-controls={isOpen ? barId : undefined}
      className={hooks.slotClass('search-toggle')}
      onPress={press}
    />
  );
}

/** The find row under the header: the query, the match count, the steps and Close. */
export function ChatSearchBar({ search }: { search: ChatSearchModel }) {
  const strings = useText(chatWidgetStrings, commonStrings, contentStrings);
  if (!search.isOpen) return null;
  return (
    // The find row is part of its component, not a landmark of the page.
    <FindBarLandmarkContext value={false}>
      <FindBar
        id={search.barId}
        label={strings.chatSearch}
        query={search.query}
        onQueryChange={search.setQuery}
        matchCount={search.query.trim() ? search.matches.length : undefined}
        currentIndex={search.currentIndex}
        onNext={() => search.step(1)}
        onPrevious={() => search.step(-1)}
        onClose={search.close}
        inputRef={search.inputRef}
        className={hooks.slotClass('search')}
      />
    </FindBarLandmarkContext>
  );
}
