'use client';

import { useRef } from 'react';
import { useStateFor } from '../../utils/use-state-for.js';
import { wrapIndex } from '../../utils/wrap-index.js';

interface ActiveOptionOptions {
  /** What the list answers: another query makes its first option active again. */
  query: string;
  /** How many options the list shows. */
  count: number;
  /** Whose list it is: another owner forgets the active option even for the same query. */
  owner?: object | undefined;
  /** Leaves Enter and Tab with Ctrl, Alt or Command held to the editor. */
  refusesModifiers?: boolean | undefined;
}

/**
 * What a key asks of an open list: insert the active option, wait for the list to come on screen
 * with an option to insert, close it, or nothing more, once it moved the active option.
 */
export type CompletionKeyAction = 'accept' | 'wait' | 'dismiss' | 'moved';

/** Whether the key accepts an option: Enter or Tab, without Shift. */
function isAcceptKey(event: KeyboardEvent, refusesModifiers: boolean): boolean {
  if (event.shiftKey) return false;
  if (refusesModifiers && (event.ctrlKey || event.metaKey || event.altKey)) return false;
  return event.key === 'Enter' || event.key === 'Tab';
}

/**
 * The active option of a list whose editor keeps its own matches, and the keys of
 * UIC-COMPLETION-LIST-2.3 while the list is open: the arrows move it, wrapping, and Enter and Tab
 * accept only an option the reader can see, once the list reports through `setShown` that it is on
 * screen. The editor does what the answer of `readKey` says; `null` leaves it the key.
 */
export function useActiveOption({
  query,
  count,
  owner,
  refusesModifiers = false,
}: ActiveOptionOptions) {
  const [active, setActive] = useStateFor(owner, { query: '', index: 0 });
  const shownRef = useRef(false);
  const activeIndex = active.query === query ? Math.max(0, Math.min(active.index, count - 1)) : 0;
  const setActiveIndex = (index: number) => setActive({ query, index });
  const setShown = (isShown: boolean) => {
    shownRef.current = isShown;
  };
  const readKey = (event: KeyboardEvent): CompletionKeyAction | null => {
    if (event.key === 'Escape') return 'dismiss';
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step !== undefined) {
      if (count === 0) return null;
      setActiveIndex(wrapIndex(activeIndex + step, count));
      return 'moved';
    }
    if (!isAcceptKey(event, refusesModifiers)) return null;
    return shownRef.current && count > 0 ? 'accept' : 'wait';
  };
  return { activeIndex, setActiveIndex, setShown, readKey };
}
