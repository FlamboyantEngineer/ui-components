'use client';

import { type KeyboardEvent, useLayoutEffect, useState } from 'react';
import { useUiStrings } from '../../core/provider.js';
import { Group, Input, TextField as AriaTextField, useLocale } from '../../primitives/index.js';
import { clamp } from '../../utils/clamp.js';
import { expandAriaRange } from '../../utils/expand-aria-range.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import {
  Field,
  type FieldControlProps,
  FieldFormValue,
  type FieldInputProps,
  type FieldIssue,
  type FieldState,
  type FieldTextInputProps,
  toAriaControlProps,
  useFieldControl,
} from '../field/field.js';
import { compareDecimals, type DecimalRoundingMode, toCanonicalDecimal } from './decimal.js';
import {
  type DecimalFormatOptions,
  formatLocaleDecimal,
  parseLocaleDecimal,
} from './decimal-locale.js';
import {
  checkDecimal,
  type DecimalRules,
  settleDecimal,
  stepFrom,
  toDecimalRules,
} from './decimal-rules.js';
import { DecimalValueStepper } from './decimal-value-stepper.js';
import type { NumberFieldCommitBehavior } from './number-field.js';
import { numberFieldHooks } from './number-field-parts.js';

/** The nearest finite number for the spinbutton's numeric range; its value text stays exact. */
function approximateDecimal(value: string | null | undefined): number | undefined {
  return value == null ? undefined : clamp(Number(value), -Number.MAX_VALUE, Number.MAX_VALUE);
}

export interface NumberDecimalFieldProps
  extends
    FieldInputProps<string | null>,
    Pick<FieldTextInputProps, 'placeholder' | 'autoComplete' | 'enterKeyHint'> {
  /** Exact canonical decimal string values. */
  valueType: 'decimal';
  range?: never;
  display?: 'field' | undefined;
  radix?: never;
  units?: never;
  showScrubber?: never;
  smallStep?: never;
  largeStep?: never;
  stepValues?: never;
  startAdornment?: never;
  endAdornment?: never;
  endAdornmentPlacement?: never;
  decrementIcon?: never;
  incrementIcon?: never;
  orientation?: never;
  marks?: never;
  valueLabel?: never;
  onChangeEnd?: never;
  fillOffset?: never;
  startName?: never;
  endName?: never;
  minStepsBetweenThumbs?: never;
  /** The smallest value, a decimal text. */
  minValue?: string | undefined;
  /** The largest value, a decimal text. */
  maxValue?: string | undefined;
  /** The step of the arrow keys and buttons, a decimal text counted from `minValue` (or 0). Defaults to `1`. */
  step?: string | undefined;
  /** The fraction digits the value keeps at most; typed and stepped values round to it. */
  scale?: number | undefined;
  /** How a value with more fraction digits than `scale` rounds. Defaults to `halfExpand`. */
  roundingMode?: DecimalRoundingMode | undefined;
  /** What a commit does with a value outside the rules. Defaults to `snap`. */
  commitBehavior?: NumberFieldCommitBehavior | undefined;
  /** How the value is written in the locale: grouping and the fraction digits shown at least. */
  formatOptions?: DecimalFormatOptions | undefined;
  /** Draw the decrement and increment buttons; without them the arrow keys still step the value. */
  showStepper?: boolean | undefined;
}

const hooks = numberFieldHooks;

/** The input's text and whether the reader edited it since it last showed the value. */
interface DecimalDraft {
  text: string;
  isEdited: boolean;
}

/** The input's text, replaced by the value's whenever the value or its formatting changes. */
function useDraft(value: string | null, formatted: string) {
  const [draft, setDraft] = useState<DecimalDraft>({ text: formatted, isEdited: false });
  const [shown, setShown] = useState({ value, formatted });
  if (shown.value !== value || shown.formatted !== formatted) {
    setShown({ value, formatted });
    setDraft({ text: formatted, isEdited: false });
  }
  return [draft, setDraft] as const;
}

interface DecimalEntryOptions {
  state: FieldState<string | null>;
  rules: DecimalRules;
  behavior: NumberFieldCommitBehavior;
  format: (value: string | null) => string;
  locale: string;
}

/**
 * The typing, committing and stepping of a decimal field. The draft stays apart from the value
 * until Enter, Tab or blur reads it; text that spells no decimal stays and reports
 * `decimalUnreadable`. Stepping works on the decimal the input shows.
 */
