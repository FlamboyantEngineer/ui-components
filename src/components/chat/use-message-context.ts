'use client';

import { isValidElement, type ReactNode, useMemo } from 'react';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { useLatest } from '../../utils/use-latest.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import type { ChatCommandHandlers, ChatEmojiOptions } from './chat-commands.js';
import type { ChatComposerOptions } from './chat-composer.js';
import { responseConversation } from './chat-controller-state.js';
import type { ChatFeedback, ChatMessageMenuIcons } from './chat-message-actions.js';
import type { ChatMessageContext, ChatPartOptions } from './chat-message-view.js';
import type { ChatParticipantIndex, ChatThinkingUntil } from './chat-model.js';
import type { ChatPartsProps } from './chat-parts.js';
import type { ChatState } from './use-chat-state.js';

/** The chat props every message reads. */
export interface ChatMessageOptions
  extends
    ChatPartOptions,
    Pick<ChatPartsProps, 'toolRenderers' | 'renderPart' | 'getReference'>,
    Pick<ChatComposerOptions, 'conversationId' | 'onEdit' | 'allowsReply'>,
    ChatEmojiOptions {
  currentUserId: string;
  getNow?: (() => Date) | undefined;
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

const noReasons: readonly string[] = [];
const noIcons: ChatMessageMenuIcons = {};
const noCustom: NonNullable<ChatEmojiOptions['customEmoji']> = [];
const noRecent: NonNullable<ChatEmojiOptions['recentEmoji']> = [];
const noGlyphs: NonNullable<ChatPartOptions['toolGlyphs']> = {};

/** The command handlers: each present while its callback is, calling the latest callback. */
function useCommandHandlers(options: ChatMessageOptions, state: ChatState): ChatCommandHandlers {
  const latest = useLatest(options);
  const { startEdit, startReply } = state;
  const has = [
    options.onCopy,
    options.onFeedback,
    options.onReact,
    options.onEdit,
    options.onDelete,
  ].map((callback) => callback !== undefined);
  const [copy, feedback, react, edit, remove] = has;
  const reply = options.allowsReply === true;
  return useMemo(
    () => ({
      copy: copy ? (id: string) => latest.current.onCopy?.(id) : undefined,
      feedback: feedback
        ? (id: string, rating: ChatFeedback) => latest.current.onFeedback?.(id, rating)
        : undefined,
      reply: reply ? startReply : undefined,
      react: react
        ? (id: string, emoji: string, isReacted: boolean) =>
            latest.current.onReact?.(id, emoji, isReacted)
        : undefined,
      edit: edit ? (id: string) => startEdit({ kind: 'message', id }) : undefined,
      delete: remove ? (id: string) => latest.current.onDelete?.(id) : undefined,
    }),
    [copy, feedback, reply, react, edit, remove, latest, startEdit, startReply],
  );
}

/**
 * The emoji options: the lists compared by what they hold and `onRecentEmojiChange` and `loadEmoji`
 * calling the latest render's, so lists and callbacks written inline keep every message from
 * rendering again.
 */
function useEmojiOptions(options: ChatMessageOptions): ChatEmojiOptions {
  const latest = useLatest(options);
  const hasRecentChange = options.onRecentEmojiChange !== undefined;
  const hasLoader = options.loadEmoji !== undefined;
  const onRecentEmojiChange = useMemo(
    () =>
      hasRecentChange
        ? (recent: string[]) => latest.current.onRecentEmojiChange?.(recent)
        : undefined,
    [hasRecentChange, latest],
  );
  const loadEmoji = useMemo(
    () => (hasLoader ? () => latest.current.loadEmoji?.() ?? Promise.resolve([]) : undefined),
    [hasLoader, latest],
  );
  const customEmoji = useShallowStable(options.customEmoji ?? noCustom);
  const recentEmoji = useShallowStable(options.recentEmoji ?? noRecent);
  return useShallowStable({
    customEmoji: options.customEmoji && customEmoji,
    recentEmoji: options.recentEmoji && recentEmoji,
    onRecentEmojiChange,
    loadEmoji,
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

/**
 * The part options, each callback present while the chat's is and calling the one of the latest
 * render, so callbacks written inline keep every message that did not change from rendering again.
 */
function usePartOptions(options: ChatMessageOptions): ChatPartOptions {
  const handlers = [
    options.onApprove,
    options.onDeny,
    options.onAlwaysAllow,
    options.onAnswerQuestion,
    options.onDismissQuestion,
    options.onApplyCode,
  ];
  // The controller can reset even when the host keeps the same conversationId and messages.
  const scopes = handlers.map((handler) =>
    handler && responseConversation in handler ? handler[responseConversation] : undefined,
  );
  const conversation = useShallowStable([options.conversationId, ...scopes]);
  const current = useLatest({ options, conversation });
  const [approve, deny, alwaysAllow, answer, dismiss, applyCode] = handlers.map(
    (handler) => handler !== undefined,
  );
  const callbacks = useMemo((): ChatPartOptions => {
    // A custom renderer may keep a bound handler from an earlier conversation.
    const read = () =>
      current.current.conversation === conversation ? current.current.options : undefined;
    return {
      onApprove: approve ? (target) => read()?.onApprove?.(target) : undefined,
      onDeny: deny ? (target, reason) => read()?.onDeny?.(target, reason) : undefined,
      onAlwaysAllow: alwaysAllow ? (target) => read()?.onAlwaysAllow?.(target) : undefined,
      onAnswerQuestion: answer
        ? (target, answers) => read()?.onAnswerQuestion?.(target, answers)
        : undefined,
      onDismissQuestion: dismiss ? (target) => read()?.onDismissQuestion?.(target) : undefined,
      onApplyCode: applyCode
        ? (code, part) => current.current.options.onApplyCode?.(code, part)
        : undefined,
    };
  }, [approve, deny, alwaysAllow, answer, dismiss, applyCode, current, conversation]);
  const { textFormat, expandsActivity, questionAnsweredMark, animatedToolGlyphs } = options;
  // Compared by what it holds, so a map written inline keeps the messages.
  const glyphs = useShallowStable(options.toolGlyphs ?? noGlyphs);
  const toolGlyphs = options.toolGlyphs && glyphs;
  return useShallowStable({
    ...callbacks,
    textFormat,
    expandsActivity,
    questionAnsweredMark,
    toolGlyphs,
    animatedToolGlyphs,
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
  }: { participants: ChatParticipantIndex; isAssistantChat: boolean },
): ChatMessageContext {
  const handlers = useCommandHandlers(options, state);
  const latest = useLatest(options);
  const hasRetry = options.onRetry !== undefined;
  const onRetry = useMemo(
    () => (hasRetry ? (id: string) => latest.current.onRetry?.(id) : undefined),
    [hasRetry, latest],
  );
  const parts = usePartOptions(options);
  const thinkingIcon = useSameNode(options.thinkingIcon);
  const reasons = useShallowStable(options.feedbackReasons ?? noReasons);
  const feedbackReasons = options.feedbackReasons && reasons;
  const icons = useShallowStable(options.messageMenuIcons ?? noIcons);
  const messageMenuIcons = options.messageMenuIcons && icons;
  const emoji = useEmojiOptions(options);
  const { conversationId, currentUserId } = options;
  const { thinkingText, thinkingUntil = 'text' } = options;
  return useShallowStable({
    handlers,
    allowsCopy: options.allowsCopy,
    currentUserId,
    isAssistantChat,
    participants,
    feedbackReasons,
    emoji,
    conversationId,
    parts,
    onRetry,
    messageMenuIcons,
    thinkingText,
    thinkingIcon,
    thinkingUntil,
    onQuotePress: state.jumpTo,
    onExpandedPartsChange: state.setExpandedParts,
  });
}
