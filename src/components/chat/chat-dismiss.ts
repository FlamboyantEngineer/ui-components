// Dismissing what replies wait for when the reader sends past them (UIC-CHAT-13.4).

import {
  type ChatEngineContext,
  findCurrentReply,
  findMessage,
  holdsReply,
  updateMessage,
} from './chat-controller-state.js';
import type { ChatMessageData } from './chat-parts.js';
import { isAwaitingReader, toDismissal } from './chat-reply.js';
import { respond } from './chat-run.js';
import { cancelUnfinishedCalls } from './chat-stream-parts.js';

/**
 * Dismisses what the current reply waits for: denies its approvals and dismisses its questions,
 * without continuing it. A reply that is not running then never continues, so the calls it left
 * running are cancelled; a running one cancels them when it ends.
 */
function dismissReply(engine: ChatEngineContext, reply: ChatMessageData | undefined) {
  if (!reply) return;
  engine.continuations.delete(reply.id);
  for (const part of reply.parts.filter(isAwaitingReader)) {
    if (part.id !== undefined)
      respond(engine, {
        target: { messageId: reply.id, partId: part.id },
        response: toDismissal(part),
        continues: false,
      });
  }
  if (!holdsReply(engine.run, reply.id)) {
    engine.callStarts.delete(reply.id);
    updateMessage(engine, reply.id, cancelUnfinishedCalls);
  }
}

/**
 * Dismisses what every reply waits for. A ready continuation can have run while an earlier question
 * still holds the queue.
 */
export function dismissWaiting(engine: ChatEngineContext) {
  // What the running reply asked before a steer holds it as much as what it asks now.
  for (const id of engine.run?.earlier ?? []) dismissReply(engine, findMessage(engine, id));
  dismissReply(engine, findCurrentReply(engine));
  for (const id of engine.continuations.keys()) {
    const reply = findMessage(engine, id);
    if (reply?.parts.some(isAwaitingReader)) dismissReply(engine, reply);
  }
}
