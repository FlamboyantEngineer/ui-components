'use client';

import type { ReactNode, RefCallback } from 'react';
import { useTimeZone } from '../../core/clock.js';
import {
  CheckGlyph,
  ClockGlyph,
  ErrorGlyph,
  EyeGlyph,
  type GlyphComponent,
  RefreshGlyph,
  SuccessGlyph,
} from '../../core/glyphs.js';
import { Glyph, useText } from '../../core/provider.js';
import {
  chatMessageStrings,
  chatVoiceStrings,
  commonStrings,
  contentStrings,
} from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { isFocusableElement } from '../../utils/focus-target.js';
import { formatAbsoluteTime } from '../../utils/relative-time.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { Avatar, splitAvatarIdentity } from '../avatar/avatar.js';
import { Bubble, BubbleContent, type BubbleVariant } from '../bubble/bubble.js';
import { Button } from '../button/button.js';
import { MessageFooter, MessageHeader } from '../message/message.js';
import { RelativeTime } from '../relative-time/relative-time.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type {
  ChatMessageAuthor,
  ChatMessageDelivery,
  ChatMessageOrigin,
  ChatMessageProps,
  ChatMessageVariant,
} from './chat-message.js';
import { chatMessageHooks as hooks } from './chat-message-hooks.js';
import { ChatQuote } from './chat-quote.js';
import { useIsInTranscript, useTranscriptContentRef } from './transcript-context.js';

type ChatMessageBodyProps = Pick<
  ChatMessageProps,
  | 'quote'
  | 'onQuotePress'
  | 'error'
  | 'isEdited'
  | 'isSpoken'
  | 'reactions'
  | 'actions'
  | 'children'
  | 'time'
  | 'getNow'
  | 'deliveryPresentation'
  | 'isDeleted'
> & {
  origin: ChatMessageOrigin;
  variant: ChatMessageVariant;
  isCancelled: boolean;
  delivery: ChatMessageDelivery | undefined;
  onRetry: (() => void) | undefined;
};

const deliveryGlyphs: Record<ChatMessageDelivery, GlyphComponent> = {
  sending: ClockGlyph,
  sent: CheckGlyph,
  delivered: SuccessGlyph,
  read: EyeGlyph,
  failed: ErrorGlyph,
};

/**
 * A message's time as the absolute date and time, for its accessible name, in the reader's zone
 * (`useTimeZone`), so a server render and its hydration agree.
 */
export function useAbsoluteTime(time: string | undefined): string | undefined {
  const { locale } = useLocale();
  const timeZone = useTimeZone();
  return time ? (formatAbsoluteTime(time, locale, { timeZone }) ?? undefined) : undefined;
}

/** The author's avatar, marked and named with their presence when they have one. */
export function ChatMessageAvatar({ author }: { author: ChatMessageAuthor }) {
  const [identity, { status, statusLabel }] = splitAvatarIdentity(author);
  return (
    <Avatar
      {...identity}
      status={status}
      statusLabel={statusLabel}
      size="sm"
      decorative={!status?.trim()}
      className={hooks.slotClass('avatar')}
    />
  );
}

/** The message's time, read relative to now. */
function MessageTime({ time, getNow }: Pick<ChatMessageProps, 'time' | 'getNow'>) {
  return time ? (
    <RelativeTime value={time} getNow={getNow} className={hooks.slotClass('time')} />
  ) : null;
}

/** The author's name (at the start of a group) and the time, when either is shown. */
export function ChatMessageHeader({
  authorName,
  time,
  getNow,
}: Pick<ChatMessageProps, 'time' | 'getNow'> & { authorName: string | undefined }) {
  if (authorName === undefined && !time) return null;
  return (
    <MessageHeader className={hooks.slotClass('header')}>
      {authorName === undefined ? null : <span {...hooks.slot('author')}>{authorName}</span>}
      <MessageTime time={time} getNow={getNow} />
    </MessageHeader>
  );
}

/**
 * The message a Retry left with focus, found from the element Retry sat in: its article, made
 * focusable from script outside a transcript, which gives each message a tab stop of its own.
 */
function focusMessageArticle(parent: Element | null): HTMLElement | null {
  const article = parent?.closest('article');
  if (!isFocusableElement(article)) return null;
  if (!article.hasAttribute('tabindex')) article.tabIndex = -1;
  return article;
}

function RetryButton({
  onRetry,
  ref,
}: {
  onRetry: () => void;
  ref: RefCallback<HTMLButtonElement> | undefined;
}) {
  const strings = useText(chatMessageStrings, commonStrings, contentStrings);
  return (
    <Button
      ref={ref}
      size="sm"
      variant="secondary"
      startIcon={RefreshGlyph}
      className={hooks.slotClass('retry')}
      onPress={() => onRetry()}
    >
      {strings.retry}
    </Button>
  );
}

/**
 * The time placed in the footer, the edited marker, the stopped marker and the delivery status,
 * with Retry for a failed send.
 */
