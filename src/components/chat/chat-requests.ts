// A transport can register a waiter before its request. Only emitted and restored requests
// reserve an ID. A removed card must not release its ID or its original approval scope.
import type { ChatEngineContext } from './chat-controller-state.js';
import type { ChatMessageData, ChatToolCallPart } from './chat-parts.js';
import type { ChatStreamEvent } from './chat-stream.js';

type CallInputs = Pick<ChatToolCallPart, 'name' | 'target' | 'args'>;
type ReplyRequests = Map<string, CallInputs | null>;
export type ChatRequests = Map<string, ReplyRequests>;

export function hasSameInputs(before: CallInputs, after: CallInputs) {
  return (
    before.name === after.name &&
    before.target === after.target &&
    Object.is(before.args, after.args)
  );
}

function remember(
  requests: ChatRequests,
  messageId: string,
  part: (CallInputs & { id: string }) | { type: 'question'; id: string },
) {
  let reply = requests.get(messageId);
  if (!reply) {
    reply = new Map();
    requests.set(messageId, reply);
  }
  if (reply.has(part.id)) return;
  const inputs = 'name' in part ? { name: part.name, target: part.target, args: part.args } : null;
  reply.set(part.id, inputs);
}

export function rememberRequests(requests: ChatRequests, messages: readonly ChatMessageData[]) {
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type === 'question') remember(requests, message.id, part);
      if (part.type === 'tool-call' && (part.approval || part.status === 'approval-requested')) {
        remember(requests, message.id, part);
      }
    }
  }
}

/** Drops the requests, and so the arguments, of replies that left; a running one may come back. */
export function forgetRemovedRequests(
  requests: ChatRequests,
  messages: readonly ChatMessageData[],
  runningId: string | undefined,
) {
  const kept = new Set(messages.map((message) => message.id));
  for (const id of requests.keys()) if (id !== runningId && !kept.has(id)) requests.delete(id);
}

/** A host edit must never publish a different operation under a pending or decided approval. */
export function findChangedApproval(requests: ChatRequests, messages: readonly ChatMessageData[]) {
  for (const message of messages) {
    const reply = requests.get(message.id);
    if (!reply) continue;
    for (const part of message.parts) {
      if (part.type !== 'tool-call') continue;
      const inputs = reply.get(part.id);
      if (inputs && !hasSameInputs(inputs, part)) return message.id;
    }
  }
  return undefined;
}

/** Register against the reply, independently of which parts remain visible in the transcript. */
export function registerRequest(
  requests: ChatRequests,
  reply: ChatMessageData | undefined,
  event: Extract<ChatStreamEvent, { type: 'approval-request' | 'question' }>,
) {
  if (!reply) return !event.await;
  if (requests.get(reply.id)?.has(event.id)) return false;
  if (event.await && reply.isDeleted) return false;
  if (event.type === 'question') {
    remember(requests, reply.id, event);
    return true;
  }
  const call = reply.parts.find((part) => part.type === 'tool-call' && part.id === event.id);
  if (call?.type !== 'tool-call') return !event.await;
  if (event.await && call.status !== 'pending' && call.status !== 'running') return false;
  remember(requests, reply.id, call);
  return true;
}

export function scheduleContinuation(engine: ChatEngineContext, messageId: string, partId: string) {
  let targets = engine.continuations.get(messageId);
  if (!targets) {
    targets = new Set();
    engine.continuations.set(messageId, targets);
  }
  targets.add(partId);
}

/** An unrelated replacement under the same message ID has no response to dispatch. */
export function hasCurrentResponse(message: ChatMessageData, targets: ReadonlySet<string>) {
  return message.parts.some((part) => {
    if (part.type === 'question') return targets.has(part.id) && part.status !== 'pending';
    return (
      part.type === 'tool-call' &&
      targets.has(part.id) &&
      (part.approval?.decision !== undefined || part.approval?.isAutoApproved === true)
    );
  });
}
