import { act } from '@testing-library/react';
import { useState } from 'react';
import {
  type UnsavedChangesOptions,
  useUnsavedChanges,
} from '../src/components/unsaved-changes-guard/unsaved-changes-guard.js';

/**
 * An editor that its own Save or Discard, once finished, leaves clean; an action it is given later
 * stands for newer work, so the editor is dirty again until that action runs.
 */
export function Source(props: UnsavedChangesOptions) {
  const [finished, setFinished] = useState<unknown>(null);
  const track = (action: UnsavedChangesOptions['onSave']) =>
    action &&
    (async () => {
      await action();
      setFinished(() => action);
    });
  const isDone = finished !== null && (finished === props.onSave || finished === props.onDiscard);
  useUnsavedChanges({
    ...props,
    isDirty: Boolean(props.isDirty) && !isDone,
    onSave: track(props.onSave),
    onDiscard: track(props.onDiscard),
  });
  return null;
}

/** Settles `promise` within the test's act scope and reports what it resolved to, or `pending`. */
export async function settled<T>(promise: Promise<T>): Promise<T | 'pending'> {
  let value: T | 'pending' = 'pending';
  void promise.then((result) => (value = result));
  await act(async () => {
    await Promise.resolve();
  });
  return value;
}

/** The names of the open question's actions, in order. */
export const actionNames = () =>
  [...document.querySelectorAll('.ui-dialog__actions button')].map((button) => button.textContent);
