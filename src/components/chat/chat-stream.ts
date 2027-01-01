// The events an assistant's reply streams in, and the pure reducer that folds them into the reply.

import type { AttachmentData } from '../attachment/attachment.js';
import type { CodeBlockData } from '../code-block/code-block.js';
import type { ChatPlanStep, ChatPlanStepStatus } from './chat-activity.js';
import type { ChatCompactionStatus } from './chat-part.js';
import type { ChatMessageData, ChatPart } from './chat-parts.js';
import type { ChatQuestionItem } from './chat-question.js';
import { hasSameInputs } from './chat-requests.js';
import type { ChatSource } from './chat-sources.js';
import {
  addPart,
  appendFile,
  appendSource,
  type ChatStreamContext,
  closeOpenParts,
  endChatReply,
  updatePart,
} from './chat-stream-parts.js';
import type { ChatToolCallKind } from './chat-tool-call.js';

export type { ChatStreamContext } from './chat-stream-parts.js';

/** One step of an assistant's reply, as plain data. `send` yields these in order. */
export type ChatStreamEvent =
  /** Appends text to the reply's open text part, or starts a text part. */
  | { type: 'text-delta'; text: string }
  /**
   * Appends text to the assistant's update `id`, or starts it: what it says about its work between
   * its steps, which a chat can leave out (`showUpdates`).
   */
  | { type: 'update-delta'; id: string; text: string }
  /** Appends text to the reasoning part `id`, or starts it. */
  | { type: 'reasoning-delta'; id: string; text: string }
  /** Completes the reasoning part `id`, timed by the controller when `durationMs` is missing. */
  | { type: 'reasoning-end'; id: string; durationMs?: number | undefined }
  /** Starts or updates a call. After an approval request only presentation can change. */
  | {
      type: 'tool-call';
      id: string;
      name: string;
      label?: string | undefined;
      target?: string | undefined;
      kind?: ChatToolCallKind | undefined;
      args?: unknown;
    }
  /** Ends the tool call `id`: failed with an `error`, else succeeded with its `result`. */
  | {
      type: 'tool-result';
      id: string;
      result?: unknown;
      error?: string | undefined;
      durationMs?: number | undefined;
    }
  /**
   * Asks the reader to approve the tool call `id`. With `await`, `send` waits for the decision
   * through `waitFor(id)`; without it, the turn ends and the decision starts the next one.
   */
  | { type: 'approval-request'; id: string; scopeLabel?: string | undefined; await?: boolean }
  /** Asks the reader the questions of the card `id`, awaited as an approval is. */
  | { type: 'question'; id: string; questions: readonly ChatQuestionItem[]; await?: boolean }
  /** Adds the plan `id`, or replaces its title and steps. */
  | { type: 'plan'; id: string; title?: string | undefined; steps: readonly ChatPlanStep[] }
  /** Moves the step `stepId` of the plan `planId` to `status`. */
  | { type: 'plan-step'; planId: string; stepId: string; status: ChatPlanStepStatus }
  /**
   * Marks where the host condenses the conversation so far, or moves the mark with its `id` on, such
   * as from `running` to `complete`, keeping the tokens the event leaves out.
   */
  | {
      type: 'compaction';
      id: string;
      status: ChatCompactionStatus;
      tokensBefore?: number | undefined;
      tokensAfter?: number | undefined;
    }
  /**
   * How much of what the model reads at once the conversation takes: its `tokens`, with the
   * instructions and tools sent along, and the model's `window` when known. The reply is unchanged:
   * the controller keeps it.
   */
  | { type: 'usage'; tokens: number; window?: number | undefined }
  /**
   * Names the model that writes the reply, and who serves it, for the session's details. The reply
   * is unchanged: the controller keeps it.
   */
  | { type: 'model'; model: string; provider?: string | undefined }
  /**
   * The tokens a step of the reply consumed, which the controller adds to the session's totals: read
   * (`input`), spent thinking (`reasoning`) and written (`output`). The reply is unchanged.
   */
  | {
      type: 'tokens';
      input?: number | undefined;
      reasoning?: number | undefined;
      output?: number | undefined;
    }
  /** Adds a source to the reply's sources, or replaces the one with its `id`. */
  | { type: 'source'; source: ChatSource }
  /** Adds a file the reply produced. */
  | { type: 'file'; attachment: AttachmentData }
  /** Adds a block of code or terminal output, or replaces the one with its `id`. */
  | ({ type: 'code'; id?: string | undefined } & CodeBlockData)
  /** Adds a diff, or replaces the one with its `id`. */
  | {
      type: 'diff';
      id?: string | undefined;
      title?: string | undefined;
      oldText: string;
      newText: string;
    }
  /** Adds a part the host draws itself, or replaces the one with its `id`. */
  | { type: 'custom'; id?: string | undefined; name: string; data?: unknown }
  /**
   * The assistant reacts to the message `messageId` with an emoji, by default to the reader's
   * message the reply answers, or takes its reaction back with `isReacted: false`. The reply itself
   * is unchanged: the controller writes the reaction to that message.
   */
  | {
      type: 'reaction';
      emoji: string;
      messageId?: string | undefined;
      isReacted?: boolean | undefined;
    }
  /** Says what the assistant is doing, such as `Searching recipes…`; an empty text clears it. */
  | { type: 'status'; text: string }
  /** Ends the reply. */
  | { type: 'finish' }
  /** Ends the reply as failed, with the reason to show. */
  | { type: 'error'; message: string };

