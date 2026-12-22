import { isFocusLost } from '../../utils/composed-focus.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { focusMessage } from './transcript-commit.js';
import type { TranscriptRuntime, TranscriptSettings } from './transcript-runtime.js';

/** The message now in the place of `key`, which left the order `previous`, else the one before. */
function findNeighbour(
  { positions, messageKeys }: TranscriptRuntime,
  previous: readonly string[],
  key: string,
): string | undefined {
  let index = previous.indexOf(key) - 1;
  while (index >= 0 && !positions.has(previous[index] ?? '')) index -= 1;
  const before = previous[index];
  const place = before === undefined ? 0 : (positions.get(before) ?? 0);
  return messageKeys[place] ?? before;
}

/** The message that holds focus, or that opened the overlay holding it. */
export function findFocusHolder(runtime: TranscriptRuntime): string | null {
  return runtime.activeKey ?? runtime.overlayKey;
}

/**
 * Moves focus on when the message that held it, or that opened the overlay holding it, was removed
 * and took focus with it: to the message in its place, else the one before, else the transcript. `previous`
 * is the order it stood in, empty when the conversation is another one.
 */
export function restoreLostFocus(
  runtime: TranscriptRuntime,
  settings: TranscriptSettings,
  { key, previous }: { key: string | null; previous: readonly string[] },
) {
  if (key === null || runtime.positions.has(key)) return;
  runtime.activeKey = null;
  runtime.overlayKey = null;
  const root = settings.rootRef.current;
  if (settings.isInert || !root || !isFocusLost(getOwnerDocument(root))) return;
  const next = previous.includes(key) ? findNeighbour(runtime, previous, key) : undefined;
  const element = next === undefined ? root : runtime.registry.element(next);
  if (element) element.focus({ preventScroll: true });
  else if (next !== undefined) focusMessage(runtime, settings, { key: next, align: 'nearest' });
}
