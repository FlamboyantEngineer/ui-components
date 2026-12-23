'use client';

// How a field takes part in its form: submit validation, the browser's constraint validation and
// a native reset.

import { type Ref, useEffect, useImperativeHandle, useState } from 'react';
import { flushSync } from 'react-dom';
import { hasNativeFormOwner } from '../../utils/form-owner.js';
import type { SlotRegistry } from '../../utils/slot-registry.js';
import { useLatest } from '../../utils/use-latest.js';
import { listenForNativeReset } from '../../utils/use-native-reset.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { fieldReset, type FieldResetContract } from './field-commit.js';
import { findFormById } from './field-form-owner.js';
import { isOwnFieldTarget } from './field-root.js';
import { useFieldScope } from './field-scope.js';
import type { FieldState } from './field-state.js';
import { isFieldValueEqual } from './field-value.js';

type FieldSlots = SlotRegistry<'root' | 'control'>;

/** What an owner such as an external form controller can do with a field's control. */
export interface FieldControlHandle {
  /** Opens what hides the field (a collapsed disclosure) and moves focus into its control. */
  focus(): void;
}

/** An element that takes part in the browser's constraint validation. */
type ValidatableElement = HTMLElement & Pick<HTMLInputElement, 'setCustomValidity'>;

/**
 * Whether the value has an error or is still being checked. A disabled or read-only field never
 * blocks: the reader cannot correct it (UIC-FORM-1.2), as the browser bars such controls from
 * constraint validation.
 */
function isFieldBlocking(state: FieldState<unknown>): boolean {
  const { status } = state.realtimeValidation;
  return !state.isDisabled && !state.isReadOnly && (status === 'invalid' || status === 'pending');
}

