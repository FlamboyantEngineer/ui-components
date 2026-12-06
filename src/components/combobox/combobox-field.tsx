'use client';

import { createHooks } from '../../core/hooks.js';
import type { ControlSize, ValueSelectionModeProps } from '../../core/props.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  Field,
  type FieldControlProps,
  type FieldInputProps,
  type FieldState,
  toAriaControlProps,
  useFieldControl,
} from '../field/field.js';
import {
  type ComboboxCallerPaging,
  ComboboxControl,
  type ComboboxControlProps,
  type ComboboxManagedPaging,
  type ComboboxOptions,
  type ComboboxSelectionMode,
  type ComboboxValue,
} from './combobox-control.js';

/** The props the field base owns: the value, naming, states, form and layout. */
type FieldOwnedKey =
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'isDisabled'
  | 'isReadOnly'
  | 'isInvalid'
  | 'isRequired'
  | 'isPending'
  | 'validationBehavior'
  | 'name'
  | 'form'
  | 'autoFocus'
  | 'size'
  | 'className'
  | 'id'
  | 'ref'
  | 'aria-label'
  | 'aria-labelledby'
  | 'aria-describedby'
  | 'aria-details';

/** The combobox's own options a field passes on: its suggestions, input text, list and open state. */
type ComboboxFieldControlOptions<M extends ComboboxSelectionMode> = Omit<
  ComboboxOptions<M>,
  FieldOwnedKey
>;

/**
 * One choice by default, or multiple chips with `selectionMode="multiple"`. The value is the picked
 * option ids, as `Combobox`'s; each pick commits at once. `isPending` both makes the field pending
 * and draws the combobox's busy indicator.
 */
export type ComboboxFieldProps<M extends ComboboxSelectionMode = 'single'> = {
  selectionMode?: M | undefined;
} & {
  [Mode in M]: FieldInputProps<ComboboxValue<Mode>> &
    ComboboxFieldControlOptions<Mode> &
    ValueSelectionModeProps<Mode>;
}[M] &
  (ComboboxCallerPaging | ComboboxManagedPaging);

const hooks = createHooks('combobox-field', []);

/** What the field hands the combobox besides its own options. */
interface ComboboxFieldOwner {
  name?: string | undefined;
  form?: string | undefined;
  size?: ControlSize | undefined;
  isPending?: boolean | undefined;
}

/** A combobox field of either selection mode, as one type; `ComboboxField` is its mode-checked face. */
export type ComboboxFieldOfEitherModeProps = FieldInputProps<ComboboxValue<ComboboxSelectionMode>> &
  Omit<ComboboxControlProps, FieldOwnedKey>;

/** What the field hands the combobox besides its own options. */
interface ComboboxFieldOwner {
  name?: string | undefined;
  form?: string | undefined;
  size?: ControlSize | undefined;
  isPending?: boolean | undefined;
}

type ComboboxValueOfAnyMode = ComboboxValue<ComboboxSelectionMode>;

interface ComboboxFieldControlProps {
  control: FieldControlProps;
  state: FieldState<ComboboxValueOfAnyMode>;
  /** The combobox's own options: suggestions, input text, list, open state, input ref. */
  options: Omit<ComboboxControlProps, FieldOwnedKey>;
  owner: ComboboxFieldOwner;
}

/** The bare combobox inside the field: named and described by it, every pick committed at once. */
function ComboboxFieldControl({ control, state, options, owner }: ComboboxFieldControlProps) {
  const inputRef = useMergedRefs(control.ref, options.inputRef);
  const { 'aria-errormessage': _message, ...aria } = toAriaControlProps(control);
  return (
    <ComboboxControl
      {...options}
      {...aria}
      {...owner}
      inputRef={inputRef}
      value={state.value}
      onChange={(value) => {
        state.setValue(value);
        state.commit();
      }}
    />
  );
}

/** Whether a value of either mode holds nothing. */
function isNoValue(value: ComboboxValueOfAnyMode): boolean {
  return Array.isArray(value) ? value.length === 0 : value === null;
}

/** A combobox field of either selection mode; pickers built on the field render it. */
export function ComboboxFieldOfEitherMode(props: ComboboxFieldOfEitherModeProps) {
  const empty = props.selectionMode === 'multiple' ? [] : null;
  const { state, field, rest } = useFieldControl<
    ComboboxValueOfAnyMode,
    ComboboxFieldOfEitherModeProps
  >(props, { initialValue: empty, emptyValue: empty, isEmpty: isNoValue });
  const { name, ...options } = rest;
  return (
    <Field
      {...field}
      {...hooks.root({
        className: field.className,
        data: { selectionMode: props.selectionMode ?? 'single' },
      })}
      state={state}
    >
      {(control) => (
        <ComboboxFieldControl
          control={control}
          state={state}
          options={options}
          owner={{ name, form: props.form, size: props.size, isPending: props.isPending }}
        />
      )}
    </Field>
  );
}

/**
 * A field that picks one option or several from typed suggestions: the bare `Combobox` with the
 * field base's label, description, validation, dirty state, restore, undo and menu, and the form
 * binding every field has.
 */
export function ComboboxField<M extends ComboboxSelectionMode = 'single'>(
  props: ComboboxFieldProps<M>,
) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the combobox runs in mode M, as `selectionMode` says, so every value the field reports has M's shape
  const anyMode = props as ComboboxFieldOfEitherModeProps;
  return <ComboboxFieldOfEitherMode {...anyMode} />;
}
