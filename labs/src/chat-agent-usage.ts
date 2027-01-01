// What the lab's trip planner reports of its work for the session's details: the model it answers
// with and the tokens each reply consumed, estimated from the text it read, thought and wrote.

import type {
  ChatMessageData,
  ChatSendFunction,
  ChatSessionInfo,
} from '../../src/components/chat/index.js';

/** Who serves the lab's models, as the session's details name it. */
export const labProvider = 'Sample Cloud';

/** About four characters a token, as a host estimates before its service counts. */
const toTokens = (characters: number) => Math.ceil(characters / 4);

/** The characters of the conversation's text, which the model reads with each request. */
function countRead(messages: readonly ChatMessageData[]): number {
  let characters = 0;
  for (const message of messages) {
    for (const part of message.parts) if (part.type === 'text') characters += part.text.length;
  }
  return characters;
}

/**
 * Streams `send`'s reply, naming `model` first and adding, before the reply ends, the tokens it
 * read (the conversation and a fixed prompt of 1,800 tokens), spent thinking and wrote.
 */
export function withUsage(send: ChatSendFunction, model: string): ChatSendFunction {
  return async function* (messages, context) {
    yield { type: 'model', provider: labProvider, model };
    let thought = 0;
    let written = 0;
    for await (const event of send(messages, context)) {
      if (event.type === 'reasoning-delta') thought += event.text.length;
      if (event.type === 'text-delta') written += event.text.length;
      if (event.type === 'finish' || event.type === 'error') {
        yield {
          type: 'tokens',
          input: 1800 + toTokens(countRead(messages)),
          reasoning: toTokens(thought),
          output: toTokens(written),
        };
      }
      yield event;
    }
  };
}

/** What the sample conversation's earlier replies used, put back when it opens. */
export const lisbonSessionInfo: ChatSessionInfo = {
  models: [{ provider: labProvider, model: 'Balanced' }],
  workMs: 74_000,
  tokens: { input: 18_420, reasoning: 2310, output: 3965 },
};
