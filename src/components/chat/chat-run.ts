// A running reply: streaming `send`'s events into the reply, waiting for the reader, and ending.

import { toErrorMessage } from '../../utils/to-error-message.js';
import { followRoom } from './chat-context-room.js';
import {
  type ChatEngineContext,
  type ChatRun,
  createDeferred,
  findMessage,
  holdsReply,
  patchState,
  readAlwaysAllowed,
  replaceMessage,
  updateMessage,
} from './chat-controller-state.js';
import type { ChatMessageData, ChatRequestTarget } from './chat-parts.js';
import { setChatReaction } from './chat-reactions.js';
import {
  type ChatReaderResponse,
  findAwaitingMessage,
  isAwaitingReader,
  recordResponse,
} from './chat-reply.js';
import { hasSameInputs, registerRequest, scheduleContinuation } from './chat-requests.js';
import {
  closeEarlier,
  findEarlierReply,
  retainCallStarts,
  steerAnswer,
  takeSteers,
} from './chat-steer.js';
import { type ChatStreamContext, type ChatStreamEvent, reduceChatStream } from './chat-stream.js';
import { type ChatReplyOutcome, endChatReply } from './chat-stream-parts.js';

/** The waiter that hands the response to the part `id` over to `waitFor`. */
function waiterFor(run: ChatRun, id: string) {
  let waiter = run.waiters.get(id);
  if (!waiter) {
    waiter = createDeferred<ChatReaderResponse>();
    run.waiters.set(id, waiter);
  }
  return waiter;
}

function waitFor(run: ChatRun, id: string): Promise<ChatReaderResponse> {
  const { signal } = run.controller;
  return signal.aborted ? Promise.reject(signal.reason) : waiterFor(run, id).promise;
}

/**
 * The reducer's context at `now`: the tools always allowed, whether the approval level in force
 * approves the rest, and the run's clock.
 */
function readContext(engine: ChatEngineContext, run: ChatRun, now: number): ChatStreamContext {
  return {
    alwaysAllowed: readAlwaysAllowed(engine),
    autoApproves: engine.getConfig().autoApproves === true,
    getElapsed: (id) => {
      const start = run.starts.get(id);
      return start === undefined ? undefined : now - start;
    },
  };
}

/** After an approval request or question: hands an automatic approval over, or notes an await. */
function noteRequest(
  engine: ChatEngineContext,
  run: ChatRun,
  {
    reply,
    event,
  }: {
    reply: ChatMessageData;
    event: Extract<ChatStreamEvent, { type: 'approval-request' | 'question' }>;
  },
) {
  const part = reply.parts.find((entry) => entry.type === 'tool-call' && entry.id === event.id);
  const isAutoApproved = part?.type === 'tool-call' && part.approval?.isAutoApproved === true;
  if (isAutoApproved && event.await) {
    waiterFor(run, event.id).resolve({ type: 'approval', decision: 'approved', isAutoApproved });
  } else if (isAutoApproved) {
    scheduleContinuation(engine, reply.id, event.id);
  } else if (event.await) {
    run.awaited.set(event.id, event.type === 'question' ? 'question' : 'approval');
  }
}

/**
 * Only requests the stream has actually emitted must exist. A host may register waiters earlier.
 * An awaited part stays in the reply that asked, before a steer too.
 */
function hasAwaitedTargets(run: ChatRun, replies: readonly ChatMessageData[]) {
  const parts = replies.filter((reply) => !reply.isDeleted).flatMap((reply) => reply.parts);
  for (const [id, kind] of run.awaited) {
    const type = kind === 'approval' ? 'tool-call' : 'question';
    if (!parts.some((part) => part.id === id && part.type === type && isAwaitingReader(part)))
      return false;
  }
  return true;
}

/** A host update may remove or settle a card while the transport is awaiting the reader. */
export function checkAwaitedTargets(engine: ChatEngineContext) {
  const { run } = engine;
  if (!run?.awaited.size) return;
  const replies = engine.store.get().messages.filter((message) => holdsReply(run, message.id));
  if (!hasAwaitedTargets(run, replies)) {
    endRun(engine, run, { status: 'error', error: engine.getConfig().failureText });
  }
}

/** How long streamed text waits for a frame, in milliseconds: a background tab draws none. */
const frameTimeout = 250;

/**
 * Runs `flush` on the next animation frame, or after `frameTimeout` where none comes, as in a
 * background tab; where there are no frames at all (the server), after the current task. `flush`
 * calls the returned cancel, which withdraws whichever of the two has not come.
 */
export function scheduleFlush(flush: () => void): () => void {
  // The controller owns no element, so it paces its writes with the script's own window.
  /* eslint-disable no-restricted-globals -- the controller owns no element, so it paces writes with the script's window */
  if (typeof requestAnimationFrame === 'function') {
    const frame = requestAnimationFrame(flush);
    const timer = setTimeout(flush, frameTimeout);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }
  /* eslint-enable no-restricted-globals */
  const timer = setTimeout(flush, 0);
  return () => clearTimeout(timer);
}

