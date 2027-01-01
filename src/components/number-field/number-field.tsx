'use client';

import { memo, type ReactElement, type ReactNode } from 'react';
import type { GlyphComponent } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { contentStrings, fieldStrings, tableStrings } from '../../core/strings/index.js';
import { useLocale, useNumberFormatter } from '../../primitives/index.js';
import {
  Field,
  type FieldControlProps,
  type FieldInputProps,
  type FieldIssue,
  type FieldState,
  type FieldTextInputProps,
  useFieldControl,
} from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import { BaseTenControl } from './base-ten-control.js';
import { toRangeIssue } from './decimal-rules.js';
import { DecimalValueField, type NumberDecimalFieldProps } from './decimal-value-field.js';
import { createNumberCodec, createQuantityText, createRadixText } from './number-codecs.js';
import {
  numberFieldHooks as hooks,
  NumberScrubber,
  type NumberSteps,
} from './number-field-parts.js';
import {
  NumberRangeField,
  type NumberRangeFieldProps,
  NumberSliderField,
  type NumberSliderFieldProps,
} from './number-slider.js';
import { formatRadixNumber, type NumberFieldRadix } from './radix-number.js';
import { useShownFormatOptions } from './shown-digits.js';
import { snapNumberValue } from './snap-number-value.js';
import { TextNumberControl } from './text-number-control.js';
import { type NumberFieldUnits, toQuantityFormatOptions } from './unit-number.js';

/**
 * What a commit does with a value outside the range or off the step: `snap` clamps it into the
 * range and snaps it to the nearest step; `validate` keeps it and reports an error.
 */
export type NumberFieldCommitBehavior = 'snap' | 'validate';

/** Where the end adornment sits: at the frame's trailing edge or right after the number. */
export type NumberFieldAdornmentPlacement = 'edge' | 'value';

/**
 * What a number field's step buttons draw, and which side steps up: `amount` has minus at the start
 * and plus at the end; `turn`, for an angle that grows counterclockwise, a counterclockwise arrow at
 * the start, which steps up, and a clockwise arrow at the end, which steps down.
 */
export type NumberFieldStepper = 'amount' | 'turn';

/**
 * The text-entry attributes a number field hands its input: its keyboard and spelling follow from
 * the number's format, so it takes the hint, autofill and the Enter key's label.
 */
export type NumberFieldTextInputProps = Pick<
  FieldTextInputProps,
  'placeholder' | 'autoComplete' | 'enterKeyHint'
>;

/** The props of a `NumberField` that holds one number in a number input. */
export interface NumberEntryFieldProps
  extends FieldInputProps<number | null>, NumberFieldTextInputProps {
  valueType?: 'number' | undefined;
  scale?: never;
  roundingMode?: never;
  /** Holds a range with `true` (`NumberRangeFieldProps`); a single number otherwise. */
  range?: false | undefined;
  /** A number input (`field`, the default); `slider` draws a track (`NumberSliderFieldProps`). */
  display?: 'field' | undefined;
  /** Number base. Nondecimal bases edit integers and show 0b, 0o or 0x prefixes. Defaults to 10. */
  radix?: NumberFieldRadix | undefined;
  /** The smallest value. */
  minValue?: number | undefined;
  /** The largest value. */
  maxValue?: number | undefined;
  /** The step of the buttons and the arrow keys, counted from `minValue` (or zero). Defaults to 1. */
  step?: number | undefined;
  /**
   * How the value is formatted and parsed in the locale: decimals, grouping, currency, percent,
   * units. With `units`, compact notation (`1K`) is not taken: the field writes and reads the
   * number in standard notation.
   */
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** What a commit does with a value outside the rules. Defaults to `snap`. */
  commitBehavior?: NumberFieldCommitBehavior | undefined;
  /** Draw the decrement and increment buttons; without them the arrow keys still step the value. */
  showStepper?: boolean | undefined;
  /** The decrement button's glyph, such as `DecreaseFontSizeGlyph`. Defaults to minus. */
  decrementIcon?: GlyphComponent | undefined;
  /** The increment button's glyph, such as `IncreaseFontSizeGlyph`. Defaults to plus. */
  incrementIcon?: GlyphComponent | undefined;
  /**
   * What the step buttons draw and which side steps up: `amount` (the default) has minus at the
   * start and plus at the end; `turn`, for an angle that grows counterclockwise, a counterclockwise
   * arrow at the start that steps up and a clockwise arrow at the end that steps down.
   */
  stepper?: NumberFieldStepper | undefined;
  /**
   * Preset values the step buttons and plain Arrow Up and Arrow Down move through, to the next
   * larger or smaller one, such as font sizes. Any number in the range can still be typed, and
   * without `step` it is kept off the presets. Decimal fields without `units` only.
   */
  stepValues?: readonly number[] | undefined;
  /** Content inside the frame before the number, such as a literal prefix (`$`). */
  startAdornment?: ReactNode;
  /** Content inside the frame after the number, such as a literal suffix (`/mo`) or a unit. */
  endAdornment?: ReactNode;
  /**
   * Where `endAdornment` sits: at the frame's trailing edge (`edge`, the default) or right after
   * the number (`value`), following it as it is typed and as its width changes.
   */
  endAdornmentPlacement?: NumberFieldAdornmentPlacement | undefined;
  /** The step of Alt with Arrow Up or Arrow Down, a step button or a scrub. */
  smallStep?: number | undefined;
  /** The step of Shift with Arrow Up or Arrow Down, a step button or a scrub. */
  largeStep?: number | undefined;
  /** Draws a scrub handle before the number: dragging it sideways steps the value. */
  showScrubber?: boolean | undefined;
  /**
   * Reads quantities typed with a unit (`5cm`) in the field's unit (`50` with `mm`), which is the
   * end adornment unless one is given. Decimal fields only.
   */
  units?: NumberFieldUnits | undefined;
}