function useDecimalEntry({ state, rules, behavior, format, locale }: DecimalEntryOptions) {
  const strings = useUiStrings();
  const [draft, setDraft] = useDraft(state.value, format(state.value));
  const parsed = draft.isEdited ? parseLocaleDecimal(draft.text, locale) : { value: state.value };
  const issue: FieldIssue | null =
    parsed === null
      ? { severity: 'error', message: strings.decimalUnreadable, validity: 'badInput' }
      : null;
  const { setDraftIssue } = state;
  useLayoutEffect(() => setDraftIssue(issue));
  const show = (value: string | null) => setDraft({ text: format(value), isEdited: false });
  const finish = (commit: boolean) => {
    if (parsed === null) return;
    if (draft.isEdited) {
      const next = parsed.value === null ? null : settleDecimal(parsed.value, rules, behavior);
      state.setValue(next);
      show(next);
    }
    if (commit) state.commit();
  };
  const move = (next: string) => {
    if (state.isDisabled || state.isReadOnly) return;
    state.setValue(next);
    show(next);
    state.commit();
  };
  // Steps the decimal the input shows, or the value while its text spells none.
  const shown = parsed === null ? state.value : parsed.value;
  const from = shown === null ? null : toCanonicalDecimal(shown);
  const nextStep = (direction: 1 | -1) => stepFrom(from, direction, rules);
  const step = (direction: 1 | -1) => move(nextStep(direction));
  const canStep = (direction: 1 | -1) => {
    const bound = direction === 1 ? rules.maxValue : rules.minValue;
    return (
      from === null ||
      bound === undefined ||
      compareDecimals(nextStep(direction), from) === direction
    );
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent) || state.isReadOnly) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(true);
    } else if (event.key === 'Tab') finish(false);
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      step(event.key === 'ArrowUp' ? 1 : -1);
    }
  };
  const edit = (text: string) => setDraft({ text, isEdited: true });
  return { draft: draft.text, edit, finish, step, canStep, onKeyDown };
}

/**
 * A field for an exact decimal held as a canonical string (`"9007199254740993"`, `"-0.125"`),
 * never as a JavaScript number: it reads and writes the locale's separators and digits, steps,
 * bounds, rounds and validates with exact decimal arithmetic, and submits the canonical text.
 */
export function DecimalValueField({
  valueType: _valueType,
  range: _range,
  display: _display,
  placeholder,
  autoComplete,
  enterKeyHint,
  showStepper = false,
  commitBehavior = 'snap',
  formatOptions,
  minValue,
  maxValue,
  step,
  scale,
  roundingMode,
  ...props
}: NumberDecimalFieldProps) {
  const strings = useUiStrings();
  const { locale } = useLocale();
  const rules = toDecimalRules({ minValue, maxValue, step, scale, roundingMode });
  const writeDecimal = (value: string) => formatLocaleDecimal(value, locale, formatOptions);
  const format = (value: string | null) => {
    if (value === null) return '';
    const decimal = toCanonicalDecimal(value);
    return decimal === null ? value : writeDecimal(decimal);
  };
  const { state, field, rest } = useFieldControl(props, {
    initialValue: null,
    emptyValue: null,
    isEmpty: (value) => value === null || value === '',
    check: (value) => checkDecimal(value, rules, { strings, format: writeDecimal }),
  });
  const entry = useDecimalEntry({ state, rules, behavior: commitBehavior, format, locale });
  const decimal = state.value === null ? null : toCanonicalDecimal(state.value);
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data: { showStepper, valueType: 'decimal' } })}
      state={state}
      commitOnBlur
    >
      {(control) => (
        <DecimalValueControl
          {...{ state, control, entry, showStepper, placeholder, autoComplete, enterKeyHint }}
          name={rest.name}
          aria={{
            'aria-valuenow': approximateDecimal(decimal),
            'aria-valuetext': decimal === null ? undefined : writeDecimal(decimal),
            'aria-valuemin': approximateDecimal(rules.minValue),
            'aria-valuemax': approximateDecimal(rules.maxValue),
          }}
        />
      )}
    </Field>
  );
}

interface DecimalValueControlProps extends Pick<
  NumberDecimalFieldProps,
  'placeholder' | 'autoComplete' | 'enterKeyHint' | 'name'
> {
  state: FieldState<string | null>;
  control: FieldControlProps;
  entry: ReturnType<typeof useDecimalEntry>;
  showStepper: boolean;
  /** The spinbutton's values; the exact one is its value text. */
  aria: {
    'aria-valuenow': number | undefined;
    'aria-valuetext': string | undefined;
    'aria-valuemin': number | undefined;
    'aria-valuemax': number | undefined;
  };
}

/** The spinbutton on React Aria's text field, between its step buttons, and the form value. */
function DecimalValueControl({
  state,
  control,
  entry,
  showStepper,
  aria,
  name,
  ...text
}: DecimalValueControlProps) {
  const [input, inputRef] = useForwardedRef<HTMLInputElement>(control.ref);
  const stepper = (direction: 1 | -1) => (
    <DecimalValueStepper
      direction={direction}
      slot={hooks.slot(direction === 1 ? 'increment' : 'decrement')}
      controlId={control.id}
      labelledBy={control['aria-labelledby']}
      isDisabled={state.isDisabled || state.isReadOnly || !entry.canStep(direction)}
      onStep={() => {
        entry.step(direction);
        input.current?.focus();
      }}
    />
  );
  return (
    <AriaTextField
      {...toAriaControlProps(control)}
      {...hooks.slot('box')}
      value={entry.draft}
      onChange={entry.edit}
    >
      <Group {...hooks.slot('group')}>
        {showStepper ? stepper(-1) : null}
        <Input
          {...hooks.slot('input')}
          {...aria}
          {...expandAriaRange(aria)}
          {...text}
          role="spinbutton"
          inputMode="decimal"
          ref={inputRef}
          onBlur={() => entry.finish(false)}
          onKeyDown={entry.onKeyDown}
        />
        {showStepper ? stepper(1) : null}
      </Group>
      <FieldFormValue name={name} value={state.value} isDisabled={state.isDisabled} />
    </AriaTextField>
  );
}