/** Writes the events the run streamed since its last write to the conversation, in one update. */
export function flushRun(engine: ChatEngineContext, run: ChatRun) {
  run.cancelFlush?.();
  run.cancelFlush = undefined;
  const { pending } = run;
  if (!pending) return;
  run.pending = undefined;
  updateMessage(engine, run.replyId, () => pending);
}

/** Drops what the run streamed but has not written, as when it is abandoned. */
function dropPending(run: ChatRun) {
  run.cancelFlush?.();
  run.cancelFlush = undefined;
  run.pending = undefined;
}

/**
 * Writes the assistant's reaction at once, after what the run streamed so far: to the message the
 * event names, else to the reader's last message before the reply.
 */
function applyReaction(
  engine: ChatEngineContext,
  run: ChatRun,
  event: Extract<ChatStreamEvent, { type: 'reaction' }>,
) {
  flushRun(engine, run);
  const { messages } = engine.store.get();
  const { currentUserId, assistantId } = engine.getConfig();
  const before = messages.slice(
    0,
    messages.findIndex((message) => message.id === run.replyId),
  );
  const messageId =
    event.messageId ?? before.findLast((message) => message.authorId === currentUserId)?.id;
  if (messageId === undefined) return;
  const { emoji, isReacted } = event;
  const change = { messageId, emoji, participantId: assistantId, isReacted };
  const next = setChatReaction(messages, change);
  if (next !== messages) patchState(engine, { messages: next });
}

function validateToolUpdate(engine: ChatEngineContext, reply: ChatMessageData, id: string) {
  const original = engine.requests.get(reply.id)?.get(id);
  if (!original) return;
  const call = reply.parts.find((part) => part.type === 'tool-call' && part.id === id);
  if (call?.type !== 'tool-call' || !hasSameInputs(original, call))
    throw new Error(engine.getConfig().failureText);
}

/** Applies an event that leaves the reply alone, a reaction or the room it takes; whether it was one. */
function applyAside(engine: ChatEngineContext, run: ChatRun, event: ChatStreamEvent): boolean {
  if (event.type !== 'reaction') return followRoom(engine, event);
  applyReaction(engine, run, event);
  return true;
}

/**
 * Reduces an event into the run's pending reply, or, when it names a part a reply from before a
 * steer holds, into that reply at once. Text, reasoning and tool events wait for the next frame
 * (`scheduleFlush`), so a burst of deltas notifies the conversation's readers once; an approval
 * request or a question is written at once, since the reply then waits for the reader.
 */
function applyEvent(engine: ChatEngineContext, run: ChatRun, event: ChatStreamEvent) {
  if (applyAside(engine, run, event)) return;
  const now = engine.getConfig().getNow().getTime();
  noteStart(run, event, now);
  const earlier = findEarlierReply(engine, run, event);
  const reply = earlier ?? run.pending ?? findMessage(engine, run.replyId);
  const isRequest = event.type === 'approval-request' || event.type === 'question';
  if (isRequest && !registerRequest(engine.requests, reply, event))
    throw new Error(engine.getConfig().failureText);
  if (!reply) return;
  const next = reduceChatStream(reply, event, readContext(engine, run, now));
  if (event.type === 'tool-call') validateToolUpdate(engine, next, event.id);
  if (earlier) {
    flushRun(engine, run);
    updateMessage(engine, earlier.id, () => next);
  } else {
    run.pending = next;
  }
  if (isRequest) {
    noteRequest(engine, run, { reply: next, event });
    flushRun(engine, run);
  } else if (event.type === 'tool-result' && run.awaited.get(event.id) === 'approval') {
    throw new Error(engine.getConfig().failureText);
  } else if (!earlier) {
    run.cancelFlush ??= scheduleFlush(() => flushRun(engine, run));
  }
}

/** Notes when a reasoning part or tool call started, at its first event. */
function noteStart(run: ChatRun, event: ChatStreamEvent, now: number) {
  if (event.type !== 'reasoning-delta' && event.type !== 'tool-call') return;
  if (!run.starts.has(event.id)) run.starts.set(event.id, now);
}

/**
 * Ends the run once: settles the reply, rejects the waiters still open and, for a stopped or
 * failed reply, aborts the signal. Then the controller continues the reply or sends the next
 * queued message.
 */
export function endRun(engine: ChatEngineContext, run: ChatRun, outcome: ChatReplyOutcome) {
  if (engine.run !== run) return;
  flushRun(engine, run);
  if (engine.run !== run) return;
  engine.run = undefined;
  run.steer = undefined;
  const isComplete = outcome.status === 'complete';
  const reason = new DOMException('The reply ended.', 'AbortError');
  for (const waiter of run.waiters.values()) waiter.reject(reason);
  const context = readContext(engine, run, engine.getConfig().getNow().getTime());
  let messages = replaceMessage(engine.store.get().messages, run.replyId, (message) => {
    const settled = endChatReply(message, outcome, context);
    if (isComplete) retainCallStarts(engine, run, settled);
    return settled;
  });
  for (const id of run.earlier) {
    messages = replaceMessage(messages, id, closeEarlier(engine, run, outcome));
  }
  const { conversation } = engine.store.get();
  patchState(engine, { messages, isPending: false });
  if (engine.store.get().conversation === conversation) {
    engine.onSettle({ replyId: run.replyId, isComplete });
  }
  // Nothing is left to steer: a message that waited to is an ordinary queued one (UIC-CHAT-12.9).
  if (!engine.run) clearSteerMarks(engine);
  // Abort listeners run synchronously and may reset the conversation or start another reply.
  if (!isComplete) run.controller.abort(reason);
}

