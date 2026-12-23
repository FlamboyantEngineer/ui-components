'use client';

import {
  type FormEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { getComposedActiveElement, isFocusLost } from '../../utils/composed-focus.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { useFocusRecovery } from '../../utils/use-focus-recovery.js';
import { useRetainedKey } from '../../utils/use-retained-key.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { runPendingAction } from '../button/button.js';
import type { StepsItemStatus } from '../steps/steps.js';
import type { WizardProps, WizardStep } from './wizard.js';

type NavigationOptions = Pick<
  WizardProps,
  'steps' | 'currentKey' | 'defaultCurrentKey' | 'onCurrentKeyChange' | 'onFinish'
>;

/** The step a wizard shows and the moves the reader can make from it. */
export interface WizardNavigation {
  /** The position of the shown step. */
  index: number;
  /** Each step's outcome, in order; none for the current step unless it failed. */
  statuses: Array<StepsItemStatus | undefined>;
  /** While the shown step's check or the finish runs. */
  isPending: boolean;
  /** The shown step failed its check: its message, or `null` when it gave none. */
  failure: { message: string | null } | null;
  /** The last step passed and `onFinish` succeeded: every step is settled and none is current. */
  isFinished: boolean;
  /** The wizard's root, whose focus is kept when the shown step goes. */
  rootRef: RefObject<HTMLDivElement | null>;
  /** The heading focus moves to after each move. */
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Runs the shown step's check, then moves to the next step or finishes. */
  submit: (event: FormEvent<HTMLFormElement>) => void;
  /** Moves to a step without checking the shown one. */
  goTo: (id: Key) => void;
  /** Passes over the shown step, marking it skipped. */
  skip: () => void;
}

/** A check's answer that keeps the reader on the step: `false`, or a message to show. */
function toFailure(result: boolean | string | void): WizardNavigation['failure'] {
  if (result === false) return { message: null };
  return typeof result === 'string' && result !== '' ? { message: result } : null;
}

const noSkippedSteps: ReadonlySet<Key> = new Set();

function withMark(keys: ReadonlySet<Key>, key: Key, isMarked: boolean): ReadonlySet<Key> {
  if (keys.has(key) === isMarked) return keys;
  const next = new Set(keys);
  if (isMarked) next.add(key);
  else next.delete(key);
  return next;
}

interface StatusState {
  index: number;
  skipped: ReadonlySet<Key>;
  hasFailed: boolean;
  isFinished: boolean;
}

/** Where each step stands: settled before the shown one, upcoming after it, all settled once finished. */
function toStatuses(
  steps: readonly WizardStep[],
  { index, skipped, hasFailed, isFinished }: StatusState,
): Array<StepsItemStatus | undefined> {
  return steps.map((step, position) => {
    if (position > index) return 'upcoming';
    // The current step is current by `currentKey`; it carries only a failure.
    if (position === index && !isFinished) return hasFailed ? 'error' : undefined;
    return step.isOptional && skipped.has(step.id) ? 'skipped' : 'complete';
  });
}

/**
 * The Next or Finish under way and whether it is pending. Leaving the step or workflow it started in,
 * or unmounting, aborts it and ends the pending state.
 */
function useAttempts(shownId: Key | undefined, stepIds: readonly Key[]) {
  // The steps in order, so a replaced workflow differs from the one a check started in.
  const workflow = useStableArray(stepIds);
  const [isPending, setPending] = useState(false);
  // Refuses a second submit in the same turn, before the pending state renders.
  const runningRef = useRef(false);
  const attemptRef = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      attemptRef.current?.abort();
      attemptRef.current = null;
      runningRef.current = false;
      setPending(false);
    },
    [shownId, workflow],
  );
  return { isPending, setPending, runningRef, attemptRef, workflow };
}

/** A failed check and the step and workflow it checked. */
interface OwnedFailure {
  failure: NonNullable<WizardNavigation['failure']>;
  stepId: Key | undefined;
  workflow: readonly Key[];
}

/**
 * The shown step's failure. A failure belongs to the step and workflow whose check produced it:
 * once the wizard shows another step, however it got there, or its steps change, the failure is
 * dropped, so it never shows on another step or on a return to its own.
 */
function useStepFailure(stepId: Key | undefined, workflow: readonly Key[]) {
  const [owned, setOwned] = useState<OwnedFailure | null>(null);
  const isOwned = owned !== null && owned.stepId === stepId && owned.workflow === workflow;
  if (owned !== null && !isOwned) setOwned(null);
  const setFailure = (failure: WizardNavigation['failure']) =>
    setOwned(failure === null ? null : { failure, stepId, workflow });
  return [isOwned ? owned.failure : null, setFailure] as const;
}

/**
 * Whether the workflow finished: the last step passed and `onFinish` succeeded. Like a failure it
 * belongs to the step and workflow it finished, so showing another step (Back, a step in the list,
 * a controlled move) or replacing the steps makes the workflow unfinished again.
 */
function useFinished(stepId: Key | undefined, workflow: readonly Key[]) {
  const [owned, setOwned] = useState<{ stepId: Key | undefined; workflow: readonly Key[] } | null>(
    null,
  );
  const isOwned = owned !== null && owned.stepId === stepId && owned.workflow === workflow;
  if (owned !== null && !isOwned) setOwned(null);
  const markFinished = () => setOwned({ stepId, workflow });
  return [isOwned, markFinished] as const;
}