/** The kinds of stream event. */
export type ChatStreamEventType = ChatStreamEvent['type'];

type EventOf<T extends ChatStreamEventType> = Extract<ChatStreamEvent, { type: T }>;
type Handler<T extends ChatStreamEventType> = (
  message: ChatMessageData,
  event: EventOf<T>,
  context: ChatStreamContext,
) => ChatMessageData;

const withParts = (message: ChatMessageData, parts: readonly ChatPart[]): ChatMessageData => ({
  ...message,
  parts,
});

/**
 * Appends to the open text part, the last part but for the sources list (sources arriving
 * between citations do not break the text), or starts a text part.
 */
function appendText(
  message: ChatMessageData,
  { text }: EventOf<'text-delta'>,
  context: ChatStreamContext,
) {
  const parts = closeOpenParts(message.parts, context, (part) => isAnswerText(part));
  const index = parts.findLastIndex((part) => part.type !== 'sources');
  const open = parts[index];
  if (open?.type === 'text' && !open.isUpdate && open.status === 'streaming') {
    return withParts(
      message,
      parts.map((part, position) =>
        position === index ? { ...open, text: open.text + text } : part,
      ),
    );
  }
  return withParts(message, [...parts, { type: 'text', text, status: 'streaming' }]);
}

/** Whether a part is text of the answer, not an update. */
const isAnswerText = (part: ChatPart) => part.type === 'text' && !part.isUpdate;

/** Appends to the update `id`, or starts it, completing the other open parts. */
function appendUpdate(
  message: ChatMessageData,
  { id, text }: EventOf<'update-delta'>,
  context: ChatStreamContext,
) {
  const isSame = (part: ChatPart) =>
    part.type === 'text' && part.isUpdate === true && part.id === id;
  const parts = closeOpenParts(message.parts, context, isSame);
  if (!parts.some(isSame)) {
    return withParts(message, [
      ...parts,
      { type: 'text', id, text, status: 'streaming', isUpdate: true },
    ]);
  }
  return withParts(
    message,
    parts.map((part) =>
      part.type === 'text' && isSame(part) ? { ...part, text: part.text + text } : part,
    ),
  );
}

function appendReasoning(
  message: ChatMessageData,
  { id, text }: EventOf<'reasoning-delta'>,
  context: ChatStreamContext,
) {
  const isSame = (part: ChatPart) => part.type === 'reasoning' && part.id === id;
  const parts = closeOpenParts(message.parts, context, isSame);
  if (!parts.some(isSame)) {
    return withParts(message, [...parts, { type: 'reasoning', id, text, status: 'streaming' }]);
  }
  return withParts(
    message,
    updatePart(parts, { type: 'reasoning', id }, (part) => ({ ...part, text: part.text + text })),
  );
}

/** Starts a tool call, running, or updates the name, label and arguments of the one with its id. */
function upsertToolCall(
  message: ChatMessageData,
  event: EventOf<'tool-call'>,
  context: ChatStreamContext,
) {
  // A host may yield an entire card. Its status, approval and result belong to the controller.
  const call: Omit<EventOf<'tool-call'>, 'type'> = { id: event.id, name: event.name };
  if ('target' in event) call.target = event.target;
  if ('label' in event) call.label = event.label;
  if ('args' in event) call.args = event.args;
  if ('kind' in event) call.kind = event.kind;
  const index = message.parts.findIndex((part) => part.type === 'tool-call' && part.id === call.id);
  const original = message.parts[index];
  if (original?.type !== 'tool-call') {
    return withParts(
      message,
      addPart(message.parts, { type: 'tool-call', status: 'running', ...call }, context),
    );
  }
  const next = { ...original, ...call };
  // Arguments can be arbitrary host values. Reuse their immutable identity after requesting approval.
  if (
    (original.approval || original.status === 'approval-requested') &&
    !hasSameInputs(original, next)
  ) {
    throw new Error('A changed tool call requires a new ID after an approval request.');
  }
  return withParts(message, message.parts.with(index, next));
}

