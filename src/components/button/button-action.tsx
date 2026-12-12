'use client';

import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useRef,
  useState,
} from 'react';
import type { PressEvent } from '../../core/events.js';
import { isThenable } from '../../utils/is-thenable.js';
import type { ElementRender } from '../../utils/render-element.js';
import { useActiveAfter } from '../../utils/use-delayed-flag.js';
import type { ButtonProps, ButtonRenderState } from './button.js';
import type { ButtonStateProps } from './button-state.js';
import { type PendingAction, runPendingAction } from './pending-action.js';

/** The pending lifecycle shared by buttons and controls that run work. */
export interface ButtonActionProps {
  /** Receives a failed action; without it the error is rethrown. */
  onError?: ((cause: unknown) => void) | undefined;
  /** Milliseconds before showing pending, while repeat presses are already refused. Defaults to zero. */
  pendingDelay?: number | undefined;
}

/**
 * The pending lifecycle of a control that runs actions: `pending` is the caller's `isPending`, else
 * whether an action the control started is unsettled. `run` starts an action unless the control is
 * disabled or pending, and `isBusy` says, ahead of the next render, whether one is still running.
 */
export function usePendingAction({
  isPending,
  isDisabled,
  onError,
}: Pick<ButtonProps, 'isPending' | 'onError'> & { isDisabled: boolean }) {
  const [internalPending, setInternalPending] = useState(false);
  const running = useRef(false);
  const pending = isPending ?? internalPending;
  const run = useCallback(
    (action: PendingAction) => {
      if (running.current) return;
      if (isDisabled || pending) return;
      let result;
      try {
        result = action?.();
      } catch (error) {
        if (!onError) throw error;
        onError(error);
        return;
      }
      if (!isThenable(result)) return;
      void runPendingAction({
        blocked: false,
        setPending: (next) => {
          running.current = next;
          setInternalPending(next);
        },
        action: () => result,
        onError,
      });
    },
    [isDisabled, pending, onError],
  );
  return { pending, run, isBusy: () => running.current || pending };
}

type ClickAdmission = 'pressed' | 'admitted' | null;

/**
 * Draws a submit or reset button that keeps its type while pending and cancels the native
 * activation of a click that arrives while `isBusy`, unless it is the click of the press that
 * started the action (`admitted`). React Aria turns a pending submit button into a plain one,
 * which in a browser lands before the click that started the action submits; a click guard instead
 * lets that click submit and refuses the repeats, also during `pendingDelay`. Space presses before
 * its click, so the action is already running when that click arrives.
 */
function useActivationGuard(
  type: 'submit' | 'reset',
  guard: { isBusy: () => boolean; admission: RefObject<ClickAdmission> },
  render: ButtonProps['render'],
): ElementRender<'button', ButtonRenderState> {
  // Enter clicks before the press ends, Space afterwards. Only a press still waiting for
  // its click can admit one once the action starts.
  const beginPress = () => {
    guard.admission.current = guard.isBusy() ? null : 'pressed';
  };
  return (props, state) => {
    const guarded = {
      ...props,
      type,
      onKeyDownCapture: (event: KeyboardEvent<HTMLButtonElement>) => {
        beginPress();
        props.onKeyDownCapture?.(event);
      },
      onPointerDownCapture: (event: PointerEvent<HTMLButtonElement>) => {
        beginPress();
        props.onPointerDownCapture?.(event);
      },
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (guard.isBusy() && guard.admission.current !== 'admitted') event.preventDefault();
        guard.admission.current = null;
        props.onClick?.(event);
      },
    };
    return render ? (
      render(guarded, state)
    ) : (
      <button {...guarded} type={type === 'reset' ? 'reset' : 'submit'} />
    );
  };
}

/** Runs a promise-returning press and keeps native submit activation guarded while it settles. */
export function useButtonAction({
  onPress,
  onError,
  isPending,
  isDisabled = false,
  pendingDelay = 0,
  type,
  render,
  href,
}: ButtonStateProps & ButtonActionProps) {
  const { pending, run, isBusy } = usePendingAction({ isPending, isDisabled, onError });
  const showsPending = useActiveAfter(pending, pendingDelay);
  // The press that starts an action admits the click it dispatches in the same task, and no other.
  const admission = useRef<ClickAdmission>(null);
  const handlePress = useCallback(
    (event: PressEvent) => {
      const wasBusy = isBusy();
      run(onPress ? () => onPress(event) : undefined);
      if (wasBusy || !isBusy() || admission.current !== 'pressed') return;
      admission.current = 'admitted';
      setTimeout(() => {
        admission.current = null;
      });
    },
    [run, isBusy, onPress],
  );
  const submits = !isDisabled && (type === 'submit' || type === 'reset');
  const guarded = useActivationGuard(
    type === 'reset' ? 'reset' : 'submit',
    { isBusy, admission },
    render,
  );
  return {
    onPress: href === undefined ? handlePress : onPress,
    isPending: href === undefined && showsPending,
    render: submits ? guarded : render,
    /** Activation is refused from the start of the pending state, ahead of its indicator. */
    isBusy: href === undefined && pending,
  };
}
