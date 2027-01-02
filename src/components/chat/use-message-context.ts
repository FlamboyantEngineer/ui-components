'use client';

import {
  isValidElement,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import type { ChatComposerConfig } from './chat.js';
import type { ChatCommandHandlers, ChatEmojiOptions } from './chat-commands.js';
import type { ChatComposerOptions } from './chat-composer.js';
import type { ChatFeedback, ChatMessageMenuIcons } from './chat-message-actions.js';
import type { ChatMessageContext, ChatPartOptions } from './chat-message-view.js';
import type { ChatParticipantIndex, ChatThinkingUntil } from './chat-model.js';
import type { ChatPartsProps } from './chat-parts.js';
import type { ChatState } from './use-chat-state.js';

/** The chat props every message reads. */
export interface ChatMessageOptions
  extends
    Omit<ChatPartOptions, 'images'>,
    Pick<ChatPartsProps, 'toolRenderers' | 'toolGroupLabels' | 'renderPart' | 'getReference'>,
    Pick<ChatComposerOptions, 'conversationId'>,
    ChatEmojiOptions {
  currentUserId: string;
  composer?: ChatComposerConfig | undefined;
  getNow?: (() => Date) | undefined;
  /**
   * How images in the messages show: `link` (the default) loads nothing, each image a link to its
   * source; `show` loads them, for a host that trusts or proxies its images.
   */
  messageImages?: MarkupImagePolicy | undefined;
  /**
   * Draws people's messages with the line breaks they typed, also where their text is Markdown
   * (UIC-MARKDOWN-1.17): the reader's, and everyone's but an assistant's. Defaults to `false`.
   */
  writtenLineBreaks?: boolean | undefined;
  onRetry?: ((messageId: string) => void) | undefined;
  /** Offer Copy for completed messages with text. Defaults to whether `onCopy` is supplied. */
  allowsCopy?: boolean | undefined;
  /** Called with the message ID after its text reaches the clipboard. */
  onCopy?: ((messageId: string) => void) | undefined;
  onFeedback?: ((messageId: string, feedback: ChatFeedback) => void) | undefined;
  feedbackReasons?: readonly string[] | undefined;
  /**
   * Icons for each message menu's commands, by command, as `ChatMessageActionsMenu`'s `menuIcons`.
   * Compared by what it holds, so a map written inline keeps the messages.
   */
  messageMenuIcons?: ChatMessageMenuIcons | undefined;
  onReact?: ((messageId: string, emoji: string, isReacted: boolean) => void) | undefined;
  onDelete?: ((messageId: string) => void) | undefined;
  /** What a reply that streams says while the assistant thinks, unless it says what it is doing. Defaults to "Thinking…". */
  thinkingText?: string | undefined;
  /**
   * Omitted gives text only while thinking and the busy indicator while writing; `true` shows the
   * busy indicator; `null` gives text only; a supplied node replaces it.
   */
  thinkingIcon?: ReactNode;
  /** Until what a reply's thinking line shows: its first `content`, its `text` or its `end`. Defaults to `text`. */
  thinkingUntil?: ChatThinkingUntil | undefined;
}

/** One stay in a conversation, told from the next by its identity. */
interface ChatVisit {
  conversationId: string | undefined;
}

/** The visit of a callback that belongs to the chat, whatever conversation it shows. */
const everyVisit: ChatVisit = { conversationId: undefined };

/** No schemes beside the default ones. */
const noSchemes: readonly string[] = [];

/**
 * `callback` while it is given, as one function that calls the latest render's, so a callback
 * written inline keeps every message from rendering again. A call held by a renderer or a clipboard
 * write only reaches its own `visit`.
 */
function useVisitCallback<Args extends unknown[], Result>(
  callback: ((...args: Args) => Result) | undefined,
  visit: ChatVisit,
): ((...args: Args) => Result | undefined) | undefined {
  const latest = useRef<{ visit: ChatVisit; callback: typeof callback } | null>(null);
  useLayoutEffect(() => {
    latest.current = { visit, callback };
    return () => {
      latest.current = null;
    };
  });
  const isGiven = callback !== undefined;
  return useMemo(() => {
    if (!isGiven) return undefined;
    return (...args) =>
      latest.current?.visit === visit ? latest.current.callback?.(...args) : undefined;
  }, [isGiven, visit]);
}

/** The command handlers: each present while its callback is, calling the latest callback. */
function useCommandHandlers(
  options: ChatMessageOptions,
  { startEdit, startReply }: ChatState,
  visit: ChatVisit,
): ChatCommandHandlers {
  const composer = options.composer?.isDisabled ? undefined : options.composer;
  const edit = useCallback((id: string) => startEdit({ kind: 'message', id }), [startEdit]);
  return useShallowStable({
    copy: useVisitCallback(options.onCopy, visit),
    feedback: useVisitCallback(options.onFeedback, visit),
    reply: composer?.allowsReply ? startReply : undefined,
    react: useVisitCallback(options.onReact, visit),
    edit: composer?.onEdit ? edit : undefined,
    delete: useVisitCallback(options.onDelete, visit),
  });
}

/** The emoji options, the lists compared by what they hold. */
function useEmojiOptions(options: ChatMessageOptions): ChatEmojiOptions {
  const load = useVisitCallback(options.loadEmoji, everyVisit);
  return useShallowStable({
    customEmoji: useShallowStable(options.customEmoji),
    recentEmoji: useShallowStable(options.recentEmoji),
    onRecentEmojiChange: useVisitCallback(options.onRecentEmojiChange, everyVisit),
    loadEmoji: useMemo(() => load && (() => load() ?? Promise.resolve([])), [load]),
  });
}

/** Whether two nodes draw the same: the same value, or elements of one type and key whose props do. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- compares values of any type by identity or structure.
function isSameNode(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((node, at) => isSameNode(node, right[at]));
  }
  if (!isValidElement<object>(left)) return false;
  if (!isValidElement<object>(right)) return false;
  if (left.type !== right.type || left.key !== right.key) return false;
  const leftProps = Object.entries(left.props);
  const rightProps = new Map(Object.entries(right.props));
  if (leftProps.length !== rightProps.size) return false;
  return leftProps.every(
    ([key, value]) => rightProps.has(key) && isSameNode(value, rightProps.get(key)),
  );
}

/** `node`, or the one an earlier render passed while it draws the same, such as `<Spinner />`. */
function useSameNode(node: ReactNode): ReactNode {
  return useEqualValue(node, isSameNode);
}

/** The part options, each callback present while the chat's is and calling the latest render's. */
function usePartOptions(options: ChatMessageOptions, visit: ChatVisit): ChatPartOptions {
  const { textFormat, math, renderMath, expandsActivity, questionAnsweredMark, webLinks } = options;
  return useShallowStable({
    onApprove: useVisitCallback(options.onApprove, visit),
    onDeny: useVisitCallback(options.onDeny, visit),
    onAlwaysAllow: useVisitCallback(options.onAlwaysAllow, visit),
    onAnswerQuestion: useVisitCallback(options.onAnswerQuestion, visit),
    onDismissQuestion: useVisitCallback(options.onDismissQuestion, visit),
    onApplyCode: useVisitCallback(options.onApplyCode, visit),
    textFormat,
    math,
    renderMath,
    images: options.messageImages,
    webLinks,
    linkSchemes: useStableArray(options.linkSchemes ?? noSchemes),
    expandsActivity,
    questionAnsweredMark,
    // Compared by what it holds, so a map written inline keeps the messages.
    toolGlyphs: useShallowStable(options.toolGlyphs),
    animatedToolGlyphs: options.animatedToolGlyphs,
  });
}

/**
 * What every message shares. It keeps its identity while the chat's options say the same, whatever
 * the identity of its callbacks and however its `thinkingIcon` element is created, so a streamed
 * token re-renders the streaming message only.
 */
export function useMessageContext(
  options: ChatMessageOptions,
  state: ChatState,
  {
    participants,
    isAssistantChat,
    isVoiceHeard = false,
  }: { participants: ChatParticipantIndex; isAssistantChat: boolean; isVoiceHeard?: boolean },
): ChatMessageContext {
  const { conversationId, currentUserId, thinkingText, thinkingUntil = 'text' } = options;
  const visit = useMemo<ChatVisit>(() => ({ conversationId }), [conversationId]);
  return useShallowStable({
    handlers: useCommandHandlers(options, state, visit),
    allowsCopy: options.allowsCopy,
    currentUserId,
    isAssistantChat,
    participants,
    feedbackReasons: useShallowStable(options.feedbackReasons),
    emoji: useEmojiOptions(options),
    conversationId,
    parts: usePartOptions(options, visit),
    writtenLineBreaks: options.writtenLineBreaks ?? false,
    onRetry: useVisitCallback(options.onRetry, visit),
    messageMenuIcons: useShallowStable(options.messageMenuIcons),
    thinkingText,
    thinkingIcon: useSameNode(options.thinkingIcon),
    thinkingUntil,
    onQuotePress: state.jumpTo,
    onExpandedPartsChange: state.setExpandedParts,
    isVoiceHeard,
  });
}