/** Adds the mark of a compaction, or moves the one with its id on, keeping the tokens it leaves out. */
function upsertCompaction(
  message: ChatMessageData,
  { type: _type, ...mark }: EventOf<'compaction'>,
  context: ChatStreamContext,
) {
  const isSame = (part: ChatPart) => part.type === 'compaction' && part.id === mark.id;
  if (!message.parts.some(isSame))
    return withParts(message, addPart(message.parts, { type: 'compaction', ...mark }, context));
  return withParts(
    message,
    updatePart(message.parts, { type: 'compaction', id: mark.id }, (part) => ({
      ...part,
      status: mark.status,
      tokensBefore: mark.tokensBefore ?? part.tokensBefore,
      tokensAfter: mark.tokensAfter ?? part.tokensAfter,
    })),
  );
}

const handlers = {
  'text-delta': appendText,
  'update-delta': appendUpdate,
  'reasoning-delta': appendReasoning,
  'reasoning-end': (message, { id, durationMs }, context) =>
    withParts(
      message,
      updatePart(message.parts, { type: 'reasoning', id }, (part) => ({
        ...part,
        status: 'complete',
        durationMs: durationMs ?? part.durationMs ?? context.getElapsed?.(id),
      })),
    ),
  'tool-call': upsertToolCall,
  'tool-result': (message, { id, result, error, durationMs }, context) =>
    withParts(
      message,
      updatePart(message.parts, { type: 'tool-call', id }, (part) => ({
        ...part,
        status: part.status === 'denied' ? part.status : error ? 'failed' : 'succeeded',
        result,
        error,
        durationMs: durationMs ?? part.durationMs ?? context.getElapsed?.(id),
      })),
    ),
  'approval-request': (message, { id, scopeLabel }, context) =>
    withParts(
      message,
      updatePart(message.parts, { type: 'tool-call', id }, (part) =>
        context.autoApproves || context.alwaysAllowed?.includes(part.name)
          ? { ...part, status: 'running', approval: { scopeLabel, isAutoApproved: true } }
          : { ...part, status: 'approval-requested', approval: { scopeLabel } },
      ),
    ),
  question: (message, { id, questions }, context) =>
    withParts(
      message,
      addPart(message.parts, { type: 'question', id, questions, status: 'pending' }, context),
    ),
  plan: (message, { type: _type, ...plan }, context) =>
    withParts(message, addPart(message.parts, { type: 'plan', ...plan }, context)),
  'plan-step': (message, { planId, stepId, status }) =>
    withParts(
      message,
      updatePart(message.parts, { type: 'plan', id: planId }, (part) => ({
        ...part,
        steps: part.steps.map((step) => (step.id === stepId ? { ...step, status } : step)),
      })),
    ),
  compaction: upsertCompaction,
  usage: (message) => message,
  model: (message) => message,
  tokens: (message) => message,
  source: (message, { source }) => withParts(message, appendSource(message.parts, source)),
  file: (message, { attachment }, context) =>
    withParts(message, appendFile(closeOpenParts(message.parts, context), attachment)),
  code: (message, { type: _type, ...code }, context) =>
    withParts(message, addPart(message.parts, { type: 'code', ...code }, context)),
  diff: (message, { type: _type, ...diff }, context) =>
    withParts(message, addPart(message.parts, { type: 'diff', ...diff }, context)),
  custom: (message, { type: _type, ...custom }, context) =>
    withParts(message, addPart(message.parts, { type: 'custom', ...custom }, context)),
  reaction: (message) => message,
  status: (message, { text }) => ({ ...message, statusText: text || undefined }),
  finish: (message, _event, context) => endChatReply(message, { status: 'complete' }, context),
  error: (message, { message: error }, context) =>
    endChatReply(message, { status: 'error', error }, context),
} satisfies { [T in ChatStreamEventType]: Handler<T> };

/**
 * Folds one stream event into the assistant's reply and returns the new reply, leaving the given
 * one unchanged. Events about a part the reply does not hold (a result for an unknown tool call, a
 * step of an unknown plan), or of a type the library does not know, change nothing.
 */
export function reduceChatStream(
  message: ChatMessageData,
  event: ChatStreamEvent,
  context: ChatStreamContext = {},
): ChatMessageData {
  // A server can send events this version does not know.
  if (!Object.hasOwn(handlers, event.type)) return message;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each handler is stored under the event type it handles, so it takes this event
  const handler = handlers[event.type] as Handler<ChatStreamEventType>;
  return handler(message, event, context);
}
