'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { warnInDevelopment } from '../utils/warn-in-development.js';

/** Keeps `value` in the holder the handover reads when control ends. */
function remember<T>(holder: { value: T | undefined }, value: T): void {
  holder.value = value;
}

/**
 * Hands a controlled value over to the own copy when the caller stops controlling it: on the render
 * where `value` turns `undefined`, `setOwn` receives the last controlled value, so the shown value
 * stays where it was rather than going back to a default, and a development build warns, as React
 * does for an input. An undefined setter skips the handover when another source, such as a
 * storage key, owns the value on release.
 */
export function useControlledHandover<T>(
  value: T | undefined,
  setOwn: ((update: (own: T) => T) => void) | undefined,
): void {
  const isControlled = value !== undefined;
  // Flips only when control changes hands, so a value built anew on each render costs nothing.
  const [wasControlled, setWasControlled] = useState(isControlled);
  // The last controlled value a commit showed; the same object for the component's whole life.
  const [last] = useState<{ value: T | undefined }>(() => ({ value }));
  useLayoutEffect(() => {
    if (value !== undefined) remember(last, value);
  });
  if (wasControlled === isControlled) return;
  setWasControlled(isControlled);
  if (isControlled || !setOwn) return;
  setOwn((own) => (last.value === undefined ? own : last.value));
  warnInDevelopment(
    'A component went from controlled to uncontrolled: its value became undefined. It keeps the last controlled value; pass a default instead of undefined, or keep it controlled.',
  );
}

/**
 * A value the caller may control. A defined `value` wins; otherwise the hook holds its own copy,
 * starting at `defaultValue`, and from the last controlled value when the caller stops controlling
 * it ({@link useControlledHandover}). Setting it updates the own copy only when uncontrolled, and reports
 * the change through `onChange` unless the new value is the current one (`Object.is`), as React
 * Aria's controlled state does.
 */
export function useControllableState<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (value: T) => void,
): [T, (next: T) => void] {
  const [own, setOwn] = useState(defaultValue);
  useControlledHandover(value, setOwn);
  const isControlled = value !== undefined;
  const shown = isControlled ? value : own;
  // The last uncontrolled set and the value shown when it was made: a second set before the field
  // renders again compares with the first one's value, not with the value still shown. A controlled
  // set always compares with the controlled value, since the own copy no longer shows.
  const lastSetRef = useRef<{ from: T; to: T } | null>(null);
  // A set made before the caller took control is forgotten once control changes hands, since the
  // own copy then starts from the last controlled value.
  useLayoutEffect(() => {
    lastSetRef.current = null;
  }, [isControlled]);
  const setValue = (next: T) => {
    const last = isControlled ? null : lastSetRef.current;
    const current = last && Object.is(last.from, shown) ? last.to : shown;
    if (Object.is(next, current)) return;
    if (!isControlled) {
      setOwn(next);
      lastSetRef.current = { from: shown, to: next };
    }
    onChange?.(next);
  };
  return [shown, setValue];
}
