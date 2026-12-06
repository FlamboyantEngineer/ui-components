'use client';

import { useRef } from 'react';

/**
 * Whether React Aria is reading the input's text back (Enter, Tab, blur) while that text is still
 * the one the field wrote for its value. React Aria parses the shown text on those events and
 * reports it as a change, which would round a value finer than its format (1.23456 shown as
 * `1.235`); an unedited text stands for the value itself (UIC-NUMBER-FIELD-2.1). `start` runs in
 * the capture phase of Enter, Tab and blur, before React Aria's own handlers; the reading ends
 * once the event is done or another key, press or wheel begins (`stop`).
 */
export function useTextReading<T>(value: T) {
  const isReading = useRef(false);
  // The value whose text the reader edited during this visit; a value set since then wrote a new text.
  const editedFrom = useRef<{ value: T } | null>(null);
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
    visit: () => {
      editedFrom.current = null;
    },
    edit: () => {
      editedFrom.current = { value };
    },
    isUnedited: () =>
      isReading.current &&
      !(editedFrom.current !== null && Object.is(editedFrom.current.value, value)),
  };
}
