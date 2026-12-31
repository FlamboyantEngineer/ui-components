'use client';

import { useId } from 'react';
import { useText } from '../../core/provider.js';
import { chatMessageStrings, commonStrings } from '../../core/strings/index.js';
import { getDisplayName } from '../avatar/avatar.js';
import type { ChatMessageOrigin, ChatMessageProps, ChatMessageStatus } from './chat-message.js';
import { useAbsoluteTime } from './chat-message-parts.js';
import type { TranscriptMessageEntry } from './transcript-registry.js';

interface MessageIdentityOptions extends Pick<
  ChatMessageProps,
  | 'id'
  | 'author'
  | 'time'
  | 'isDeleted'
  | 'error'
  | 'summary'
  | 'isAwaitingResponse'
  | 'isSteer'
  | 'isQuiet'
> {
  origin: ChatMessageOrigin;
  status: ChatMessageStatus;
}

interface MessageIdentity {
  displayStatus: ChatMessageStatus;
  labelId: string;
  domId: string;
  authorName: string | undefined;
  label: string;
  /** What the message's root registers with the transcript around it. */
  registration: TranscriptMessageEntry;
}

/** Generated DOM identities never replace the explicit aliases a transcript registers. */
export function useMessageIdentity(options: MessageIdentityOptions): MessageIdentity {
  const strings = useText(chatMessageStrings, commonStrings);
  const labelId = useId();
  const authorName = options.author
    ? getDisplayName(options.author.name, strings.unnamed)
    : undefined;
  // The controls are available during a pause, but the transcript still tracks the live reply.
  const displayStatus =
    options.isAwaitingResponse && options.status === 'streaming' ? 'complete' : options.status;
  const registration = {
    id: options.id,
    authorName,
    origin: options.origin,
    status: options.status,
    summary: options.isDeleted || displayStatus === 'streaming' ? undefined : options.summary,
    error: options.isDeleted ? undefined : options.error,
    isSteer: options.isSteer,
    isQuiet: options.isQuiet,
  };
  return {
    displayStatus,
    labelId,
    domId: options.id ?? `${labelId}-message`,
    authorName,
    label: strings.chatMessageLabel(authorName, useAbsoluteTime(options.time)),
    registration,
  };
}
