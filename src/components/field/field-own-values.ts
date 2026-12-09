'use client';

import { useState } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import type { FieldStateOptions } from './field-state.js';

/** The first defined value, or undefined when a field's value and default are both left out. */
export function firstDefined<T>(...values: Array<T | undefined>): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a field whose value and default are both left out holds undefined, which its T then includes
  return values.find((value) => value !== undefined) as T;
}

/**
 * The uncontrolled value (from the last controlled one once the caller stops controlling it) and
 * committed value (starting from the first of the committed value, the controlled value and the default).
 */
export function useOwnValues<T>({ value, committedValue, defaultValue }: FieldStateOptions<T>) {
  const [draft, setDraft] = useState(() => firstDefined(committedValue, defaultValue));
  useControlledHandover(value, setDraft);
  const [committed, setCommitted] = useState(() =>
    firstDefined(committedValue, value, defaultValue),
  );
  return { draft, setDraft, committed, setCommitted };
}