interface StepFocusRequest {
  id: Key;
  origin: Element | null;
  workflow: readonly Key[];
}

/**
 * Focus follows the requested step once it shows, unless a newer control holds focus. A step the
 * host replaces with focus in it hands focus to the heading of the step shown instead.
 */
function useStepFocus(shownId: Key | null, workflow: readonly Key[]) {
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousId = useRef(shownId);
  useFocusRecovery(rootRef, () => (previousId.current === shownId ? null : headingRef.current));
  useLayoutEffect(() => {
    previousId.current = shownId;
  }, [shownId]);
  const request = useRef<StepFocusRequest | null>(null);
  useEffect(() => {
    const asked = request.current;
    request.current = null;
    const heading = headingRef.current;
    if (!asked || !heading || asked.id !== shownId || asked.workflow !== workflow) return;
    const owner = heading.ownerDocument;
    if (owner.defaultView?.frameElement && !owner.hasFocus()) return;
    if (isFocusLost(heading) || getComposedActiveElement(heading) === asked.origin) heading.focus();
  }, [shownId, workflow]);
  const readFocusOrigin = () => {
    const heading = headingRef.current;
    return heading ? getComposedActiveElement(heading) : null;
  };
  const requestFocus = (id: Key, origin: Element | null) => {
    request.current = id === shownId ? null : { id, origin, workflow };
  };
  return { rootRef, headingRef, readFocusOrigin, requestFocus };
}

/**
 * The navigation of a wizard: the shown step (controlled or not), the steps skipped on the way, the
 * pending check and its failure, and focus moving to the step's heading after each move. A Next or
 * Finish belongs to the step and workflow it started in, and finishes through the `onFinish` of that
 * render: once the wizard shows another step, its steps change or it unmounts, the attempt is
 * aborted and its outcome changes nothing.
 */
export function useWizardNavigation(options: NavigationOptions): WizardNavigation {
  const { steps } = options;
  const strings = useText(commonStrings);
  const [currentKey, setCurrentId] = useControllableState<Key | undefined>(
    options.currentKey,
    options.defaultCurrentKey ?? steps[0]?.id,
    (id) => (id === undefined ? undefined : options.onCurrentKeyChange?.(id)),
  );
  const isStep = (id: Key) => steps.some((step) => step.id === id);
  // With no current step among the steps, the step shown first stays shown while it is there.
  const shownId = useRetainedKey(currentKey, isStep, steps[0]?.id);
  const index = Math.max(
    0,
    steps.findIndex((step) => step.id === shownId),
  );
  const { isPending, setPending, runningRef, attemptRef, workflow } = useAttempts(
    steps[index]?.id,
    steps.map((step) => step.id),
  );
  const [skipped, setSkipped] = useStateFor(workflow, noSkippedSteps);
  const [failure, setFailure] = useStepFailure(steps[index]?.id, workflow);
  const [isFinished, markFinished] = useFinished(steps[index]?.id, workflow);
  const { rootRef, headingRef, readFocusOrigin, requestFocus } = useStepFocus(shownId, workflow);

  const goTo = (id: Key, origin = readFocusOrigin()) => {
    setFailure(null);
    requestFocus(id, origin);
    setCurrentId(id);
  };
  // The attempt keeps the step, steps and `onFinish` it started with, so a check's answer only ever
  // finishes the workflow it checked.
  const { onFinish } = options;
  const advance = async (step: WizardStep, signal: AbortSignal, origin: Element | null) => {
    const stay = toFailure(await step.validate?.(signal));
    if (signal.aborted) return;
    if (stay) return setFailure(stay);
    if (skipped.has(step.id)) setSkipped(withMark(skipped, step.id, false));
    const next = steps[index + 1];
    if (next) return goTo(next.id, origin);
    await onFinish?.();
    if (!signal.aborted) markFinished();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const step = steps[index];
    const attempt = new AbortController();
    const origin = readFocusOrigin();
    void runPendingAction({
      // A finished workflow takes no second Finish.
      blocked: runningRef.current || !step || isFinished,
      setPending: (pending) => {
        if (pending) attemptRef.current = attempt;
        else if (attemptRef.current === attempt) attemptRef.current = null;
        else return;
        runningRef.current = pending;
        setPending(pending);
        if (pending) setFailure(null);
      },
      action: step ? () => advance(step, attempt.signal, origin) : undefined,
      onError: (error) => {
        if (attempt.signal.aborted) return;
        setFailure({ message: toErrorMessage(error, strings.actionFailed) });
      },
    });
  };
  const skip = () => {
    const step = steps[index];
    const next = steps[index + 1];
    if (!step || !next) return;
    setSkipped(withMark(skipped, step.id, true));
    goTo(next.id);
  };
  const statuses = toStatuses(steps, { index, skipped, hasFailed: failure !== null, isFinished });
  const refs = { rootRef, headingRef };
  return { index, statuses, isPending, failure, isFinished, ...refs, submit, goTo, skip };
}
