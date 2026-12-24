'use client';

import type { RefProps } from '../../core/props.js';
import { mergeProps } from '../../utils/merge-props.js';
import { Message, type MessageProps } from '../message/message.js';
import { useTranscriptMessage } from './transcript-context.js';
import type { TranscriptMessageEntry } from './transcript-registry.js';

/**
 * The message's `<article>`, registered with the transcript around it. It alone reads the message's
 * place in the transcript, so a message that arrives or a move of focus draws no other content.
 */
export function ChatMessageRoot({
  registration,
  ...props
}: MessageProps & RefProps<HTMLElement> & { registration: TranscriptMessageEntry }) {
  return <Message {...mergeProps(props, useTranscriptMessage(registration))} />;
}
