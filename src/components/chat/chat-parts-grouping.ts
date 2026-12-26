import { requireDefined } from '../../utils/require-defined.js';
import type { ChatStepsAction } from './chat-activity.js';
import { readToolCallKind, readToolCallStatus } from './chat-known-values.js';
import type { ChatPart, ChatReasoningPart, ChatToolCallPart } from './chat-part.js';
import type { ChatToolCallKind, ChatToolCallStatus } from './chat-tool-call.js';

/** A part that can be a step of a group: reasoning or a tool call. */
export type ChatStepPart = ChatReasoningPart | ChatToolCallPart;

/** A part shown on its own, keyed for rendering. */
interface ChatPartItem {
  kind: 'part';
  key: string;
  part: ChatPart;
  sourceStart?: number;
}

/** Consecutive steps shown as one group, keyed (and expanded) by its first step's id. */
export interface ChatStepsItem {
  kind: 'steps';
  id: string;
  steps: ChatStepPart[];
}

export type ChatPartsItem = ChatPartItem | ChatStepsItem;

function isStepPart(part: ChatPart): part is ChatStepPart {
  return part.type === 'reasoning' || (part.type === 'tool-call' && part.grouping !== 'standalone');
}

/** A part's React key: its type and id, or its type and position when it has no id. */
export function toPartKey(part: ChatPart, index: number): string {
  return part.id === undefined ? `${part.type}@${index}` : `${part.type}:${part.id}`;
}

/**
 * Whether a run of steps folds into a group: it holds a tool call. A lone call is grouped too, so
 * parts streamed after it never move it under a new parent and remount it.
 */
function isGroupedRun(steps: readonly ChatStepPart[]): boolean {
  return steps.some((step) => step.type === 'tool-call');
}

/**
 * The parts to render in order. A run of consecutive steps becomes one group when it holds a tool
 * call, even a lone one; a run of reasoning alone stays ungrouped.
 */
export function groupChatParts(parts: readonly ChatPart[]): ChatPartsItem[] {
  const items: ChatPartsItem[] = [];
  let start = 0;
  let sourceStart = 1;
  while (start < parts.length) {
    let end = start;
    while (end < parts.length && isStepPart(requireDefined(parts[end]))) end += 1;
    const steps = parts.slice(start, end).filter(isStepPart);
    const [first] = steps;
    if (first && isGroupedRun(steps)) {
      items.push({ kind: 'steps', id: first.id, steps });
    } else {
      steps.forEach((step, offset) => {
        items.push({ kind: 'part', key: toPartKey(step, start + offset), part: step });
      });
    }
    const next = parts[end];
    if (next) {
      items.push({ kind: 'part', key: toPartKey(next, end), part: next, sourceStart });
      if (next.type === 'sources') sourceStart += next.sources.length;
    }
    start = end + 1;
  }
  return items;
}

/** Whether a step is a tool call that did not succeed: refused, failed, stopped or still waiting. */
function isUndone(step: ChatStepPart): boolean {
  return step.type === 'tool-call' && step.status !== 'succeeded';
}

/** How many tool calls of the steps did not succeed. */
export function countUndone(steps: readonly ChatStepPart[]): number {
  return steps.filter(isUndone).length;
}

/**
 * How many tool calls of each kind succeeded, kinds in the order they first appear. A kind whose
 * calls all failed or were refused keeps its place, with the count 0.
 */
export function summarizeSteps(steps: readonly ChatStepPart[]): ChatStepsAction[] {
  const actions: ChatStepsAction[] = [];
  for (const step of steps) {
    if (step.type !== 'tool-call') continue;
    const kind = readToolCallKind(step.kind);
    const action = actions.find((entry) => entry.kind === kind);
    const count = isUndone(step) ? 0 : 1;
    if (action) action.count += count;
    else actions.push({ kind, count });
  }
  return actions;
}

/** The kind of the latest tool call in `steps` that runs; `undefined` while none does. */
export function findRunningKind(steps: readonly ChatStepPart[]): ChatToolCallKind | undefined {
  const running = steps.findLast((step) => step.type === 'tool-call' && step.status === 'running');
  return running?.type === 'tool-call' ? readToolCallKind(running.kind) : undefined;
}

/** A step still at work: reasoning that streams, or a tool call that waits to run or runs. */
export function isStepActive(step: ChatStepPart): boolean {
  if (step.type === 'reasoning') return step.status === 'streaming';
  return step.status === 'pending' || step.status === 'running';
}

/**
 * Whether a group runs: it ends a message that streams or a step in it is at work, or a tool call
 * in it runs, also once its message no longer streams (a reply the reader steered).
 */
export function isGroupRunning(
  steps: readonly ChatStepPart[],
  isStreaming: boolean,
  isLast: boolean,
): boolean {
  if (steps.some((step) => step.type === 'tool-call' && step.status === 'running')) return true;
  return isStreaming && (isLast || steps.some(isStepActive));
}

/** What a host reads of an automatic group of tool calls to label it. */
export interface ChatToolGroup {
  /** The kinds of the group's tool calls, each once, in the order they first appear. */
  kinds: readonly ChatToolCallKind[];
  /** Each tool call's status, in order. */
  statuses: readonly ChatToolCallStatus[];
  /** The group runs: it is the latest part of a reply that streams, or a step in it is at work, or a call in it runs. */
  isRunning: boolean;
}

/** The group of `steps` as a host reads it. */
export function describeToolGroup(
  steps: readonly ChatStepPart[],
  isRunning: boolean,
): ChatToolGroup {
  const calls = steps.filter((step) => step.type === 'tool-call');
  return {
    kinds: summarizeSteps(steps).map(({ kind }) => kind),
    statuses: calls.map((call) => readToolCallStatus(call.status)),
    isRunning,
  };
}
