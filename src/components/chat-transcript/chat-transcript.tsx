'use client';

import { type ReactNode, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { LoadingBoundaryProvider, useLoadingBoundary } from '../../core/loading-boundary.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatStrings, contentStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { requireDefined } from '../../utils/require-defined.js';
import { useBlockedFocus } from '../../utils/use-blocked-focus.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useLatest } from '../../utils/use-latest.js';
import { ScrollRegion } from '../scroll-region/scroll-region.js';
import type { ChatGroupableMessage, ChatSequenceItem } from './chat-grouping.js';
import { TranscriptAnnouncerRegion } from './transcript-announcer.js';
import { TranscriptContext, TranscriptNoticeContext } from './transcript-context.js';
import { transcriptHooks as hooks } from './transcript-hooks.js';
import { collectTranscriptItems } from './transcript-items.js';
import {
  handleTranscriptBlur,
  handleTranscriptFocus,
  handleTranscriptKeyDown,
  handleTranscriptTab,
} from './transcript-keyboard.js';
import {
  renderTranscriptItems,
  TranscriptHistory,
  TranscriptJumpButton,
  TranscriptUnreadBar,
} from './transcript-parts.js';
import type { ChatTranscriptScrollMode } from './transcript-runtime.js';
import { noteWheel } from './transcript-sync.js';
import { type TranscriptModel, type TranscriptRows, useTranscript } from './use-transcript.js';

export type { ChatTranscriptScrollMode } from './transcript-runtime.js';

/** `framed` draws the transcript on its own canvas; `embedded` uses the surface it sits in. */
export type ChatTranscriptPresentation = 'framed' | 'embedded';

export interface ChatTranscriptProps
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /** The messages, usually `ChatMessage` elements with an `id` each, oldest first. */
  children?: ReactNode;
  /** Shown while there are no messages, such as suggested first questions. */
  emptyState?: ReactNode;
  /** Content over the log, outside its scrolling and keyboard navigation. */
  transcriptOverlay?: ReactNode;
  /** Suspend the log, jump controls and read receipts while keeping the overlay available. */
  isTranscriptInert?: boolean | undefined;
  /** `follow` (default) keeps the latest message in view; `anchor` keeps the reader's sent message at the top while the reply fills in below. */
  scrollMode?: ChatTranscriptScrollMode | undefined;
  /** A reply is in progress. In `anchor` mode a steer (a message sent meanwhile into the reply, `isSteer`, or one that stopped it) leaves the view where it is; a message sent to an idle chat, or a queued one going out once the reply finished, glides to the top. */
  isReplying?: boolean | undefined;
  /** `embedded` (default) draws no frame, so the transcript sits directly on its container's surface; `framed` gives it its own bordered canvas. */
  presentation?: ChatTranscriptPresentation | undefined;
  /** Called on Escape from a message, for example to move focus to the composer. */
  onEscape?: (() => void) | undefined;
  /** Called when the reader nears the top while `hasOlder`, to load older messages. */
  onLoadOlder?: (() => void) | undefined;
  /** Older messages remain to be loaded. */
  hasOlder?: boolean | undefined;
  /** Loading the opening history. Clear with the initial rows to display them quietly. */
  isLoadingInitial?: boolean | undefined;
  /** Older messages are loading. */
  isLoadingOlder?: boolean | undefined;
  /** The message to scroll to, mark and focus, such as a search result. */
  highlightedMessageId?: string | undefined;
  /** The first message the reader has not read. */
  firstUnreadId?: string | undefined;
  /** Called with the newest message that has been in view or focused, once it settles. */
  onRead?: ((lastSeenId: string) => void) | undefined;
  /**
   * Called at once with the newest message the reader can see now, whenever it changes, and with
   * `undefined` while they see none: the log inert, the page hidden, or the transcript hidden by
   * its host (a tab, pane or `Activity`) or unmounted.
   */
  onViewChange?: ((newestInViewId: string | undefined) => void) | undefined;
  /** Mount only the messages near the view, for very long histories. */
  virtualized?: boolean | undefined;
  /**
   * Names the conversation shown. Another one starts the transcript over, with its place, paging,
   * read state and timers, even where the new messages reuse ids or dates. While it stays the
   * same, a first message that gets its stored id keeps its place.
   */
  conversationId?: string | undefined;
}