const focusableSelector = [
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  'button:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Where focus enters a group: the chosen option of a group of choices, or a grid's roving cell (a
 * calendar's focused day) rather than the navigation buttons before it.
 */
const chosenSelector = [
  'input[type="radio"]:checked:not([disabled])',
  '[role="radio"][aria-checked="true"]:not([disabled])',
  '[role="grid"] [tabindex="0"]',
].join(',');

/**
 * Focuses the control, or when it is a group the element focus enters it by: its chosen option,
 * such as a segment or radio, or a grid's focused cell, else its first focusable element, such as
 * the first date segment.
 */
export function focusControl(control: HTMLElement | null, options?: FocusOptions) {
  if (!control) return;
  const target = control.matches(focusableSelector)
    ? control
    : (control.querySelector<HTMLElement>(chosenSelector) ??
      control.querySelector<HTMLElement>(focusableSelector) ??
      control);
  target.focus(options);
}

/** Opens what hides the field first, so the control can take focus, then focuses it. */
function revealAndFocus(reveal: (() => void) | undefined, slots: FieldSlots) {
  if (reveal) flushSync(reveal);
  focusControl(slots.read('control'));
}

/** Gives the owner's `controlRef` the field's control handle. */
export function useFieldControlHandle(
  controlRef: Ref<FieldControlHandle> | undefined,
  slots: FieldSlots,
): void {
  const { reveal } = useFieldScope();
  const latest = useLatest(reveal);
  useImperativeHandle(controlRef, () => ({ focus: () => revealAndFocus(latest.current, slots) }), [
    latest,
    slots,
  ]);
}

function isValidatable(element: HTMLElement | null): element is ValidatableElement {
  return element !== null && 'setCustomValidity' in element;
}

/**
 * The form the control belongs to: the form the field's `form` names (none when it names no form),
 * else a native control's own `form` owner, null included, else the form around the field.
 */
function findForm(slots: FieldSlots, form: string | undefined): HTMLFormElement | null {
  const root = slots.read('root');
  if (form !== undefined) return root ? findFormById(root, form) : null;
  const control = slots.read('control');
  if (control && hasNativeFormOwner(control)) return control.form;
  return root?.closest('form') ?? null;
}

/** The change hold and value equality the field state keeps for a native reset, when it has them. */
function readResetContract(state: FieldState<unknown>): FieldResetContract<unknown> | undefined {
  return (state as FieldState<unknown> & { [fieldReset]?: FieldResetContract<unknown> })[
    fieldReset
  ];
}

/**
 * A native form reset puts back the value the field had when it mounted, as the browser does for its
 * own controls, so every field control resets alike whatever element it renders. The field holds
 * its changes from the moment the reset starts (the capture phase of its tree's root) until every listener
 * has seen it, so a building block that resets itself waits too; then a reset a listener cancelled
 * (`preventDefault`) changes nothing, and any other resets the field: the initial value, as its
 * committed value too, with no error revealed, whether the field is locked or not.
 */
function useFormReset(state: FieldState<unknown>, slots: FieldSlots, form: string | undefined) {
  const latest = useLatest({ state, form });
  const [initial] = useState(() => state.value);
  useEffect(() => {
    const node = slots.read('root') ?? slots.read('control');
    if (!node) return undefined;
    const hold = readResetContract(latest.current.state)?.hold;
    return listenForNativeReset(node, () => findForm(slots, latest.current.form), {
      setHeld: (held) => {
        if (hold) hold.isHeld = held;
      },
      onReset: () => {
        const current = latest.current.state;
        const contract = readResetContract(current);
        if (contract) {
          contract.reset(initial);
          return;
        }
        // A state built by hand has no reset of its own: put the value back as an edit.
        if (!isFieldValueEqual(current.value, initial)) current.setValue(initial);
      },
    });
  }, [slots, initial, latest]);
}

/**
 * Registers the field with an enclosing form, and in the `native` behavior gives its control the
 * field's error as its custom validity. An `invalid` event (a native submit the browser blocked)
 * shows the field's validation; inside a form, the field's own message replaces the browser's. A
 * native reset puts the initial value back.
 */
export function useFieldFormBinding(
  state: FieldState<unknown>,
  slots: FieldSlots,
  { label, form }: { label: string; form: string | undefined },
): void {
  const { register, onIssuesChange, onValidityChange, reveal } = useFieldScope();
  const latest = useLatest({ state, label, reveal });
  const issues = useStableArray(
    state.issues.map(({ severity, message }) => ({ severity, message })),
  );
  const isBlocking = isFieldBlocking(state);
  const { status, message } = state.realtimeValidation;
  const isInForm = Boolean(register);
  const validity =
    state.validationBehavior === 'native' && isFieldBlocking(state)
      ? (state.realtimeValidation.message ?? '')
      : '';
  const isNative = state.validationBehavior === 'native';
  useFormReset(state, slots, form);

  useEffect(() => {
    if (!register) return undefined;
    return register({
      getElement: () => slots.read('root'),
      isBlocking: () => isFieldBlocking(latest.current.state),
      revealValidation: () => latest.current.state.revealValidation(),
      focus: () => revealAndFocus(latest.current.reveal, slots),
      getLabel: () => latest.current.label,
      getIssues: () => latest.current.state.issues,
      getRealtimeValidation: () => latest.current.state.realtimeValidation,
    });
  }, [register, slots, latest]);

  useEffect(() => {
    onIssuesChange?.();
  }, [label, issues, onIssuesChange]);

  useEffect(() => {
    onValidityChange?.();
  }, [label, isBlocking, status, message, onValidityChange]);

  // Runs after every commit: the control element can change while the message stays the same.
  // oxlint-disable-next-line @nkzw/require-use-effect-arguments -- the control element can change while the message stays the same, so every commit sets the validity.
  useEffect(() => {
    const control = slots.read('control');
    if (!isNative || !isValidatable(control)) return undefined;
    control.setCustomValidity(validity);
    return () => control.setCustomValidity('');
  });

  useEffect(() => {
    const root = slots.read('root');
    if (!root) return undefined;
    const onInvalid = (event: Event) => {
      // A field nested inside this one, such as in its description, reports its own control.
      if (!isOwnFieldTarget(root, event.target)) return;
      const current = latest.current.state;
      current.revealValidation();
      if (isInForm && event.target === slots.read('control') && isFieldBlocking(current)) {
        event.preventDefault();
      }
    };
    root.addEventListener('invalid', onInvalid, true);
    return () => root.removeEventListener('invalid', onInvalid, true);
  }, [slots, isInForm, latest]);
}
