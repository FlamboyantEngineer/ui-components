// What a conversation's replies used: the models that wrote them, how long the model worked and the
// tokens it consumed (UIC-CHAT-12.17).

import { type ChatEngineContext, patchState } from './chat-controller-state.js';
import type { ChatStreamEvent } from './chat-stream.js';

/** A model that wrote replies of the conversation, and who serves it when the host says. */
export interface ChatSessionModel {
  /** The model's name, as the host reports it. */
  model: string;
  /** Who serves the model, such as the company or service the host calls. */
  provider?: string | undefined;
}

/** Tokens the model consumed over the conversation, by kind. */
export interface ChatSessionTokens {
  /** Tokens the model read: the messages, instructions and tool results it was sent. */
  input: number;
  /** Tokens the model spent thinking before it answered. */
  reasoning: number;
  /** Tokens the model wrote. */
  output: number;
}

/** What the conversation's replies used, summed since it started or was put back. */
export interface ChatSessionInfo {
  /** The models that wrote the replies, each once, in the order they first did. */
  models: readonly ChatSessionModel[];
  /** How long the model worked, in milliseconds, without the time it waited for the reader. */
  workMs: number;
  /** When the model started the work it is doing now, in the provider clock's milliseconds. */
  workingSince?: number | undefined;
  tokens: ChatSessionTokens;
}

/** A conversation no reply has used anything of yet. */
export const emptySessionInfo: ChatSessionInfo = {
  models: [],
  workMs: 0,
  tokens: { input: 0, reasoning: 0, output: 0 },
};

/** How long the model worked by `now`, with the work it is doing. */
export function readWorkMs(info: ChatSessionInfo, now: number): number {
  const { workMs, workingSince } = info;
  return workingSince === undefined ? workMs : workMs + Math.max(0, now - workingSince);
}

function patchSession(engine: ChatEngineContext, patch: Partial<ChatSessionInfo>) {
  patchState(engine, { sessionInfo: { ...engine.store.get().sessionInfo, ...patch } });
}

/** A count the host reported, or nothing for one that is not a finite, positive number. */
function toCount(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 0;
}

function addModel(models: readonly ChatSessionModel[], { model, provider }: ChatSessionModel) {
  if (models.some((known) => known.model === model && known.provider === provider)) return models;
  return [...models, provider === undefined ? { model } : { model, provider }];
}

/**
 * Notes what an event says about what the replies used, and whether that is all it says: `model`
 * names the model that writes the reply, `tokens` adds what a step consumed.
 */
export function followSession(engine: ChatEngineContext, event: ChatStreamEvent): boolean {
  const info = engine.store.get().sessionInfo;
  if (event.type === 'model') {
    if (event.model !== '') patchSession(engine, { models: addModel(info.models, event) });
    return true;
  }
  if (event.type !== 'tokens') return false;
  const { input, reasoning, output } = info.tokens;
  patchSession(engine, {
    tokens: {
      input: input + toCount(event.input),
      reasoning: reasoning + toCount(event.reasoning),
      output: output + toCount(event.output),
    },
  });
  return true;
}

/** The details with the model at work from `now`, unless it already works. */
export function withWorkStarted(info: ChatSessionInfo, now: number): ChatSessionInfo {
  return info.workingSince === undefined ? { ...info, workingSince: now } : info;
}

/** The details with the model's work stopped at `now`, as when its reply ends. */
export function withWorkStopped(info: ChatSessionInfo, now: number): ChatSessionInfo {
  if (info.workingSince === undefined) return info;
  return { ...info, workMs: readWorkMs(info, now), workingSince: undefined };
}

/** The model starts to work, at the provider clock's `now`, unless it already does. */
export function startWork(engine: ChatEngineContext, now: number) {
  const info = engine.store.get().sessionInfo;
  const next = withWorkStarted(info, now);
  if (next !== info) patchState(engine, { sessionInfo: next });
}

/** The model stops working at `now`, as when it waits for the reader. */
export function stopWork(engine: ChatEngineContext, now: number) {
  const info = engine.store.get().sessionInfo;
  const next = withWorkStopped(info, now);
  if (next !== info) patchState(engine, { sessionInfo: next });
}

/** The commands of the session's details, for the controller. */
export function sessionCommands(engine: ChatEngineContext) {
  return {
    setSessionInfo: (info: ChatSessionInfo | undefined) => {
      const now = engine.getConfig().getNow().getTime();
      const { workingSince } = engine.store.get().sessionInfo;
      const restored = { ...(info ?? emptySessionInfo), workingSince: undefined };
      // The work under way goes on from now, counted on top of what was put back.
      patchState(engine, {
        sessionInfo: workingSince === undefined ? restored : { ...restored, workingSince: now },
      });
    },
  };
}