/**
 * One field contract: ordinary numbers by default, exact decimal strings with `valueType="decimal"`.
 * Ordinary numbers also support sliders and ranges. A wrapper typed with it forwards every mode.
 */
export type NumberFieldProps =
  NumberEntryFieldProps | NumberSliderFieldProps | NumberRangeFieldProps | NumberDecimalFieldProps;

export type NumberControlConfig = Pick<
  NumberEntryFieldProps,
  | 'name'
  | 'minValue'
  | 'maxValue'
  | 'step'
  | 'formatOptions'
  | 'placeholder'
  | 'autoComplete'
  | 'enterKeyHint'
  | 'showStepper'
  | 'decrementIcon'
  | 'incrementIcon'
  | 'stepper'
  | 'stepValues'
  | 'startAdornment'
  | 'endAdornment'
  | 'endAdornmentPlacement'
  | 'showScrubber'
  | 'commitBehavior'
>;

interface NumberRules {
  radix: NumberFieldRadix;
  minValue?: number | undefined;
  maxValue?: number | undefined;
  step?: number | undefined;
  format: (value: number) => string;
  strings: TextOfModules<[typeof contentStrings, typeof fieldStrings, typeof tableStrings]>;
}

/** A finite number: NaN and the infinities read as no value, shown and submitted empty. */
function isReadableNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

/** The range and step error of a value, if any. An empty value passes; requiring one is the field's. */
function checkNumber(value: number | null, rules: NumberRules): FieldIssue | null {
  const { minValue, maxValue, step, format, strings } = rules;
  if (!isReadableNumber(value)) return null;
  if (rules.radix !== 10 && !Number.isSafeInteger(value))
    return errorIssue(strings.stepMismatch(format(1)), 'stepMismatch');
  if (minValue !== undefined && value < minValue) {
    return toRangeIssue('under', format(minValue), strings);
  }
  if (maxValue !== undefined && value > maxValue) {
    return toRangeIssue('over', format(maxValue), strings);
  }
  // On the step when snapping leaves it alone: counting steps by division loses the grid to binary
  // rounding as the value grows (113620.68 / 0.01).
  if (step !== undefined && step > 0 && snapNumberValue(value, { minValue, step }) !== value) {
    return errorIssue(strings.stepMismatch(format(step)), 'stepMismatch');
  }
  return null;
}

interface NumberControlProps {
  state: FieldState<number | null>;
  control: FieldControlProps;
  steps: NumberSteps;
  config: NumberControlConfig;
  radix: NumberFieldRadix;
  units: NumberFieldUnits | undefined;
}

/**
 * The field's control: React Aria's number field for plain decimal numbers, or a text input with a
 * codec for a nondecimal base or quantities with units.
 */
function NumberControl({ state, control, steps, config, radix, units }: NumberControlProps) {
  const strings = useText(contentStrings, fieldStrings, tableStrings);
  const { locale } = useLocale();
  const formatter = useNumberFormatter(config.formatOptions);
  if (radix === 10 && !units) {
    return <BaseTenControl state={state} control={control} steps={steps} config={config} />;
  }
  const text =
    radix === 10 && units
      ? createQuantityText({
          units,
          locale,
          formatOptions: config.formatOptions,
          format: (value) => formatter.format(value),
          strings,
        })
      : createRadixText(radix);
  return (
    <TextNumberControl
      state={state}
      control={control}
      codec={createNumberCodec(text, { ...config, steps })}
      config={config}
      scrubber={config.showScrubber ? <NumberScrubber state={state} steps={steps} /> : null}
    />
  );
}

