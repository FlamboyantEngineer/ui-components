'use client';

import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Key } from '../../core/props.js';
import {
  CheckboxGroup as AriaCheckboxGroup,
  CheckboxGroupStateContext,
  RadioGroup as AriaRadioGroup,
} from '../../primitives/index.js';
import { containsFocus, isFocused } from '../../utils/focus-target.js';
import type { SlotRef } from '../../utils/slot-registry.js';
import { Checkbox } from '../checkbox/checkbox.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldState,
  toAriaControlProps,
  useFieldFormOwner,
} from '../field/field.js';
import { ChoiceContext, type ChoiceGroupProps } from './choice-group.js';
import { choiceGroupHooks as hooks } from './choice-group-hooks.js';

type ChoiceState = FieldState<Key | null | Key[]>;

interface ChoiceBoxProps {
  control: FieldControlProps;
  state: ChoiceState;
  config: Pick<ChoiceGroupProps, 'name' | 'orientation' | 'selectAllLabel'>;
  /** The values of the choices on screen, enabled or not; `null` until they are read. */
  listed: readonly string[] | null;
  onListedChange: Dispatch<SetStateAction<readonly string[] | null>>;
  children: ReactNode;
}

/** The texts the inputs carry for a value: none, one, or one per key. */
function toTexts(value: Key | null | Key[]): string[] {
  if (value === null) return [];
  return Array.isArray(value) ? value.map(String) : [String(value)];
}

/** A choice's value from the text its input carries, as the choice registered it. */
function readKey(values: Map<string, Key> | null, text: string): Key {
  return values?.get(text) ?? text;
}

function keepEqualList(next: string[]) {
  return <L extends readonly string[] | null>(previous: L): L | string[] =>
    previous?.length === next.length && previous.every((key, index) => key === next[index])
      ? previous
      : next;
}

function useChoiceControl(
  publish: SlotRef,
  value: Key | null | Key[],
  onListedChange: ChoiceBoxProps['onListedChange'],
) {
  const box = useRef<HTMLDivElement>(null);
  // The enabled choices' values, `null` until the committed DOM is read (never on the server).
  const [enabled, setEnabled] = useState<readonly string[] | null>(null);
  useLayoutEffect(() => {
    const update = () => {
      const listed = [
        ...(box.current?.querySelectorAll<HTMLInputElement>(
          'input[type=radio],input[type=checkbox]',
        ) ?? []),
      ].filter((input) => !input.closest(`.${hooks.slotClass('select-all')}`));
      const inputs = listed.filter((input) => !input.disabled);
      publish(
        (Array.isArray(value) ? inputs[0] : inputs.find((input) => input.checked)) ??
          inputs[0] ??
          null,
      );
      setEnabled(keepEqualList(inputs.map((input) => input.value)));
      onListedChange(keepEqualList(listed.map((input) => input.value)));
    };
    update();
    const observer = new MutationObserver(update);
    if (box.current)
      observer.observe(box.current, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'value'],
      });
    return () => observer.disconnect();
  }, [publish, value, onListedChange]);
  useLayoutEffect(() => {
    if (Array.isArray(value)) return;
    const element = box.current;
    const selected = element?.querySelector<HTMLInputElement>('input[type="radio"]:checked');
    if (selected && !isFocused(selected) && containsFocus(element)) selected.focus();
  }, [value]);
  return { box, enabled };
}

function SelectAll({
  label,
  enabled,
  state,
}: {
  label: string;
  enabled: readonly string[] | null;
  state: ChoiceState;
}) {
  const settings = useContext(ChoiceContext);
  const value = Array.isArray(state.value) ? state.value : [];
  const selected = new Set(value.map(String));
  // Before the choices are read (the server and the first render), the value alone says whether
  // some are picked; the box is enabled, as choices are there to pick.
  const count = enabled ? enabled.filter((key) => selected.has(key)).length : value.length;
  const all = enabled !== null && enabled.length > 0 && count === enabled.length;
  const pick = () => {
    if (!enabled) return;
    const next = all
      ? value.filter((key) => !enabled.includes(String(key)))
      : [
          ...value,
          ...enabled
            .filter((key) => !selected.has(key))
            .map((key) => readKey(settings.values, key)),
        ];
    state.setValue(next);
    state.commit();
  };
  return (
    <CheckboxGroupStateContext value={null}>
      <Checkbox
        {...hooks.slot('select-all')}
        size={settings.size}
        isSelected={all}
        isIndeterminate={count > 0 && !all}
        isDisabled={state.isDisabled || enabled?.length === 0}
        isReadOnly={state.isReadOnly}
        onChange={pick}
      >
        {label}
      </Checkbox>
    </CheckboxGroupStateContext>
  );
}

/**
 * A disabled choice's input is left out of its form, so a selected one is submitted through a hidden
 * input instead, as its selection still counts.
 */
function HeldChoices({
  name,
  enabled,
  listed,
  state,
}: {
  name: string | undefined;
  enabled: readonly string[] | null;
  listed: readonly string[] | null;
  state: ChoiceState;
}) {
  const held = toTexts(state.value).filter(
    (key) => listed?.includes(key) && !enabled?.includes(key),
  );
  return <FieldFormValue name={name} value={held} isDisabled={state.isDisabled} />;
}

export function ChoiceBox({
  control,
  state,
  config,
  listed,
  onListedChange,
  children,
}: ChoiceBoxProps) {
  const { box, enabled } = useChoiceControl(control.ref, state.value, onListedChange);
  const held = <HeldChoices name={config.name} enabled={enabled} listed={listed} state={state} />;
  const { selectionMode, values } = useContext(ChoiceContext);
  const { selectAllLabel, orientation = 'vertical', ...rest } = config;
  const aria = toAriaControlProps(control);
  const form = useFieldFormOwner();
  const pick = (value: string | string[]) => {
    state.setValue(
      Array.isArray(value) ? value.map((text) => readKey(values, text)) : readKey(values, value),
    );
    state.commit();
  };
  if (selectionMode === 'single')
    return (
      <AriaRadioGroup
        {...rest}
        {...aria}
        {...hooks.slot('box')}
        orientation={orientation}
        form={form}
        ref={box}
        value={state.value === null || Array.isArray(state.value) ? null : String(state.value)}
        onChange={pick}
      >
        {children}
        {held}
      </AriaRadioGroup>
    );
  const { 'aria-errormessage': _message, ...groupAria } = aria;
  return (
    <AriaCheckboxGroup
      {...rest}
      {...groupAria}
      {...hooks.slot('box', { orientation })}
      form={form}
      ref={box}
      value={Array.isArray(state.value) ? state.value.map(String) : []}
      onChange={pick}
    >
      {selectAllLabel ? <SelectAll label={selectAllLabel} enabled={enabled} state={state} /> : null}
      {children}
      {held}
    </AriaCheckboxGroup>
  );
}
