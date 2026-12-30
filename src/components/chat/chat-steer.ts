// A steer the running reply takes: which reply an event goes to once the reader steered, how the
// replies from before a steer settle, the host's steer handler (UIC-CHAT-12.9) and the answers to
// cards that steer (UIC-CHAT-13.6).

import {
  type ChatEngineContext,
  type ChatRun,
  findMessage,
  holdsReply,
} from './chat-controller-state.js';
import type { ChatMessageData, ChatRequestTarget } from './chat-parts.js';
import { isAwaitingReader } from './chat-reply.js';
import type { ChatStreamEvent } from './chat-stream.js';
import { cancelUnfinishedCalls, type ChatReplyOutcome, endChatReply } from './chat-stream-parts.js';

/** The part an event changes by its id, when it can name one a reply already holds. */
function eventPartId(event: ChatStreamEvent): string | undefined {
  switch (event.type) {
    case 'update-delta':
    case 'reasoning-delta':
    case 'reasoning-end':
    case 'tool-call':
    case 'tool-result':
    case 'approval-request':
    case 'plan':
    case 'compaction':
      return event.id;
    case 'plan-step':
      return event.planId;
    default:
      return undefined;
  }
}

/** The earlier reply of the run that holds the part the event names, if any. */
export function findEarlierReply(engine: ChatEngineContext, run: ChatRun, event: ChatStreamEvent) {
  const id = eventPartId(event);
  if (id === undefined || run.earlier.length === 0) return undefined;
  for (const replyId of run.earlier.toReversed()) {
    const reply = findMessage(engine, replyId);
    if (reply?.parts.some((part) => part.id === id)) return reply;
  }
  return undefined;
}

/** Keeps when each unfinished call of `reply` began, as only those can take a result in a later run. */
export function retainCallStarts(engine: ChatEngineContext, run: ChatRun, reply: ChatMessageData) {
  const starts = new Map<string, number>();
  for (const part of reply.parts) {
    if (
      part.type !== 'tool-call' ||
      (part.status !== 'running' && part.status !== 'approval-requested')
    )
      continue;
    const start = run.starts.get(part.id);
    if (start !== undefined) starts.set(part.id, start);
  }
  if (starts.size) engine.callStarts.set(reply.id, starts);
}

/**
 * Settles, by `outcome`, a reply the run streamed into before a steer as the run ends. The reply stays complete:
 * a stop or a failure shows on the run's current reply and cancels what this one left unfinished.
 * After a complete run it goes on as any reply does (UIC-CHAT-12.9): it waits for the reader,
 * continues with their response, or has nothing left to finish and cancels its unfinished calls.
 */
export function closeEarlier(
  engine: ChatEngineContext,
  run: ChatRun,
  outcome: ChatReplyOutcome,
): (message: ChatMessageData) => ChatMessageData {
  return (message) => {
    if (outcome.status !== 'complete') engine.continuations.delete(message.id);
    const { error: _error, ...rest } = endChatReply(message, outcome, {});
    const closed: ChatMessageData = { ...rest, status: 'complete' };
    const responded = engine.continuations.has(message.id);
    if (!responded && !closed.parts.some(isAwaitingReader)) return cancelUnfinishedCalls(closed);
    retainCallStarts(engine, run, closed);
    if (!responded) engine.continuations.set(message.id, new Set());
    return closed;
  };
}

/**
 * Hands the reader's response to the question card `target` names to the host's steer handler at
 * once, when the card is in the running reply and its host takes steers (UIC-CHAT-13.6): a steer by
 * the reader that quotes the reply and carries the card, answered or dismissed. It joins no
 * transcript, where the card shows the answer, and the reply streams on where it is. Returns
 * whether it steered.
 */
export function steerAnswer(engine: ChatEngineContext, target: ChatRequestTarget): boolean {
  const { run } = engine;
  const { messageId, partId } = target;
  if (!run?.steer || !holdsReply(run, messageId)) return false;
  const card = findMessage(engine, messageId)?.parts.find((part) => part.id === partId);
  if (!card) return false;
  const config = engine.getConfig();
  run.steer({
    id: engine.createId(),
    authorId: config.currentUserId,
    createdAt: config.getNow().toISOString(),
    isSteer: true,
    replyTo: messageId,
    parts: [card],
  });
  return true;
}

/** Gives the run the host's steer handler while it runs; the returned function takes it back. */
export function takeSteers(
  engine: ChatEngineContext,
  run: ChatRun,
  handler: (message: ChatMessageData) => void,
): () => void {
  if (engine.run !== run) return () => {};
  run.steer = handler;
  return () => {
    if (run.steer === handler) run.steer = undefined;
  };
}
