'use client';

import { useState } from 'react';

/** A picker list holding more options than this renders only the options in view by default. */
const VIRTUAL_LIST_LENGTH = 100;

/**
 * Whether a picker list renders only the options in view: as `virtualized` says, else once it
 * holds more than 100 options. A list that became virtual stays so, so filtering never swaps the
 * list under the reader.
 */
export function usePickerVirtualized(virtualized: boolean | undefined, count: number): boolean {
  const isLong = count > VIRTUAL_LIST_LENGTH;
  const [wasLong, setWasLong] = useState(isLong);
  if (isLong && !wasLong) setWasLong(true);
  return virtualized ?? (isLong || wasLong);
}