function clearSteerMarks(engine: ChatEngineContext) {
  const { queue } = engine.store.get();
  if (!queue.some((entry) => entry.isSteer)) return;
  patchState(engine, { queue: queue.map(({ isSteer: _isSteer, ...entry }) => entry) });
}

/**
 * Drops the run without settling it, as when the conversation is replaced: its signal aborts and its
 * waiters reject, and nothing it streams or settles later reaches the controller.
 */
export function abandonRun(engine: ChatEngineContext, run: ChatRun) {
  if (engine.run !== run) return;
  engine.run = undefined;
  run.steer = undefined;
  dropPending(run);
  run.controller.abort();
  for (const waiter of run.waiters.values()) waiter.reject(run.controller.signal.reason);
}

async function streamRun(
  engine: ChatEngineContext,
  run: ChatRun,
  messages: readonly ChatMessageData[],
) {
  const { send, failureText, approvalLevel } = engine.getConfig();
  try {
    const events = send(messages, {
      signal: run.controller.signal,
      waitFor: (id) => waitFor(run, id),
      onSteer: (handler) => takeSteers(engine, run, handler),
      approvalLevel,
    });
    for await (const event of events) {
      if (engine.run !== run) break;
      if (event.type === 'error') {
        endRun(engine, run, { status: 'error', error: event.message || failureText });
        break;
      }
      // Finish settles the reply before leaving the loop, which waits for the iterator's own
      // cleanup; a cleanup that fails then finds the run ended and changes nothing.
      if (event.type === 'finish') {
        endRun(engine, run, { status: 'complete' });
        break;
      }
      // Iterator cleanup may itself wait for abort. Fail the run before leaving the loop.
      try {
        applyEvent(engine, run, event);
      } catch {
        endRun(engine, run, { status: 'error', error: failureText });
        break;
      }
    }
    endRun(engine, run, { status: 'complete' });
  } catch (error) {
    endRun(engine, run, { status: 'error', error: toErrorMessage(error, failureText) });
  }
}

/** Streams `send`'s reply to `messages` into the conversation's reply `replyId`. */
export function startRun(
  engine: ChatEngineContext,
  plan: {
    replyId: string;
    messages: readonly ChatMessageData[];
    transcript: readonly ChatMessageData[];
  },
) {
  const run: ChatRun = {
    replyId: plan.replyId,
    earlier: [],
    steer: undefined,
    controller: new AbortController(),
    waiters: new Map(),
    awaited: new Map(),
    starts: engine.callStarts.get(plan.replyId) ?? new Map<string, number>(),
    pending: undefined,
    cancelFlush: undefined,
  };
  engine.callStarts.delete(plan.replyId);
  engine.run = run;
  // The queue now waits on this reply: how it ends decides whether the queue goes on, so a wait
  // for an edit from before it no longer sends anything when that edit ends.
  engine.isHeldForEdit = false;
  patchState(engine, { isPending: true, messages: plan.transcript, replyId: plan.replyId });
  if (engine.run === run) void streamRun(engine, run, plan.messages);
}

/**
 * Records the reader's response on the part `id` while it waits for them and the response fits it
 * (a decision on a call, answers to a card); any other response changes nothing and resumes no
 * one. An awaited part hands the response to `waitFor`; an answer to a card in the running reply
 * whose host takes steers goes to the steer handler at once; any other continues its reply
 * (`continues`) once nothing else waits, or once the running reply ends.
 */
export function respond(
  engine: ChatEngineContext,
  answer: { target: ChatRequestTarget; response: ChatReaderResponse; continues: boolean },
) {
  const { target, response, continues } = answer;
  const { partId: id } = target;
  if (engine.run) flushRun(engine, engine.run);
  const { messages } = engine.store.get();
  const message = findAwaitingMessage(messages, target, response);
  if (!message) return;
  updateMessage(engine, message.id, (current) => recordResponse(current, id, response));
  const { run } = engine;
  if (run && holdsReply(run, message.id) && run.awaited.get(id) === response.type) {
    run.awaited.delete(id);
    waiterFor(run, id).resolve(response);
  } else if (continues && response.type === 'question' && steerAnswer(engine, target)) {
    // The running reply took the answer as a steer: nothing continues it for the answer.
  } else if (continues) {
    scheduleContinuation(engine, message.id, id);
    if (!run) engine.onSettle({ replyId: message.id, isComplete: true });
  }
}