/** The feed of messages: one tab stop, with the keyboard model and the children to draw. */
function TranscriptFeed({
  model,
  isLoadingOlder,
  labelling,
}: {
  model: TranscriptModel;
  isLoadingOlder: boolean;
  labelling: AriaLabellingProps;
}) {
  const { runtime, navigation } = model;
  const { registry, feed } = runtime;
  return (
    <TranscriptContext value={registry}>
      <div
        {...labelling}
        {...hooks.slot('feed')}
        ref={feed}
        role="feed"
        aria-busy={isLoadingOlder || undefined}
        onPointerDownCapture={navigation.cancelPaging}
        onWheelCapture={navigation.cancelPaging}
        onKeyDown={(event) => handleTranscriptKeyDown(event, navigation)}
        onKeyDownCapture={(event) => handleTranscriptTab(event, navigation)}
        onFocus={(event) => handleTranscriptFocus(event, navigation)}
        onBlur={(event) => handleTranscriptBlur(event, navigation)}
      >
        <TranscriptNoticeContext value={model.notice}>
          {renderTranscriptItems(model)}
        </TranscriptNoticeContext>
      </div>
    </TranscriptContext>
  );
}

/** The feed's labelling: the caller's, named by the provider's `conversation` string by default. */
function useFeedLabelling(labelling: AriaLabellingProps): AriaLabellingProps {
  const strings = useText(chatStrings, contentStrings);
  const { 'aria-label': ariaLabel, 'aria-labelledby': labelledBy } = labelling;
  return {
    'aria-labelledby': labelledBy,
    'aria-describedby': labelling['aria-describedby'],
    'aria-details': labelling['aria-details'],
    'aria-label': labelledBy ? ariaLabel : (ariaLabel ?? strings.conversation),
  };
}

/** Only the viewport is inert. Its siblings, including the host's overlay, stay reachable. */
function TranscriptLog({ model, props }: { model: TranscriptModel; props: ChatTranscriptProps }) {
  const { hasOlder, isLoadingOlder = false, scrollMode, emptyState } = props;
  const { viewport, spacer } = model.runtime;
  const labelling = useFeedLabelling(props);
  return (
    <ScrollRegion
      ref={viewport}
      className={hooks.slotClass('log')}
      inert={props.isTranscriptInert}
      onScroll={model.onScroll}
    >
      {hasOlder || isLoadingOlder ? <TranscriptHistory isLoading={isLoadingOlder} /> : null}
      {model.items.length === 0 ? (
        emptyState ? (
          <div {...hooks.slot('empty')}>{emptyState}</div>
        ) : null
      ) : (
        <TranscriptFeed model={model} isLoadingOlder={isLoadingOlder} labelling={labelling} />
      )}
      {scrollMode === 'anchor' ? <div {...hooks.slot('spacer')} ref={spacer} /> : null}
    </ScrollRegion>
  );
}

/** A pending delay follows handler replacements, but stops while reporting is unavailable. */
function useReadHandler(onRead: ChatTranscriptProps['onRead']): ChatTranscriptProps['onRead'] {
  const { isSuspended } = useLoadingBoundary();
  const latest = useLatest(onRead);
  return onRead && !isSuspended ? (id) => latest.current?.(id) : undefined;
}

/** The latest view handler, so replacing it reports nothing again. */
function useViewHandler(
  onViewChange: ChatTranscriptProps['onViewChange'],
): ChatTranscriptProps['onViewChange'] {
  const latest = useLatest(onViewChange);
  return onViewChange ? (id) => latest.current?.(id) : undefined;
}

