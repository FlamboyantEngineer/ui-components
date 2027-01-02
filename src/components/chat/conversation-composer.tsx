'use client';

import { useMemo } from 'react';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import type { ChatProps } from './chat.js';
import { ChatComposer } from './chat-composer.js';
import { useChatCommands } from './chat-header-buttons.js';
import { type ChatParticipantIndex, findLastOwnText } from './chat-model.js';
import type { ChatMessageData } from './chat-parts.js';
import { type ChatVoiceView, idleVoiceStatus, isVoiceActive } from './chat-voice-model.js';
import type { ChatState } from './use-chat-state.js';

/**
 * What the voice start button shows, kept while it says the same: during a session only its state,
 * so the levels and turns of a live session leave the composer alone.
 */
function useStartView(voice: ChatVoiceView | undefined): ChatVoiceView | undefined {
  const setup = voice?.setup;
  const status = voice?.status;
  const onRequest = voice?.onRequest;
  const state = status?.state;
  const shown = state !== undefined && isVoiceActive(state) ? state : status;
  return useMemo(() => {
    if (!setup || !onRequest || shown === undefined) return undefined;
    const startStatus = typeof shown === 'string' ? { ...idleVoiceStatus, state: shown } : shown;
    return { setup, status: startStatus, turns: [], onRequest };
  }, [setup, shown, onRequest]);
}

interface ConversationComposerProps {
  props: ChatProps;
  state: ChatState;
  participants: ChatParticipantIndex;
  isAssistantChat: boolean;
  byId: Pick<ReadonlyMap<string, ChatMessageData>, 'get'>;
}

/**
 * The chat's composer with what it reads of the conversation: the messages it edits or quotes, so a
 * token streamed into another one leaves it alone.
 */
export function ConversationComposer({
  props,
  state,
  participants,
  isAssistantChat,
  byId,
}: ConversationComposerProps) {
  const { composer, conversationId, currentUserId, getReference, webLinks } = props;
  const { editing, replyingId } = state;
  const commands = useChatCommands(composer?.commands, props.onOpenSettings);
  // A preset builds the picker's props on each render.
  const modelPicker = useShallowStable(composer?.modelPicker);
  const approvalPicker = useShallowStable(composer?.approvalPicker);
  const voice = useStartView(props.voice);
  const options = useShallowStable({
    ...composer,
    modelPicker,
    approvalPicker,
    voice,
    commands,
    conversationId,
    getReference,
    webLinks,
  });
  const editsLast = !isAssistantChat && composer?.onEdit !== undefined;
  return (
    <ChatComposer
      options={options}
      state={state}
      edited={editing?.kind === 'message' ? byId.get(editing.id) : undefined}
      replied={replyingId === null ? undefined : byId.get(replyingId)}
      lastOwnTextId={editsLast ? findLastOwnText(props.messages, currentUserId)?.id : undefined}
      participants={participants}
      currentUserId={currentUserId}
      isAssistantChat={isAssistantChat}
      textFormat={props.textFormat}
    />
  );
}
