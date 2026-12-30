// How much of what the model reads at once the conversation takes, and when it is time to condense
// it (UIC-CHAT-12.13).

import {
  type ChatContextUsage,
  type ChatControllerState,
  type ChatEngineContext,
  patchState,
} from './chat-controller-state.js';
import type { ChatStreamEvent } from './chat-stream.js';

/**
 * The share of the model's window at which a conversation should be condensed, by default: what is
 * left has room for a long reply with a round of tool results.
 */
export const defaultCompactionShare = 0.8;

/** Whether the running reply condenses the conversation now. */
export function isCompacting({ isPending, messages, replyId }: ChatControllerState): boolean {
  if (!isPending) return false;
  const reply = messages.findLast((message) => message.id === replyId);
  return (
    reply?.parts.some((part) => part.type === 'compaction' && part.status === 'running') === true
  );
}

/**
 * Whether the conversation takes `share` of the model's window or more, and no compaction runs:
 * never while the tokens or the window are not known.
 */
export function needsCompaction(state: ChatControllerState, share: number): boolean {
  const usage = state.contextUsage;
  if (!usage?.window || usage.window <= 0) return false;
  const limit = Math.min(Math.max(share, 0), 1);
  return usage.tokens / usage.window >= limit && !isCompacting(state);
}

/**
 * Notes what an event says about the room the conversation takes, and whether that is all it says:
 * `usage` sets it; a completed compaction leaves its `tokensAfter`, or no known figure without it,
 * since what the last reply measured is gone.
 */
export function followRoom(engine: ChatEngineContext, event: ChatStreamEvent): boolean {
  if (event.type === 'usage') {
    setContextUsage(engine, { tokens: event.tokens, window: event.window });
    return true;
  }
  const usage = engine.store.get().contextUsage;
  if (event.type !== 'compaction' || event.status !== 'complete' || !usage) return false;
  const { tokensAfter } = event;
  setContextUsage(
    engine,
    tokensAfter === undefined ? undefined : { ...usage, tokens: tokensAfter },
  );
  return false;
}

/** Puts back a stored usage, or forgets it. */
function setContextUsage(engine: ChatEngineContext, usage: ChatContextUsage | undefined) {
  patchState(engine, { contextUsage: usage });
}

/** The commands of the room the conversation takes, for the controller. */
export function roomCommands(engine: ChatEngineContext) {
  return {
    setContextUsage: (usage?: ChatContextUsage) => setContextUsage(engine, usage),
  };
}
