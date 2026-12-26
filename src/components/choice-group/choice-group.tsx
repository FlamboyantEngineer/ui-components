'use client';

import { createContext, memo, type ReactNode, useState } from 'react';
import type {
  ControlSize,
  Key,
  Orientation,
  SelectionValue,
  ValueSelectionMode,
  ValueSelectionModeProps,
} from '../../core/props.js';
import { Field, type FieldInputProps, useFieldControl } from '../field/field.js';
import { ChoiceBox } from './choice-box.js';
import { choiceGroupHooks as hooks } from './choice-group-hooks.js';

export type ChoiceGroupSelectionMode = ValueSelectionMode;
export type ChoiceGroupValue<M extends ChoiceGroupSelectionMode = 'single'> = SelectionValue<
  Key,
  M
>;

interface ChoiceGroupOptions<M extends ChoiceGroupSelectionMode> extends FieldInputProps<
  ChoiceGroupValue<M>
> {
  /** Choices with plain or rich labels, in display order. */
  children: ReactNode;
  /** Layout of the choices. Defaults to `vertical`. */
  orientation?: Orientation | undefined;
  /** Parent checkbox that selects or clears enabled choices in multiple mode. */
  selectAllLabel?: string | undefined;
}

/** One radio selection by default, or independent checkboxes with `selectionMode="multiple"`. */
export type ChoiceGroupProps<M extends ChoiceGroupSelectionMode = 'single'> = {
  selectionMode?: M | undefined;
} & {
  [Mode in M]: ChoiceGroupOptions<Mode> & ValueSelectionModeProps<Mode>;
}[M];

interface ChoiceSettings {
  selectionMode: ChoiceGroupSelectionMode;
  size: ControlSize;
  isReadOnly: boolean;
  isDisabled: boolean;
  isInvalid: boolean;
  isRequired: boolean;
  /** Each choice's value by its text, which the inputs carry, so a pick reports the value itself. */
  values: Map<string, Key> | null;
}

export const ChoiceContext = createContext<ChoiceSettings>({
  selectionMode: 'single',
  size: 'md',
  isReadOnly: false,
  isDisabled: false,
  isInvalid: false,
  isRequired: false,
  values: null,
});

/**
 * Whether a value picks no choice on screen. A stored key whose choice is gone counts as nothing, as
 * it is neither shown nor submitted; `""` is a real choice. Before the choices are read (on the
 * server), every stored key counts.
 */
function createChoiceEmptiness(listed: readonly string[] | null) {
  return (value: Key | null | Key[]) => {
    const keys = value === null ? [] : Array.isArray(value) ? value : [value];
    return listed ? !keys.some((key) => listed.includes(String(key))) : keys.length === 0;
  };
}

function ChoiceGroupContent<M extends ChoiceGroupSelectionMode = 'single'>(
  choice: ChoiceGroupProps<M>,
) {
  const {
    children,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the default applies only when the caller passes no mode, and M then defaults to 'single'
    selectionMode = 'single' as M,
    size = 'md',
    ...props
  }: ChoiceGroupOptions<M> & { selectionMode?: M | undefined } = choice;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ChoiceGroupValue<M> is an array when M is 'multiple' and a value or null otherwise.
  const empty = (selectionMode === 'multiple' ? [] : null) as ChoiceGroupValue<M>;
  const [listed, setListed] = useState<readonly string[] | null>(null);
  const [values] = useState(() => new Map<string, Key>());
  const { state, field, rest } = useFieldControl(props, {
    initialValue: empty,
    emptyValue: empty,
    isEmpty: createChoiceEmptiness(listed),
  });
  const settings: ChoiceSettings = {
    selectionMode,
    size,
    isReadOnly: state.isReadOnly,
    isDisabled: state.isDisabled,
    isInvalid: state.validation.status === 'invalid',
    isRequired: state.isRequired,
    values,
  };
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data: { selectionMode } })}
      size={size}
      state={state}
    >
      {(control) => (
        <ChoiceContext value={settings}>
          <ChoiceBox
            control={control}
            state={state}
            config={rest}
            listed={listed}
            onListedChange={setListed}
          >
            {children}
          </ChoiceBox>
        </ChoiceContext>
      )}
    </Field>
  );
}

/**
 * A field that chooses one value with radios or several with checkboxes. Each pick commits. Only
 * the choices on screen count: a selected key whose choice is removed stays in the value, so it
 * returns with its choice, but it is not submitted and does not fill a required group.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const ChoiceGroup = /* @__PURE__ */ memo(ChoiceGroupContent) as typeof ChoiceGroupContent;

export type { ChoiceProps, ChoiceRenderState } from './choice.js';
export { Choice } from './choice.js';
