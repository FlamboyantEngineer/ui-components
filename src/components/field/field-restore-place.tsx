'use client';

import { createContext, type ReactNode, use, useCallback, useLayoutEffect, useState } from 'react';
import type { ControlSize } from '../../core/props.js';
import { ButtonContext } from '../../primitives/index.js';
import type { FieldSlots } from './field-behaviour.js';
import { focusControl } from './field-form.js';
import { toInnerControlSize } from './field-parts.js';
import { FieldRestoreButton } from './field-restore-button.js';
import { useFieldRestoreEntries } from './field-restore-entries.js';
import type { FieldState } from './field-state.js';

/** The field's restore button and the way a control takes it into its own frame. */
export interface FieldRestorePlaceState {
  /** The restore button while the field is dirty and draws one, else nothing. */
  button: ReactNode;
  /** Tells the field a control draws the button itself; returns the release. */
  claim: () => () => void;
}

export const FieldRestorePlaceContext = createContext<FieldRestorePlaceState | null>(null);

/**
 * Draws the field's restore button inside a control's frame, where the control keeps its place
 * (UIC-FIELD-4.1). A control whose frame is not its whole control slot, such as a select whose
 * previous values and chips sit beside its trigger, renders it there; the field then draws none of
 * its own after the control. The button never takes the props a control gives its own buttons.
 */
export function FieldRestorePlace() {
  const place = use(FieldRestorePlaceContext);
  const claim = place?.claim;
  useLayoutEffect(() => claim?.(), [claim]);
  return place?.button ? <ButtonContext value={null}>{place.button}</ButtonContext> : null;
}

/**
 * The field's restore button, one size below the field, drawn while the field is dirty if asked
 * (UIC-FIELD-4.1), and where it goes: inside the frame of a control that claims it, else after the
 * control in its slot, where the stylesheet draws it over the end of the control's frame. Also the
 * values the field's markers offer its menu (UIC-FIELD-6.7).
 */
export function useFieldRestore({
  label,
  size = 'md',
  showRestoreButton = false,
  state,
  slots,
}: {
  label: string;
  size: ControlSize | undefined;
  showRestoreButton: boolean | undefined;
  state: FieldState<unknown>;
  slots: FieldSlots;
}) {
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => {
    setClaims((count) => count + 1);
    return () => setClaims((count) => count - 1);
  }, []);
  const button =
    showRestoreButton && state.isDirty ? (
      <FieldRestoreButton
        label={label}
        size={toInnerControlSize(size)}
        onPress={() => {
          // The button leaves with the change, so keyboard focus moves to the control first.
          focusControl(slots.read('control'));
          state.restore();
        }}
      />
    ) : null;
  const place: FieldRestorePlaceState = { button, claim };
  return { place, isClaimed: claims > 0, ...useFieldRestoreEntries() };
}
