import { useMemo } from 'react';
import type { ChatProps } from './chat.js';
import { hasAssistant } from './chat-model.js';
import type { ChatPart, ChatPartType } from './chat-part.js';
import type { ChatMessageData } from './chat-parts.js';

/**
 * A ready-made kind of chat. `standard`: two or more people, with or without assistants, talk;
 * nothing that drives an assistant shows. `assistant`: a reader talks with an assistant, without
 * avatars or author names, in the transcript or the header, the assistant's replies plain and full width while
 * the reader's stay in bubbles, its thinking summed up (a Thinking… line until content
 * shows, reasoning and steps closed), with the "+" menu's commands and sending options and the host's model
 * picker. Without a preset every option is the host's to set.
 */
export type ChatPreset = 'standard' | 'assistant';

/** The parts only an assistant's work produces, which a standard chat leaves out. */
const assistantPartTypes: ReadonlySet<ChatPartType> = new Set<ChatPartType>([
  'reasoning',
  'tool-call',
  'question',
  'plan',
  'compaction',
]);

const standardComposer = {
  isPending: false,
  onStop: undefined,
  onSteer: undefined,
  onSendNow: undefined,
  queue: undefined,
  onQueueChange: undefined,
  showSendOptions: false,
  showCommandMenu: false,
  modelPicker: undefined,
  approvalPicker: undefined,
} as const;

const standardRemovals = {
  onFeedback: undefined,
  onApprove: undefined,
  onDeny: undefined,
  onAlwaysAllow: undefined,
  onAnswerQuestion: undefined,
  onDismissQuestion: undefined,
  onApplyCode: undefined,
  toolRenderers: undefined,
  toolGlyphs: undefined,
  toolGroupLabels: undefined,
  streamingCaret: false,
} as const;

/** Each message without its assistant parts, kept while the message object lives. */
const strippedMessages = new WeakMap<ChatMessageData, ChatMessageData>();

/** `message` without the parts of an assistant's work; the same object when it has none. */
function withoutAssistantParts(message: ChatMessageData): ChatMessageData {
  if (!message.parts.some((part) => assistantPartTypes.has(part.type))) return message;
  let stripped = strippedMessages.get(message);
  if (!stripped) {
    stripped = {
      ...message,
      parts: message.parts.filter((part) => !assistantPartTypes.has(part.type)),
    };
    strippedMessages.set(message, stripped);
  }
  return stripped;
}

/** Each message without its updates, kept while the message object lives. */
const messagesWithoutUpdates = new WeakMap<ChatMessageData, ChatMessageData>();

const isUpdate = (part: ChatPart) => part.type === 'text' && part.isUpdate === true;

/** `message` without the assistant's updates; the same object when it has none. */
function withoutUpdates(message: ChatMessageData): ChatMessageData {
  if (!message.parts.some(isUpdate)) return message;
  let stripped = messagesWithoutUpdates.get(message);
  if (!stripped) {
    stripped = { ...message, parts: message.parts.filter((part) => !isUpdate(part)) };
    messagesWithoutUpdates.set(message, stripped);
  }
  return stripped;
}

/** Whether a message without its assistant parts still has something to show. */
function hasContent(message: ChatMessageData): boolean {
  const { parts, status, error, reactions, statusText, isDeleted } = message;
  if (parts.length > 0 || status === 'streaming' || status === 'error') return true;
  return Boolean(error ?? statusText ?? isDeleted) || (reactions?.length ?? 0) > 0;
}

/** The messages of a standard chat: a message that held only an assistant's work leaves too. */
function toStandardMessages(messages: readonly ChatMessageData[]): ChatMessageData[] {
  return messages.flatMap((message) => {
    const stripped = withoutAssistantParts(message);
    return stripped === message || hasContent(stripped) ? [stripped] : [];
  });
}

/** The props of an assistant chat: each of the preset's defaults where the host left it unset. */
function toAssistantProps(props: ChatProps): ChatProps {
  const { composer } = props;
  return {
    ...props,
    showAvatars: props.showAvatars ?? false,
    showAuthorNames: props.showAuthorNames ?? false,
    showHeaderIdentity: props.showHeaderIdentity ?? false,
    sentWidth: props.sentWidth ?? 'inset',
    receivedVariant: props.receivedVariant ?? 'plain',
    receivedWidth: props.receivedWidth ?? 'full',
    thinkingUntil: props.thinkingUntil ?? 'content',
    expandsActivity: props.expandsActivity ?? false,
    composer: composer && {
      ...composer,
      showSendOptions: composer.showSendOptions ?? true,
      showCommandMenu: composer.showCommandMenu ?? true,
      modelPicker: composer.modelPicker && {
        ...composer.modelPicker,
        menuStyle: composer.modelPicker.menuStyle ?? 'submenus',
      },
    },
  };
}

/** A chat's props under its preset, and whether it is an assistant chat. */
interface ChatPresetResult {
  props: ChatProps;
  isAssistantChat: boolean;
}

/**
 * The chat's props under its preset, and whether it is an assistant chat: by its preset, else by an
 * assistant among its participants. Messages keep their identity while they stay the same.
 */
export function useChatPreset(props: ChatProps): ChatPresetResult {
  const { preset, participants, composer, showUpdates = true } = props;
  // A chat that leaves the updates out reads its messages without them: it neither draws, copies,
  // quotes nor searches them (UIC-CHAT-1.13).
  const messages = useMemo(
    () => (showUpdates ? props.messages : props.messages.map(withoutUpdates)),
    [showUpdates, props.messages],
  );
  const standardMessages = useMemo(
    () => (preset === 'standard' ? toStandardMessages(messages) : messages),
    [preset, messages],
  );
  const hasAssistantParticipant = useMemo(() => hasAssistant(participants), [participants]);
  if (preset === 'standard') {
    return {
      props: {
        ...props,
        ...standardRemovals,
        composer: composer && { ...composer, ...standardComposer },
        messages: standardMessages,
        sentWidth: props.sentWidth ?? 'inset',
        receivedWidth: props.receivedWidth ?? 'inset',
      },
      isAssistantChat: false,
    };
  }
  const shown = messages === props.messages ? props : { ...props, messages };
  if (preset === 'assistant') return { props: toAssistantProps(shown), isAssistantChat: true };
  return { props: shown, isAssistantChat: hasAssistantParticipant };
}
