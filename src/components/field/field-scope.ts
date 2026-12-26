'use client';

// What an enclosing form or fieldset gives the fields inside it.

import { createContext, useContext, useMemo } from 'react';
import { useFormBoundary } from '../../utils/form-boundary.js';
import { useLatest } from '../../utils/use-latest.js';
import type { FieldIssue, FieldValidation } from './field-validation.js';

/**
 * When a field shows its validation: from the start (`immediate`), once its value changes
 * (`change`), once focus leaves it (`blur`) or once its form is submitted (`submit`). Once shown,
 * the validation follows the value.
 */
export type FieldValidationMode = 'immediate' | 'change' | 'blur' | 'submit';

/**
 * `aria` reports validation through ARIA only. `native` also gives the control the field's error as
 * its custom validity, so the browser's constraint validation blocks a native submit.
 */
export type FieldValidationBehavior = 'aria' | 'native';

/** Errors from outside the field (a server's answer), by field name. */
export type FieldValidationErrors = Readonly<Record<string, string | readonly string[]>>;

/** A mounted field, as an enclosing form sees it. */
export interface FieldRegistration {
  /** The field's root element, which orders the fields as the document does. */
  getElement(): HTMLElement | null;
  /** The value has an error or is still being checked, so the form must not submit. */
  isBlocking(): boolean;
  /** Shows the field's validation, whatever its mode. */
  revealValidation(): void;
  /** Moves focus to the field's control. */
  focus(): void;
  /** The field's label, which names its problems in a problem list. */
  getLabel(): string;
  /** The issues the field shows, errors first. */
  getIssues(): readonly FieldIssue[];
  /** The validation of the value and draft the field shows, whether it shows it or not. */
  getRealtimeValidation(): FieldValidation;
}

export interface FieldScope {
  /** The validation mode of the fields that set none. */
  validationMode?: FieldValidationMode | undefined;
  /** The validation behavior of the fields that set none. */
  validationBehavior?: FieldValidationBehavior | undefined;
  /** External errors by field name; a field shows its own until its value changes. */
  validationErrors?: FieldValidationErrors | undefined;
  /** Disables every field inside. */
  isDisabled?: boolean | undefined;
  /** Makes every field inside read-only. */
  isReadOnly?: boolean | undefined;
  /**
   * Makes every field inside read-only for a moment, as while a wizard step is being checked. A
   * control whose read-only form is laid out differently keeps its layout meanwhile
   * (`useScopedPause`).
   */
  isPaused?: boolean | undefined;
  /** Registers a field for submit validation and returns the function that removes it. */
  register?: ((field: FieldRegistration) => () => void) | undefined;
  /** Called after the issues a registered field shows, or its label, change. */
  onIssuesChange?: (() => void) | undefined;
  /** Called after a registered field's realtime validation, or whether it is disabled, changes. */
  onValidityChange?: (() => void) | undefined;
  /**
   * Shows a field inside that an enclosing container hides, before it takes focus: opens the
   * collapsed sections and cards around it and lifts a filter that hides it.
   */
  reveal?: (() => void) | undefined;
  /** The form boundary (an overlay's body) the form that set `register` sits in. */
  boundary?: object | null | undefined;
}

/** The scope of the nearest form or fieldset; empty outside both. */
export const FieldScopeContext = createContext<FieldScope>({});

/** What a fieldset gives: the part of a scope that crosses a form boundary. */
function toFieldsetScope({ isDisabled, isReadOnly, isPaused }: FieldScope): FieldScope {
  return { isDisabled, isReadOnly, isPaused };
}

/**
 * The scope of the nearest form or fieldset. A form's part ends at the form boundaries inside it
 * (overlay bodies): a field there belongs to a form inside the boundary or to none.
 */
export function useFieldScope(): FieldScope {
  const scope = useContext(FieldScopeContext);
  const boundary = useFormBoundary();
  const isAcross = scope.register !== undefined && scope.boundary !== boundary;
  return useMemo(() => (isAcross ? toFieldsetScope(scope) : scope), [isAcross, scope]);
}

/**
 * Whether a control is disabled: by its own `isDisabled`, or by the disabled fieldset or form
 * around it, as the field base resolves it.
 */
export function useScopedDisabled(isDisabled: boolean | undefined): boolean {
  const scope = useFieldScope();
  return Boolean(isDisabled || scope.isDisabled);
}

/** Whether the scope makes its fields read-only, for good or for a moment. */
export function isReadOnlyScope({ isReadOnly, isPaused }: FieldScope): boolean {
  return Boolean(isReadOnly || isPaused);
}

/**
 * Whether a control is read-only: as its own `isReadOnly` says, or else as the read-only
 * property panel or paused step around it. An explicit `false` keeps a control that only changes what is shown
 * (a search of a list, a switch of views) usable in a locked container.
 */
export function useScopedReadOnly(isReadOnly: boolean | undefined): boolean {
  const scope = useFieldScope();
  return isReadOnly ?? isReadOnlyScope(scope);
}

/**
 * Whether a control is read-only only because its container is paused, and not by its own
 * `isReadOnly` or a read-only container: it then stays as it is drawn, with its buttons disabled.
 */
export function useScopedPause(isReadOnly: boolean | undefined): boolean {
  const scope = useFieldScope();
  return isReadOnly === undefined && Boolean(scope.isPaused && !scope.isReadOnly);
}

interface ScopedLock {
  isDisabled: boolean;
  isReadOnly: boolean;
  /** Either of them: the control takes no edit. */
  isLocked: boolean;
  /** What the control's root publishes of them (`data-disabled`, `data-readonly`). */
  data: { disabled: boolean; readonly: boolean };
}

/**
 * Both locks of a control, as `useScopedDisabled` and `useScopedReadOnly` resolve them. Every
 * control without a field base, composites included, takes the lock of its container here.
 */
export function useScopedLock(own: Pick<FieldScope, 'isDisabled' | 'isReadOnly'>): ScopedLock {
  const isDisabled = useScopedDisabled(own.isDisabled);
  const isReadOnly = useScopedReadOnly(own.isReadOnly);
  const data = { disabled: isDisabled, readonly: isReadOnly };
  return { isDisabled, isReadOnly, isLocked: isDisabled || isReadOnly, data };
}

/**
 * The scope a composite gives the fields inside it, so its own `isReadOnly`, an explicit `false`
 * included, reaches them in place of the container's; without one they follow the container.
 */
export function useReadOnlyScope(isReadOnly: boolean | undefined): FieldScope {
  const parent = useFieldScope();
  return useMemo(
    () => (isReadOnly === undefined ? parent : { ...parent, isReadOnly, isPaused: false }),
    [parent, isReadOnly],
  );
}

/** The scope of content that is paused while `isPaused`: its fields are read-only until then. */
export function usePausedScope(isPaused: boolean): FieldScope {
  const parent = useFieldScope();
  return useMemo(() => (isPaused ? { ...parent, isPaused } : parent), [parent, isPaused]);
}

/**
 * The scope a container that can hide its content gives the fields inside: the enclosing scope,
 * whose `reveal` also runs `reveal` here, after the containers around this one.
 */
export function useRevealScope(reveal: () => void): FieldScope {
  const parent = useFieldScope();
  const latest = useLatest(reveal);
  return useMemo(
    () => ({
      ...parent,
      reveal: () => {
        parent.reveal?.();
        latest.current();
      },
    }),
    [parent, latest],
  );
}
