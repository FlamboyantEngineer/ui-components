import { useMemo } from 'react';
import { hasAssistant } from './chat-model.js';
import type { ChatPartType } from './chat-part.js';
import type { ChatMessageData, ChatParticipant } from './chat-parts.js';

/**
 * A ready-made kind of chat. `standard`: two or more people, with or without assistants, talk;
 * nothing that drives an assistant shows. `assistant`: a reader talks with an assistant, without
 * avatars or author names, with the "+" menu's commands and sending options and the host's model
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

/** The options a preset sets: the host's own value wins over a default, never over a removal. */
interface ChatPresetOptions {
  preset?: ChatPreset | undefined;
  messages: readonly ChatMessageData[];
  participants: readonly ChatParticipant[];
  showAvatars?: boolean | undefined;
  showAuthorNames?: boolean | undefined;
  showSendOptions?: boolean | undefined;
  showCommandMenu?: boolean | undefined;
}

/** What a standard chat removes: the controls that drive an assistant and their answers. */
const standardRemovals = {
  isPending: false,
  onStop: undefined,
  onSteer: undefined,
  onSendNow: undefined,
  queue: undefined,
  onQueueChange: undefined,
  showSendOptions: false,
  showCommandMenu: false,
  modelPicker: undefined,
  onFeedback: undefined,
  onApprove: undefined,
  onDeny: undefined,
  onAlwaysAllow: undefined,
  onAnswerQuestion: undefined,
  onDismissQuestion: undefined,
  onApplyCode: undefined,
  toolRenderers: undefined,
  toolGlyphs: undefined,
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

/** A chat's props under its preset, and whether it is an assistant chat. */
interface ChatPresetResult<P> {
  props: P;
  isAssistantChat: boolean;
}

/**
 * The chat's props under its preset, and whether it is an assistant chat: by its preset, else by an
 * assistant among its participants. Messages keep their identity while they stay the same.
 */
export function useChatPreset<P extends ChatPresetOptions>(props: P): ChatPresetResult<P> {
  const { preset, messages, participants } = props;
  const standardMessages = useMemo(
    () => (preset === 'standard' ? messages.map(withoutAssistantParts) : messages),
    [preset, messages],
  );
  const hasAssistantParticipant = useMemo(() => hasAssistant(participants), [participants]);
  if (preset === 'standard') {
    return {
      props: { ...props, ...standardRemovals, messages: standardMessages },
      isAssistantChat: false,
    };
  }
  if (preset === 'assistant') {
    return {
      props: {
        ...props,
        showAvatars: props.showAvatars ?? false,
        showAuthorNames: props.showAuthorNames ?? false,
        showSendOptions: props.showSendOptions ?? true,
        showCommandMenu: props.showCommandMenu ?? true,
      },
      isAssistantChat: true,
    };
  }
  return { props, isAssistantChat: hasAssistantParticipant };
}
