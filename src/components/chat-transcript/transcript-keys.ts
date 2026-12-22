import { requireDefined } from '../../utils/require-defined.js';
import type { TranscriptOrder } from './transcript-heights.js';
import {
  isTranscriptMessage,
  resolveMessageKey,
  type TranscriptRuntime,
} from './transcript-runtime.js';
import type { TranscriptSelection } from './transcript-selection.js';

/** A render's children: their keys in order, each one's index, and the keys known to be parts. */
export interface TranscriptKeys extends TranscriptOrder {
  parts: ReadonlySet<string>;
}

/** The part right before the message focus waits for: a separator comes into view with it. */
function findPartBefore(
  runtime: TranscriptRuntime,
  { keys, indexOf, parts }: TranscriptKeys,
  key: string | undefined,
) {
  const index = key === undefined ? undefined : indexOf.get(key);
  const previous = index === undefined ? undefined : keys[index - 1];
  const isPart = previous !== undefined && !isTranscriptMessage(runtime, previous, parts);
  return isPart ? previous : undefined;
}

/** The most messages a selection keeps mounted. */
const selectionLimit = 500;

/** The children from a selection's first message to its last, counted from where it began. */
function listSelected(
  selection: TranscriptSelection | null,
  { keys, indexOf }: TranscriptOrder,
): readonly string[] {
  const first = selection === null ? undefined : indexOf.get(selection.first);
  const last = selection === null ? undefined : indexOf.get(selection.last);
  if (first === undefined || last === undefined) return [];
  return selection?.isForward
    ? keys.slice(first, Math.min(last + 1, first + selectionLimit))
    : keys.slice(Math.max(first, last + 1 - selectionLimit), last + 1);
}

/** The children a virtualized transcript keeps mounted wherever its window is. */
export function collectForced(
  runtime: TranscriptRuntime,
  children: TranscriptKeys,
  { arrivals, highlight }: { arrivals: readonly string[]; highlight: string | undefined },
) {
  const pending = runtime.pendingFocus?.key;
  return [
    runtime.activeKey,
    pending,
    findPartBefore(runtime, children, pending),
    runtime.keeper.anchorKey(),
    runtime.keeper.snapshot()?.key,
    runtime.registry.view.get().tabStopKey,
    highlight,
    ...children.keys.slice(-2),
    ...runtime.streaming,
    ...arrivals,
    ...listSelected(runtime.selection, children),
  ];
}

/** How many messages there are from the first unread one to the end, read from there on. */
export function countUnread(
  runtime: TranscriptRuntime,
  { keys, indexOf, parts }: TranscriptKeys,
  firstUnreadId?: string,
) {
  const key = resolveMessageKey(runtime, firstUnreadId);
  if (key !== undefined && keys === runtime.keys && parts === runtime.parts) {
    const position = runtime.positions.get(key);
    return position === undefined ? 0 : runtime.positions.size - position + 1;
  }
  const start = key === undefined ? undefined : indexOf.get(key);
  if (start === undefined) return 0;
  let count = 0;
  for (let index = start; index < keys.length; index += 1) {
    if (isTranscriptMessage(runtime, requireDefined(keys[index]), parts)) count += 1;
  }
  return count;
}
