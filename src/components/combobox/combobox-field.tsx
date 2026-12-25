'use client';

import { memo, type KeyboardEvent } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { ControlSize, Key, ValueSelectionModeProps } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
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
 * A custom-value field's value: the picked option's id, the text the reader typed (which names no
 * option), or nothing.
 */
export type ComboboxEntry = { id: Key } | { text: string } | null;

/** The props of one selection mode's field that picks only listed options. */
type ComboboxPickFieldProps<Mode extends ComboboxSelectionMode> = FieldInputProps<
  ComboboxValue<Mode>
> &
  ComboboxFieldControlOptions<Mode> &
  ValueSelectionModeProps<Mode> &
  (Mode extends 'single' ? { allowsCustomValue?: false | undefined } : unknown);

/**
 * A single field that also takes typed text: its value is a `ComboboxEntry`, and the input's text
 * is the field's, so the field owns `inputValue`.
 */
export type ComboboxCustomFieldProps = FieldInputProps<ComboboxEntry> &
  Omit<
    ComboboxFieldControlOptions<'single'>,
    'allowsCustomValue' | 'inputValue' | 'defaultInputValue'
  > & {
    selectionMode?: 'single' | undefined;
    /** Typed text that names no option is the field's value, as `{ text }`. */
    allowsCustomValue: true;
  };

/**
 * One choice by default, or multiple chips with `selectionMode="multiple"`. The value is the picked
 * option ids, as `Combobox`'s; each pick commits at once. A single field with `allowsCustomValue`
 * also takes typed text as its value (`ComboboxEntry`), committed on Enter or on leaving the field.
 * `isPending` makes the field pending (its check runs); `isLoading` draws the list's busy indicator.
 */
export type ComboboxFieldProps<M extends ComboboxSelectionMode = 'single'> = (
  | ({ selectionMode?: M | undefined } & { [Mode in M]: ComboboxPickFieldProps<Mode> }[M])
  | ComboboxCustomFieldProps
) &
  (ComboboxCallerPaging | ComboboxManagedPaging);

const hooks = createHooks('combobox-field', []);

/** What the field hands the combobox besides its own options. */
interface ComboboxFieldOwner {
  name?: string | undefined;
  form?: string | undefined;
  size?: ControlSize | undefined;
}

/** A combobox field of either selection mode, as one type; `ComboboxField` is its mode-checked face. */
export type ComboboxFieldOfEitherModeProps = FieldInputProps<ComboboxValue<ComboboxSelectionMode>> &
  Omit<ComboboxControlProps, FieldOwnedKey>;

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
          owner={{ name, form: props.form, size: props.size }}
        />
      )}
    </Field>
  );
}

/** Whether an entry holds nothing: no option picked and no text but blanks. */
function isNoEntry(entry: ComboboxEntry): boolean {
  return entry === null || ('text' in entry && entry.text.trim() === '');
}

/** The text a custom-value field's input shows for an entry; `undefined` while an option is picked. */
function toEntryText(entry: ComboboxEntry): string | undefined {
  if (entry === null) return '';
  return 'text' in entry ? entry.text : undefined;
}

/** The combobox's own options a custom-value field passes on: all but what the field owns. */
type ComboboxCustomFieldOptions = Omit<
  ComboboxControlProps,
  FieldOwnedKey | 'selectionMode' | 'inputValue' | 'defaultInputValue'
>;

type ComboboxCustomFieldOfAnyPagingProps = FieldInputProps<ComboboxEntry> &
  ComboboxCustomFieldOptions;

interface ComboboxCustomFieldControlProps {
  control: FieldControlProps;
  state: FieldState<ComboboxEntry>;
  options: ComboboxCustomFieldOptions;
  owner: ComboboxFieldOwner;
}

/**
 * The combobox inside a custom-value field: typing makes the text the field's value, a pick or a
 * clear commits at once, and Enter commits typed text (leaving the field commits it too).
 */
function ComboboxCustomFieldControl({
  control,
  state,
  options,
  owner,
}: ComboboxCustomFieldControlProps) {
  const inputRef = useMergedRefs(control.ref, options.inputRef);
  const { 'aria-errormessage': _message, ...aria } = toAriaControlProps(control);
  const entry = state.value;
  const text = toEntryText(entry);
  return (
    <ComboboxControl
      {...options}
      {...aria}
      {...owner}
      allowsCustomValue
      inputRef={inputRef}
      value={entry !== null && 'id' in entry ? entry.id : null}
      defaultInputValue={text}
      entryText={text}
      onInputChange={(next, details) => {
        // Text the combobox wrote (a picked option's label) is not the reader's entry.
        if (details.reason === 'input') state.setValue(next === '' ? null : { text: next });
        // The clear button empties typed text too, where no chosen key changes to say so.
        if (details.reason === 'clear' && entry !== null && 'text' in entry) {
          state.setValue(null);
          state.commit();
        }
        options.onInputChange?.(next, details);
      }}
      onChange={(value) => {
        if (value !== null && !Array.isArray(value)) state.setValue({ id: value });
        // Emptying the text or pressing clear empties the field; a typed entry stays.
        else if (entry !== null && 'id' in entry) state.setValue(null);
        else if (text === '') state.setValue(null);
        state.commit();
      }}
      onInputKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter' && !isComposingKey(event.nativeEvent)) state.commit();
      }}
    />
  );
}

/** A single field whose value is a picked option or the typed text (`allowsCustomValue`). */
function ComboboxCustomField(props: ComboboxCustomFieldOfAnyPagingProps) {
  const { state, field, rest } = useFieldControl<
    ComboboxEntry,
    ComboboxCustomFieldOfAnyPagingProps
  >(props, { initialValue: null, emptyValue: null, isEmpty: isNoEntry });
  const { name, ...options } = rest;
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data: { selectionMode: 'single' } })}
      state={state}
      commitOnBlur
    >
      {(control) => (
        <ComboboxCustomFieldControl
          control={control}
          state={state}
          options={options}
          owner={{ name, form: props.form, size: props.size }}
        />
      )}
    </Field>
  );
}

function ComboboxFieldContent<M extends ComboboxSelectionMode = 'single'>(
  props: ComboboxFieldProps<M>,
) {
  if (props.allowsCustomValue === true && props.selectionMode !== 'multiple') {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the custom-value props allow custom text in a single field, so these are they
    const custom = props as ComboboxCustomFieldOfAnyPagingProps;
    return <ComboboxCustomField {...custom} />;
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the combobox runs in mode M, as `selectionMode` says, so every value the field reports has M's shape
  const anyMode = props as ComboboxFieldOfEitherModeProps;
  return <ComboboxFieldOfEitherMode {...anyMode} />;
}

/**
 * A field that picks one option or several from typed suggestions: the bare `Combobox` with the
 * field base's label, description, validation, dirty state, restore, undo and menu, and the form
 * binding every field has. With `allowsCustomValue` a single field also takes typed text.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const ComboboxField = /* @__PURE__ */ memo(
  ComboboxFieldContent,
) as typeof ComboboxFieldContent;
