import type { ReactNode, Ref } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, ControlSize, RefProps } from '../../core/props.js';
import type { FieldValidationBehavior } from '../field/field.js';

/** The props of a control on a native checkbox input: `Checkbox` and `Switch`. */
export interface ToggleInputProps
  extends BaseProps, RefProps<HTMLLabelElement>, AriaLabellingProps {
  /** Whether the control is on (a box ticked), controlled. */
  isSelected?: boolean | undefined;
  /** Whether the control starts on, uncontrolled. */
  defaultSelected?: boolean | undefined;
  /** Called with the new state when the control is toggled. */
  onChange?: ((isSelected: boolean) => void) | undefined;
  /** The form name the control submits `value` under while on. */
  name?: string | undefined;
  /** The id of the native form the control belongs to, wherever it sits. */
  form?: string | undefined;
  /** The value submitted while on. Defaults to `on`. */
  value?: string | undefined;
  isRequired?: boolean | undefined;
  isInvalid?: boolean | undefined;
  /** Keeps the state and reports no change. Defaults to the read-only container around it. */
  isReadOnly?: boolean | undefined;
  isDisabled?: boolean | undefined;
  /** `native` (the default) makes a required control a native constraint; `aria` reports through ARIA only. */
  validationBehavior?: FieldValidationBehavior | undefined;
  /** Focuses the control when it mounts. */
  autoFocus?: boolean | undefined;
  /** Receives the native input. */
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** The row's height on the shared control scale, which sizes the control and label. Defaults to `md`. */
  size?: ControlSize | undefined;
  /** The visible label. It names the control, and pressing it toggles the control. */
  children?: ReactNode;
}