/**
 * The number input display: a number parsed and formatted for the locale, with steppers. It commits
 * when focus leaves the field, on Enter and on each step, and reports a value outside its range or
 * off its step. Adornments sit inside its frame; Shift and Alt step by larger and smaller amounts,
 * and a scrub handle steps by dragging. A non-finite value reaches the controls as empty, as the
 * field judges it.
 */
function NumberEntryField({
  radix = 10,
  placeholder,
  autoComplete,
  enterKeyHint,
  showStepper = false,
  startAdornment,
  endAdornment,
  endAdornmentPlacement = 'edge',
  smallStep,
  largeStep,
  showScrubber = false,
  commitBehavior = 'snap',
  units,
  ...props
}: NumberEntryFieldProps) {
  const strings = useText(contentStrings, fieldStrings, tableStrings);
  const { minValue, maxValue, step, formatOptions } = props;
  const formatter = useNumberFormatter(formatOptions);
  const {
    state: held,
    field,
    rest,
  } = useFieldControl(props, {
    initialValue: null,
    emptyValue: null,
    isEmpty: (value) => !isReadableNumber(value),
    check: (value) =>
      checkNumber(value, {
        radix,
        minValue,
        maxValue,
        step,
        format: (number) =>
          radix === 10 ? formatter.format(number) : formatRadixNumber(number, radix),
        strings,
      }),
  });
  const state = isReadableNumber(held.value) ? held : { ...held, value: null };
  const steps: NumberSteps = { step: step ?? 1, smallStep, largeStep, minValue, maxValue };
  const data = {
    showStepper,
    stepper: showStepper && props.stepper === 'turn' ? 'turn' : undefined,
    radix,
    adornmentPlacement: endAdornmentPlacement === 'value' ? 'value' : undefined,
  };
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data })}
      state={held}
      commitOnBlur
    >
      {(control) => {
        const config = {
          ...rest,
          placeholder,
          autoComplete,
          enterKeyHint,
          showStepper,
          startAdornment,
          endAdornment: endAdornment === undefined && units ? units.unit : endAdornment,
          endAdornmentPlacement,
          showScrubber,
          commitBehavior,
        };
        return (
          <NumberControl
            state={state}
            control={control}
            steps={steps}
            config={config}
            radix={radix}
            units={units}
          />
        );
      }}
    </Field>
  );
}

export type { NumberFieldRadix } from './radix-number.js';

function NumberFieldContent(props: NumberDecimalFieldProps): ReactElement;
function NumberFieldContent(props: NumberRangeFieldProps): ReactElement;
function NumberFieldContent(props: NumberSliderFieldProps): ReactElement;
function NumberFieldContent(props: NumberEntryFieldProps): ReactElement;
// Last, so `ComponentProps<typeof NumberField>` holds every mode and a wrapper can forward any.
function NumberFieldContent(props: NumberFieldProps): ReactElement;
function NumberFieldContent(props: NumberFieldProps): ReactElement {
  // A quantity's compact notation would not read back, so it is written in standard notation.
  const given =
    props.valueType !== 'decimal' && !props.range && props.display !== 'slider' && props.units
      ? toQuantityFormatOptions(props.formatOptions)
      : props.formatOptions;
  // Every digit of the value shows unless the caller limits them (UIC-NUMBER-FIELD-1.2).
  const formatOptions = useShownFormatOptions(props.valueType === 'decimal' ? undefined : given);
  if (props.valueType === 'decimal') return <DecimalValueField {...props} />;
  if (props.range) return <NumberRangeField {...props} formatOptions={formatOptions} />;
  if (props.display === 'slider')
    return <NumberSliderField {...props} formatOptions={formatOptions} />;
  const { valueType: _valueType, range: _range, display: _display, ...entry } = props;
  return <NumberEntryField {...entry} formatOptions={formatOptions} />;
}

/**
 * A field for ordinary numbers or exact decimal strings. Ordinary numbers also support a range
 * (a start and an end), drawn as inputs or as a slider with a thumb per value.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the overloads; the wrapped component keeps them
export const NumberField = /* @__PURE__ */ memo(NumberFieldContent) as typeof NumberFieldContent;

export type { NumberDecimalFieldProps } from './decimal-value-field.js';
export type {
  NumberFieldDisplay,
  NumberRange,
  NumberRangeFieldProps,
  NumberSliderFieldProps,
} from './number-slider.js';
export type { NumberFieldMark, NumberFieldValueLabel } from './number-slider-parts.js';
export { TypedTextSync, useTypedText } from './typed-text.js';
