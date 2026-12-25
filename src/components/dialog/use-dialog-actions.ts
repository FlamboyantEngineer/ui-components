'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { useLatest } from '../../utils/use-latest.js';
import { runPendingAction } from '../button/button.js';
import type { DialogProps } from './dialog.js';

/** Which built-in footer action runs. */
export type DialogActionSlot = 'primary' | 'secondary';

type DialogActionsOptions = Pick<DialogProps, 'primaryAction' | 'secondaryAction' | 'actions'>;

/** The action lifecycle of one opening of a modal. */
export interface DialogActions {
  /** The action whose promise is running. */
  running: DialogActionSlot | null;
  /** The message of the last failed attempt, until the next attempt or the next opening. */
  failure: string | null;
  /** Closes this opening of the modal. */
  close: () => void;
  /** Whether the action exists, is enabled and not pending, and no action is running. */
  canRun: (slot: DialogActionSlot) => boolean;
  /** Runs the action, keeping it pending until its promise settles. */
  run: (slot: DialogActionSlot) => void;
}

/**
 * Runs the footer actions of the enclosing modal. Each opening gets a generation, so a request from
 * an earlier opening never releases, fails or closes a later one, and closing clears the state.
 */
export function useDialogActions(
  state: { isOpen: boolean; close: () => void },
  options: DialogActionsOptions,
): DialogActions {
  const strings = useText(commonStrings);
  const [running, setRunning] = useState<DialogActionSlot | null>(null);
  // Refuses a second request issued in the same turn, before the pending state renders.
  const runningRef = useRef<DialogActionSlot | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { isOpen } = state;
  const latest = useLatest({ state, options });
  // Callbacks handed to the caller belong to one opening, even across changes to the actions.
  const [opening, setOpening] = useState(() => ({ isOpen }));
  if (isOpen !== opening.isOpen) {
    setOpening({ isOpen });
    if (!isOpen) {
      setRunning(null);
      setFailure(null);
    }
  }

  // An Activity may pause and resume the same opening: a request started before the pause is dropped
  // in a passive clean-up, which a Suspense fallback, hiding the dialog for a moment, does not run.
  const active = useRef<{ opening: typeof opening } | null>(null);
  useLayoutEffect(() => {
    if (active.current?.opening === opening) return;
    active.current = opening.isOpen ? { opening } : null;
    runningRef.current = null;
  }, [opening]);
  useEffect(
    () => () => {
      active.current = null;
      runningRef.current = null;
      setRunning(null);
    },
    [],
  );

  const close = useCallback(() => {
    if (active.current?.opening === opening) latest.current.state.close();
  }, [latest, opening]);

  const actionIn = (slot: DialogActionSlot) => {
    const current = latest.current.options;
    if (active.current?.opening !== opening || current.actions !== undefined) return undefined;
    return slot === 'primary' ? current.primaryAction : current.secondaryAction;
  };
  const canRun = (slot: DialogActionSlot) => {
    const action = actionIn(slot);
    return Boolean(action && !action.isDisabled && !action.isPending && !runningRef.current);
  };
  const run = (slot: DialogActionSlot) => {
    const request = active.current;
    const onPress = actionIn(slot)?.onPress;
    void runPendingAction({
      blocked: !canRun(slot),
      setPending: (pending) => {
        if (active.current !== request) return;
        runningRef.current = pending ? slot : null;
        setRunning(pending ? slot : null);
        if (pending) setFailure(null);
      },
      action: onPress
        ? () =>
            onPress(() => {
              if (active.current === request) close();
            })
        : undefined,
      onError: (error) => {
        if (active.current === request) setFailure(toErrorMessage(error, strings.actionFailed));
      },
    });
  };

  return { running, failure, close, canRun, run };
}
