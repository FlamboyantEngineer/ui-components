'use client';

import { useEffect, useState } from 'react';
import type { RichMessageComposerProps } from '../message-composer/rich/rich-message-composer.js';
import type { ChatComposerProps } from './chat-composer.js';
import { isOwnText, toComposerTokens, toMessageText } from './chat-model.js';

/** What the composer edits, while the conversation or the queue still holds it. */
function findEditTarget({
  state,
  options,
  edited,
  currentUserId,
  isAssistantChat,
}: ChatComposerProps) {
  const { editing } = state;
  if (!options.onSend || !editing) return undefined;
  if (editing.kind === 'queued') return options.queue?.find((entry) => entry.id === editing.id);
  return !isAssistantChat && edited && isOwnText(edited, currentUserId) ? edited : undefined;
}

/** A session starts from the target once. Polling may invalidate it, but cannot overwrite edits. */
function useEditValue(props: ChatComposerProps) {
  const target = findEditTarget(props);
  const { session } = props.state;
  const [held, setHeld] = useState<{
    session: number;
    value: NonNullable<RichMessageComposerProps['editValue']>;
  } | null>(null);
  if (!target) {
    if (held) setHeld(null);
    return undefined;
  }
  if (held?.session === session) return held.value;
  const value =
    'parts' in target
      ? toMessageText(target)
      : { text: target.text, tokens: toComposerTokens(target.tokens ?? []) };
  setHeld({ session, value });
  return value;
}

/** Drop stale targets before dispatch and forget them even if they return on the next poll. */
export function useLiveTargets(props: ChatComposerProps) {
  const editValue = useEditValue(props);
  const { state, replied, options } = props;
  const isEditGone = state.editing !== null && editValue === undefined;
  const isReplyGone =
    state.replyingId !== null && (!options.onSend || !replied || replied.isDeleted);
  const { cancelEdit, cancelReply } = state;
  useEffect(() => {
    if (isEditGone) cancelEdit();
  }, [isEditGone, cancelEdit]);
  useEffect(() => {
    if (isReplyGone) cancelReply();
  }, [isReplyGone, cancelReply]);
  if (!isEditGone && !isReplyGone) return { editValue, props, reply: replied };
  const live = {
    ...state,
    editing: isEditGone ? null : state.editing,
    replyingId: isReplyGone ? null : state.replyingId,
  };
  return { editValue, props: { ...props, state: live }, reply: undefined };
}
