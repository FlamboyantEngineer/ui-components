import type { ChatControllerProps } from './chat-controller.js';
import {
  type ChatEngineContext,
  patchState,
  readAlwaysAllowed,
  responseConversation,
} from './chat-controller-state.js';
import type { ChatRequestTarget } from './chat-parts.js';
import { type ChatReaderResponse, isAwaitingReader } from './chat-reply.js';
import { flushRun, respond } from './chat-run.js';

type Responses = Pick<
  ChatControllerProps,
  'onApprove' | 'onDeny' | 'onAlwaysAllow' | 'onAnswerQuestion' | 'onDismissQuestion'
>;

function readWaitingTool(engine: ChatEngineContext, { messageId, partId }: ChatRequestTarget) {
  const message = engine.store.get().messages.find((entry) => entry.id === messageId);
  const call = message?.parts.find(
    (part) => part.type === 'tool-call' && part.id === partId && isAwaitingReader(part),
  );
  return call?.type === 'tool-call' ? call.name : undefined;
}

function allowTool(engine: ChatEngineContext, name: string) {
  const allowed = readAlwaysAllowed(engine);
  if (allowed.includes(name)) return;
  const next = [...allowed, name];
  if (engine.getConfig().alwaysAllowed === undefined) patchState(engine, { alwaysAllowed: next });
  engine.getConfig().onAlwaysAllowedChange?.(next);
}

/** A host may hold a callback across resets, even when the next conversation reuses both ids. */
export function createResponses(engine: ChatEngineContext, conversation: symbol): Responses {
  const isCurrent = () => engine.store.get().conversation === conversation;
  const answer = (target: ChatRequestTarget, response: ChatReaderResponse) => {
    if (isCurrent()) respond(engine, { target, response, continues: true });
  };
  const approve = (target: ChatRequestTarget, decision: 'always' | 'approved') => {
    if (!isCurrent()) return;
    const name = readWaitingTool(engine, target);
    if (name === undefined) return;
    // A result or rename can arrive after the prompt was drawn, before the next frame.
    if (engine.run?.pending) {
      flushRun(engine, engine.run);
      if (name !== readWaitingTool(engine, target)) return;
    }
    if (decision === 'always') allowTool(engine, name);
    answer(target, { type: 'approval', decision });
  };
  const responses: Responses = {
    onApprove: (target) => approve(target, 'approved'),
    onDeny: (target, reason) => answer(target, { type: 'approval', decision: 'denied', reason }),
    onAlwaysAllow: (target) => approve(target, 'always'),
    onAnswerQuestion: (target, answers) =>
      answer(target, { type: 'question', status: 'answered', answers }),
    onDismissQuestion: (target) =>
      answer(target, { type: 'question', status: 'dismissed', answers: [] }),
  };
  for (const handler of Object.values(responses)) {
    Object.assign(handler, { [responseConversation]: conversation });
  }
  return responses;
}