function ChatMessageFooter({
  time,
  getNow,
  isEdited,
  isSpoken,
  isCancelled,
  delivery,
  deliveryPresentation,
  onRetry,
  retryRef,
}: Partial<
  Pick<
    ChatMessageBodyProps,
    | 'time'
    | 'getNow'
    | 'isEdited'
    | 'isSpoken'
    | 'isCancelled'
    | 'delivery'
    | 'deliveryPresentation'
    | 'onRetry'
  > & { retryRef: RefCallback<HTMLButtonElement> }
>) {
  const strings = useText(chatMessageStrings, contentStrings, chatVoiceStrings);
  const timeOnly = !isEdited && !isCancelled && !delivery;
  if (!time && timeOnly && !isSpoken) return null;
  return (
    <MessageFooter {...hooks.slot('footer', { timeOnly })}>
      <MessageTime time={time} getNow={getNow} />
      {isSpoken ? <VisuallyHidden as="span">{strings.chatSpoken}</VisuallyHidden> : null}
      {isEdited ? <span {...hooks.slot('edited')}>{strings.edited}</span> : null}
      {isCancelled ? <span {...hooks.slot('stopped')}>{strings.chatStopped}</span> : null}
      {delivery ? <DeliveryStatus delivery={delivery} presentation={deliveryPresentation} /> : null}
      {delivery === 'failed' && onRetry ? <RetryButton onRetry={onRetry} ref={retryRef} /> : null}
    </MessageFooter>
  );
}

/** A sent message's delivery status: hidden while a fading message sends, else glyph and label. */
function DeliveryStatus({
  delivery,
  presentation,
}: {
  delivery: NonNullable<ChatMessageBodyProps['delivery']>;
  presentation: ChatMessageBodyProps['deliveryPresentation'];
}) {
  const strings = useText(chatMessageStrings);
  if (delivery === 'sending' && presentation === 'fade') {
    return (
      <VisuallyHidden as="span" className={hooks.slotClass('delivery')}>
        {strings.chatDelivery(delivery)}
      </VisuallyHidden>
    );
  }
  return (
    <span {...hooks.slot('delivery')}>
      <Glyph icon={deliveryGlyphs[delivery]} className={hooks.slotClass('delivery-icon')} />
      <span {...hooks.slot('delivery-label')}>{strings.chatDelivery(delivery)}</span>
    </span>
  );
}

/**
 * The bubble a message's content sits in: the reader's own messages on a `secondary` surface at the
 * end, other people's on a `muted` one, and plain messages and notices on a `ghost` one, text on
 * the page.
 */
function toBubbleVariant(origin: ChatMessageOrigin, variant: ChatMessageVariant): BubbleVariant {
  if (variant === 'plain' || origin === 'system') return 'ghost';
  return origin === 'sent' ? 'secondary' : 'muted';
}

/** A slot that renders only when it has content. */
function ChatMessageSlot({
  name,
  children,
}: {
  name: 'reactions' | 'actions';
  children: ReactNode;
}) {
  return children ? <div {...hooks.slot(name)}>{children}</div> : null;
}

/**
 * The message's content in its bubble, with the actions after it, so a stylesheet anchors them to
 * the bubble the reader sees; the transcript announces the content's text alone.
 */
function MessageBubble({
  origin,
  variant,
  actions,
  children,
}: Pick<ChatMessageBodyProps, 'origin' | 'variant' | 'actions' | 'children'>) {
  const contentRef = useTranscriptContentRef();
  return (
    <Bubble
      align={origin === 'sent' ? 'end' : 'start'}
      variant={toBubbleVariant(origin, variant)}
      className={hooks.slotClass('content')}
    >
      <BubbleContent ref={contentRef}>{children}</BubbleContent>
      <ChatMessageSlot name="actions">{actions}</ChatMessageSlot>
    </Bubble>
  );
}

/**
 * Everything a message that is not deleted shows under its header: the quote, the content with its
 * actions, the footer, the error with Retry and the reactions.
 */
export function ChatMessageBody({
  quote,
  onQuotePress,
  error,
  onRetry,
  isEdited,
  isSpoken,
  isCancelled,
  delivery,
  deliveryPresentation,
  reactions,
  actions,
  children,
  isDeleted,
  time,
  getNow,
  origin,
  variant,
}: ChatMessageBodyProps) {
  const strings = useText(chatMessageStrings, commonStrings, contentStrings);
  // A transcript announces the failure through its own live region, once: an alert here would be
  // read again each time a virtualized transcript mounts the message.
  const isInTranscript = useIsInTranscript();
  // Retry leaves once the host sends again or clears the error; focus then goes to the message.
  const retryRef = useFocusHandover<HTMLButtonElement>(focusMessageArticle);
  if (isDeleted)
    return (
      <>
        <MessageBubble origin={origin} variant={variant}>
          {strings.chatMessageDeleted}
        </MessageBubble>
        <ChatMessageFooter time={time} getNow={getNow} />
      </>
    );
  const quotedId = quote?.messageId;
  return (
    <>
      {quote ? (
        <ChatQuote
          authorName={quote.authorName}
          excerpt={quote.excerpt}
          className={hooks.slotClass('quote')}
          onPress={quotedId && onQuotePress ? () => onQuotePress(quotedId) : undefined}
        />
      ) : null}
      <MessageBubble origin={origin} variant={variant} actions={actions}>
        {children}
      </MessageBubble>
      <ChatMessageFooter
        time={time}
        getNow={getNow}
        isEdited={isEdited}
        isSpoken={isSpoken}
        isCancelled={isCancelled}
        delivery={delivery}
        deliveryPresentation={deliveryPresentation}
        onRetry={error ? undefined : onRetry}
        retryRef={retryRef}
      />
      {error ? (
        <div {...hooks.slot('error')}>
          <span role={isInTranscript ? undefined : 'alert'}>{error}</span>
          {onRetry ? <RetryButton onRetry={onRetry} ref={retryRef} /> : null}
        </div>
      ) : null}
      <ChatMessageSlot name="reactions">{reactions}</ChatMessageSlot>
    </>
  );
}