/** The transcript of one conversation; `ChatTranscript` starts it over for another. */
function TranscriptView({
  items,
  renderAt,
  ...props
}: Omit<ChatTranscriptProps, 'children'> & TranscriptRows) {
  const { ref, id, className, transcriptOverlay, isLoadingInitial } = props;
  const { scrollMode = 'follow', presentation = 'embedded', virtualized = false } = props;
  const { hasOlder = false, isLoadingOlder = false, isTranscriptInert: isInert = false } = props;
  const [rootRef, setRoot] = useForwardedRef(ref);
  const model = useTranscript({
    rootRef,
    items: isLoadingInitial ? [] : items,
    renderAt,
    scrollMode,
    isNamed: props.conversationId !== undefined,
    isReplying: Boolean(props.isReplying),
    onEscape: props.onEscape,
    onLoadOlder: isLoadingInitial ? undefined : props.onLoadOlder,
    hasOlder,
    isLoadingOlder,
    highlightedMessageId: props.highlightedMessageId,
    firstUnreadId: props.firstUnreadId,
    onRead: useReadHandler(props.onRead),
    onViewChange: useViewHandler(props.onViewChange),
    virtualized,
    isInert,
  });
  const isEmpty = model.items.length === 0;
  const { ui, runtime } = model;
  const { viewport } = runtime;
  const holdFocus = useBlockedFocus({ rootRef, contentRef: viewport, isBlocked: isInert });
  const handoverRef = useFocusHandover<HTMLElement>(() => rootRef.current);
  const data = { presentation, empty: isEmpty, virtualized, inert: isInert };
  return (
    <div
      ref={setRoot}
      {...hooks.root({ className, props, data })}
      id={id}
      tabIndex={-1}
      // Heard after the glide's own listener on the viewport, which this wheel may have stopped.
      onWheel={(event) => noteWheel(runtime, event)}
    >
      {!isInert && ui.isUnreadAbove && model.unreadCount > 0 ? (
        <TranscriptUnreadBar
          ref={handoverRef}
          count={model.unreadCount}
          onJump={model.jumpToUnread}
        />
      ) : null}
      <LoadingBoundaryProvider isSuspended={isInert} holdFocus={holdFocus}>
        <TranscriptLog model={model} props={props} />
      </LoadingBoundaryProvider>
      {!isInert && ui.isAway ? (
        <TranscriptJumpButton
          ref={handoverRef}
          count={ui.unseenCount}
          onJump={model.jumpToLatest}
        />
      ) : null}
      <TranscriptAnnouncerRegion text={model.announcement} />
      {isEmptyNode(transcriptOverlay) ? null : (
        <div {...hooks.slot('overlay')} ref={handoverRef}>
          {transcriptOverlay}
        </div>
      )}
    </div>
  );
}

// A settled history starts with the same bounded window as an initially populated transcript.
function viewKey(conversationId?: string, loading = false) {
  return JSON.stringify([conversationId, loading]);
}

interface ChatSequenceTranscriptProps<M extends ChatGroupableMessage> extends Omit<
  ChatTranscriptProps,
  'children'
> {
  sequence: readonly ChatSequenceItem<M>[];
  renderItem: (item: ChatSequenceItem<M>, index: number) => ReactNode;
}

/** Chat supplies an ordered sequence, so only the mounted rows need React elements. */
export function ChatSequenceTranscript<M extends ChatGroupableMessage>({
  sequence,
  renderItem,
  ...props
}: ChatSequenceTranscriptProps<M>) {
  const items = useMemo(
    () => sequence.map(({ key, kind }) => ({ key, isPart: kind !== 'message' })),
    [sequence],
  );
  return (
    <TranscriptView
      key={viewKey(props.conversationId, props.isLoadingInitial)}
      items={items}
      renderAt={(index) => renderItem(requireDefined(sequence[index]), index)}
      {...props}
    />
  );
}

/**
 * A conversation: a `feed` of messages, one tab stop, that follows the latest message (or
 * anchors the reader's sent message at the top), keeps the reader's place as older history loads,
 * announces new messages through its own live region, marks the unread and can virtualize a very
 * long history. A new `conversationId` starts it over.
 */
export function ChatTranscript({ children, ...props }: ChatTranscriptProps) {
  const items = useMemo(() => collectTranscriptItems(children), [children]);
  return (
    <TranscriptView
      key={viewKey(props.conversationId, props.isLoadingInitial)}
      items={items}
      {...props}
    />
  );
}

export { ChatDateSeparator } from './chat-date-separator.js';
export type { ChatSequenceItem } from './chat-grouping.js';
export { groupChatMessages } from './chat-grouping.js';
export type {
  ChatMessageAuthor,
  ChatMessageDelivery,
  ChatMessageGroupPosition,
  ChatMessageOrigin,
  ChatMessageProps,
  ChatMessageStatus,
  ChatMessageTimePlacement,
  ChatMessageVariant,
  ChatMessageWidth,
} from './chat-message.js';
export { ChatMessage } from './chat-message.js';
export type { ChatQuoteData, ChatQuoteProps } from './chat-quote.js';
export { ChatQuote } from './chat-quote.js';
export type { ChatReader } from './chat-read-receipts.js';
export { ChatReadReceipts } from './chat-read-receipts.js';
export { ChatTypingIndicator } from './chat-typing-indicator.js';
export { ChatUnreadDivider } from './chat-unread-divider.js';
export type { TranscriptNotice } from './transcript-announcer.js';
export { useTranscriptNotice } from './transcript-context.js';
