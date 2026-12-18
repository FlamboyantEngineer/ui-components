import { useMemo } from 'react';
import type { ChatProps } from './chat.js';
import { hasAssistant } from './chat-model.js';
import type { ChatPartType } from './chat-part.js';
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
  const { preset, messages, participants, composer } = props;
  const standardMessages = useMemo(
    () => (preset === 'standard' ? messages.map(withoutAssistantParts) : messages),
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
  if (preset === 'assistant') return { props: toAssistantProps(props), isAssistantChat: true };
  return { props, isAssistantChat: hasAssistantParticipant };
}
