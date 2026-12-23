// The steps between the changes of a compare view, by its keys and its Previous and Next buttons:
// the text diff, the merge view and the redline compare.

import type { KeyboardEvent } from 'react';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { readCommandKey } from '../shortcut/shortcut-match.js';

/**
 * The step a key press asks for: `1` for N, `-1` for P, `null` for any other key, a chord, or a key
 * pressed in an editable element or in `ownSelector`, which keeps its keys.
 */
export function readChangeStep(event: KeyboardEvent, ownSelector?: string): 1 | -1 | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (isEditableTarget(event.target, ownSelector)) return null;
  const key = readCommandKey(event);
  if (key === 'n') return 1;
  return key === 'p' ? -1 : null;
}

/** The changes a step back and a step on lead to, by number. */
interface ChangeSteps {
  previous: number;
  next: number;
}

/**
 * The changes one before and one after the current one, which may lie outside the list; the first
 * change is next while none is current.
 */
export function readChangeSteps(current: number | null): ChangeSteps {
  if (current === null) return { previous: -1, next: 0 };
  return { previous: current - 1, next: current + 1 };
}
