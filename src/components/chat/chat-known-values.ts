// Message data comes from a server or a model as JSON that is typed but never checked. These read
// the values a part is drawn by, so one the library does not know cannot stop the chat.

import type { ChatPlanStep, ChatPlanStepStatus } from './chat-activity.js';
import type { ChatCompactionStatus } from './chat-part.js';
import type { ChatToolCallKind, ChatToolCallStatus } from './tool-call-parts.js';

const toolCallKinds: Readonly<Record<ChatToolCallKind, true>> = {
  read: true,
  edit: true,
  command: true,
  search: true,
  fetch: true,
  other: true,
};

const toolCallStatuses: Readonly<Record<ChatToolCallStatus, true>> = {
  pending: true,
  running: true,
  'approval-requested': true,
  succeeded: true,
  failed: true,
  denied: true,
  cancelled: true,
};

const planStepStatuses: Readonly<Record<ChatPlanStepStatus, true>> = {
  pending: true,
  'in-progress': true,
  done: true,
  failed: true,
  skipped: true,
};

const compactionStatuses: Readonly<Record<ChatCompactionStatus, true>> = {
  running: true,
  complete: true,
  stopped: true,
  failed: true,
};

/** A compaction's status; `complete` for one the library does not know. */
export function readCompactionStatus(status: ChatCompactionStatus): ChatCompactionStatus {
  return Object.hasOwn(compactionStatuses, status) ? status : 'complete';
}

/** A tool call's kind; `other` for none or one the library does not know. */
export function readToolCallKind(kind: ChatToolCallKind | undefined): ChatToolCallKind {
  return kind !== undefined && Object.hasOwn(toolCallKinds, kind) ? kind : 'other';
}

/** A tool call's status; `pending` for one the library does not know. */
export function readToolCallStatus(status: ChatToolCallStatus): ChatToolCallStatus {
  return Object.hasOwn(toolCallStatuses, status) ? status : 'pending';
}

function hasKnownStatus({ status }: ChatPlanStep): boolean {
  return Object.hasOwn(planStepStatuses, status);
}

/** A plan's steps, those with a status the library does not know pending. */
export function readPlanSteps(steps: readonly ChatPlanStep[]): readonly ChatPlanStep[] {
  if (steps.every(hasKnownStatus)) return steps;
  return steps.map((step) => (hasKnownStatus(step) ? step : { ...step, status: 'pending' }));
}
