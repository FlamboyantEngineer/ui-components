'use client';

// How a field takes an edit and commits it, for hosts that apply a change at once, later or never.

import { useCallback, useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { FieldStateOptions } from './field-state.js';

export type ValueEquality<T> = (left: T, right: T) => boolean;

/**
 * Holds a field's changes while a native form reset goes through its listeners, so a building block
 * that resets itself (as React Aria's controls do) changes nothing until the reset is known not to
 * be cancelled (UIC-FIELD-2.6). The form binding reads it, with the field's value equality, from the
 * state under this key.
 */
export const fieldReset = Symbol('fieldReset');

/** Whether the field's changes are held; `setValue` ignores changes while they are. */
interface FieldChangeHold {
  isHeld: boolean;
}

/** What a native reset needs from the field: its change hold, its value equality and the reset. */
export interface FieldResetContract<T> {
  hold: FieldChangeHold;
  isEqual: (left: T, right: T) => boolean;
  /**
   * Puts `initial` back as the form's act, not an edit: whatever the lock, without marking the
   * value changed; the field forgets that it was touched, changed or revealed and its draft issue,
   * and `initial` becomes the committed value (UIC-FIELD-2.6).
   */
  reset: (initial: T) => void;
}

/**
 * The committed render's value, committed value, options and lock. Actions in one event update it so
 * they see each other; a render that has not committed (a suspended transition) never replaces it.
 */
export interface LatestSnapshot<T> {
  value: T;
  committedValue: T;
  options: FieldStateOptions<T>;
  isLocked: boolean;
  isEqual: ValueEquality<T>;
}

/**
 * A controlled value the field asked its caller for and has not seen rendered: the caller may answer
 * in this event, in a later render (a transition, a store that notifies in a microtask), with
 * another value, or not at all.
 */
interface UnsettledEdit<T> {
  /** What the field may still show before the answer: the value edited from, then earlier edits. */
  stale: readonly T[];
  next: T;
  /** `commit()` ran before an answer rendered: the edited value is committed once it renders. */
  isCommitted: boolean;
  /** `commit()` ran on the stale value still shown: the edit was finished without its answer. */
  isGivenUp: boolean;
  /** The field has rendered since the edit and still showed a stale value. */
  isLate: boolean;
}

/**
 * The way a field commits as focus leaves it, kept on its state under this key: as `commit()`, but
 * not a second time for a value `onCommit` has already had, while its caller still saves it.
 */
const fieldLeaveCommit = Symbol('fieldLeaveCommit');

/** The entry a field's state carries for `commitOnLeave`. */
export function toLeaveCommit(commitUnreported: () => void) {
  return { [fieldLeaveCommit]: commitUnreported };
}

/** Commits because focus leaves the field, unless the caller already has the value to save. */
export function commitOnLeave(state: { commit: () => void; [fieldLeaveCommit]?: () => void }) {
  const leave = state[fieldLeaveCommit] ?? state.commit;
  leave();
}

interface EditTracker<T> {
  /** Starts an edit to `next`, which replaces the one before it. */
  begin: (next: T) => void;
  /** Forgets the edit and the last commit, as a reset does. */
  drop: () => void;
}

/**
 * Sets the value being edited, unless the field is locked or a native reset holds its changes. The
 * hold is the same object for the field's whole life.
 */
export function useSetValue<T>(
  latestRef: { current: LatestSnapshot<T> },
  setters: { edit: EditTracker<T>; setDraft: (value: T) => void; markChanged: () => void },
) {
  const { edit, setDraft, markChanged } = setters;
  const [hold] = useState<FieldChangeHold>(() => ({ isHeld: false }));
  const setValue = useCallback(
    (next: T) => {
      const current = latestRef.current;
      if (current.isLocked || hold.isHeld) return;
      edit.begin(next);
      current.value = next;
      markChanged();
      if (current.options.value === undefined) setDraft(next);
      current.options.onChange?.(next);
    },
    [latestRef, hold, edit, setDraft, markChanged],
  );
  return { setValue, hold };
}

/** What `onCommit` last had, with the committed value then. */
interface ReportedCommit<T> {
  value: T;
  committedValue: T;
}

/** Forgets the last reported commit once the value or the committed value has changed since. */
function useForgetReported<T>(
  latestRef: { current: LatestSnapshot<T> },
  reportedRef: { current: ReportedCommit<T> | null },
) {
  useLayoutEffect(() => {
    const reported = reportedRef.current;
    const { value, committedValue, isEqual } = latestRef.current;
    if (!reported) return;
    const isUnchanged =
      isEqual(value, reported.value) && isEqual(committedValue, reported.committedValue);
    if (!isUnchanged) reportedRef.current = null;
  });
}

/**
 * Commits the value: right away, or, after a controlled value changed, once the caller's answer has
 * rendered, in this render or a later one (a caller may change what it was given, or ignore it), so
 * the committed value is always one the field shows. While the field still shows a value from before
 * the edit the commit waits for the value the reader made; another value, the next edit, a lock, a
 * reset or unmounting ends the wait without a commit. A second `commit()` commits what the field
 * shows. A controlled value that comes from no edit is the caller's, so it becomes the committed
 * value without `onCommit`.
 */
export function useCommit<T>(
  latestRef: { current: LatestSnapshot<T> },
  setCommitted: (value: T) => void,
) {
  const editRef = useRef<UnsettledEdit<T> | null>(null);
  const reportedRef = useRef<ReportedCommit<T> | null>(null);
  const shownRef = useRef<{ value: T } | null>(null);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const [edit] = useState<EditTracker<T>>(() => ({
    begin: (next) => {
      const { options, value, isEqual } = latestRef.current;
      if (!isEqual(value, next)) reportedRef.current = null;
      if (options.value === undefined) return;
      const prior = editRef.current;
      const stale = prior ? [...prior.stale, prior.next] : [value];
      editRef.current = { stale, next, isCommitted: false, isGivenUp: false, isLate: false };
    },
    drop: () => {
      editRef.current = null;
      reportedRef.current = null;
    },
  }));
  const commitShown = useCallback(() => {
    const current = latestRef.current;
    if (current.isEqual(current.value, current.committedValue)) return false;
    reportedRef.current = { value: current.value, committedValue: current.committedValue };
    current.committedValue = current.value;
    if (current.options.committedValue === undefined) setCommitted(current.value);
    current.options.onCommit?.(current.value);
    return true;
  }, [latestRef, setCommitted]);
  /** Takes the shown value as committed: the caller gave it, so there is nothing to report. */
  const adoptShown = useCallback(() => {
    const { value, committedValue, options, isEqual } = latestRef.current;
    const isOwned = options.value === undefined || options.committedValue !== undefined;
    if (isOwned || options.tracksChanges === false || isEqual(value, committedValue)) return;
    latestRef.current.committedValue = value;
    setCommitted(value);
  }, [latestRef, setCommitted]);
  const commit = useCallback(() => {
    const current = latestRef.current;
    if (current.isLocked || current.options.tracksChanges === false) return;
    const unsettled = editRef.current;
    if (!unsettled || unsettled.isLate) {
      if (commitShown()) editRef.current = null;
      else if (unsettled) unsettled.isGivenUp = true;
      return;
    }
    unsettled.isCommitted = true;
    rerender();
  }, [latestRef, commitShown]);
  const commitUnreported = useCallback(() => {
    if (!reportedRef.current) commit();
  }, [commit]);
  useForgetReported(latestRef, reportedRef);
  useLayoutEffect(() => {
    const { value, isEqual, isLocked } = latestRef.current;
    const isNew = shownRef.current !== null && !isEqual(value, shownRef.current.value);
    shownRef.current = { value };
    const unsettled = editRef.current;
    if (!unsettled) {
      if (isNew) adoptShown();
      return;
    }
    const isAnswer = isEqual(value, unsettled.next);
    const isStale = !isAnswer && unsettled.stale.some((stale) => isEqual(stale, value));
    if (isStale && !isLocked) {
      unsettled.isLate = true;
      return;
    }
    editRef.current = null;
    if (isLocked) return;
    // A caller that answers at once may change what it was given. A later value the reader did not
    // make is the caller's own, unless the reader is still editing.
    if (isAnswer || !unsettled.isLate) {
      if (unsettled.isCommitted) commitShown();
    } else if (unsettled.isCommitted || unsettled.isGivenUp) {
      adoptShown();
    }
  });
  return { edit, commit, commitUnreported };
}

/**
 * The native reset (`FieldResetContract.reset`): `onChange` when the value changes, `onCommit` once
 * when the committed value changes, and the reveal flags and draft issue cleared.
 */
export function useReset<T>(
  latestRef: { current: LatestSnapshot<T> },
  setters: {
    edit: EditTracker<T>;
    setDraft: (value: T) => void;
    setCommitted: (value: T) => void;
    forget: () => void;
  },
) {
  const { edit, setDraft, setCommitted, forget } = setters;
  return useCallback(
    (initial: T) => {
      const current = latestRef.current;
      edit.drop();
      forget();
      if (!current.isEqual(current.value, initial)) {
        current.value = initial;
        if (current.options.value === undefined) setDraft(initial);
        current.options.onChange?.(initial);
      }
      if (current.options.tracksChanges === false) return;
      if (current.isEqual(current.committedValue, initial)) return;
      current.committedValue = initial;
      if (current.options.committedValue === undefined) setCommitted(initial);
      current.options.onCommit?.(initial);
    },
    [latestRef, edit, setDraft, setCommitted, forget],
  );
}
