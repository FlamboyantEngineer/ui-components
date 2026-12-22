'use client';

import { type FocusEvent, useLayoutEffect, useRef } from 'react';

/**
 * Whether React Aria is reading the input's text back (Enter, Tab, blur) while that text is still
 * the one the field wrote for its value. React Aria parses the shown text on those events and
 * reports it as a change, which would round a value finer than its format (1.23456 shown as
 * `1.235`); an unedited text stands for the value itself (UIC-NUMBER-FIELD-2.1). The text counts
 * as unedited when it equals the text the input showed when the visit began or the value last
 * changed, however it got back there (typed and deleted, retyped, pasted). `start` runs in the
 * capture phase of Enter, Tab and blur, before React Aria's own handlers; the reading ends once
 * the event is done or another key, press or wheel begins (`stop`).
 */
export function useTextReading<T>(value: T) {
  const isReading = useRef(false);
  // The input of this visit, and the text the field wrote into it for the value.
  const visited = useRef<{ input: HTMLInputElement; written: string } | null>(null);
  // A value set during the visit (a step, a commit) writes a new text.
  useLayoutEffect(() => {
    const visit = visited.current;
    if (visit) visit.written = visit.input.value;
  }, [value]);
  const stop = () => {
    isReading.current = false;
  };
  return {
    start: () => {
      isReading.current = true;
      // Browsers may run a following key or pointer event before this timer, so those stop the
      // reading themselves (`stop`).
      setTimeout(stop);
    },
    stop,
    /** A new visit starts with the text the field wrote. */
    visit: (event: FocusEvent<HTMLInputElement>) => {
      visited.current = { input: event.currentTarget, written: event.currentTarget.value };
    },
    /** The text the field wrote, while the input shows another. */
    getReplaced: (): string | null => {
      const visit = visited.current;
      return visit && visit.input.value !== visit.written ? visit.written : null;
    },
    isUnedited: () => {
      const visit = visited.current;
      return isReading.current && visit !== null && visit.input.value === visit.written;
    },
  };
}
