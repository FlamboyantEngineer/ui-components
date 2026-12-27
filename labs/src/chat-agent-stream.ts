// Timing helpers for the Chat lab's fake agent: pauses that Stop interrupts, streamed text, and
// the steers it takes while it replies.

import type {
  ChatMessageData,
  ChatSendFunction,
  ChatStreamEvent,
} from '../../src/components/chat/index.js';

const pause = Number(new URLSearchParams(window.location.search).get('pause'));

/** How long the agent pauses between chunks, in milliseconds; `?pause=` in the URL changes it. */
export const agentTiming = { word: pause > 0 ? pause : 60 };

/** Waits `ms`, or rejects when the reader stops the reply. */
export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/** Streams `text` a few characters at a time, as a model does. */
export async function* streamText(text: string, signal: AbortSignal) {
  for (const chunk of text.match(/.{1,6}/gs) ?? []) {
    await sleep(agentTiming.word, signal);
    yield { type: 'text-delta', text: chunk } satisfies ChatStreamEvent;
  }
}

/**
 * The reader's note as the agent reads it: its text, the names of its files and the options an
 * answered card chose, so a steer with a file or an answer alone still says something.
 */
function messageText(message: ChatMessageData): string {
  return message.parts
    .flatMap((part) => {
      switch (part.type) {
        case 'text':
          return [part.text.trim()];
        case 'files':
          return part.attachments.map((file) => file.name);
        case 'question':
          return (part.answers ?? []).flatMap((answer) => {
            const item = part.questions.find((entry) => entry.id === answer.questionId);
            const labels = (item?.options ?? [])
              .filter((option) => answer.optionIds.includes(option.id))
              .map((option) => option.label);
            return answer.otherText ? [...labels, answer.otherText] : labels;
          });
        default:
          return [];
      }
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * Lets the lab agent take the reader's steers while it replies (`context.onSteer`): before each
 * of its next events it notes the steers that came, then goes on where it was. With `takes`
 * false when a reply starts, it takes none, so a steer waits first in the queue.
 */
export function withSteers(send: ChatSendFunction, takes: () => boolean = () => true) {
  const steering: ChatSendFunction = async function* (messages, context) {
    const steers: string[] = [];
    // A dismissed card says nothing to note.
    if (takes()) context.onSteer((message) => steers.push(messageText(message) || 'No answer'));
    const note = (text: string) =>
      streamText(
        `Steered: **${text.replace(/\.+$/, '')}**. I'll take that into account as I go on.\n\n`,
        context.signal,
      );
    for await (const event of send(messages, context)) {
      for (const text of steers.splice(0)) yield* note(text);
      yield event;
    }
    for (const text of steers.splice(0)) yield* note(text);
  };
  return steering;
}
