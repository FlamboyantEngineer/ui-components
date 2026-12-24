'use client';

import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings, tableStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import {
  Field,
  type FieldInputProps,
  type FieldTextInputProps,
  useFieldControl,
} from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import { type DecimalRoundingMode, toCanonicalDecimal } from './decimal.js';
import {
  type DecimalFormatOptions,
  formatLocaleDecimal,
  parseLocaleDecimal,
} from './decimal-locale.js';
import { checkDecimal, settleDecimal, stepFrom, toDecimalRules } from './decimal-rules.js';
import type { NumberEntryFieldProps, NumberFieldCommitBehavior } from './number-field.js';
import { numberFieldHooks as hooks } from './number-field-parts.js';
import type { NumberRangeFieldProps, NumberSliderFieldProps } from './number-slider.js';
import { type NumberTextCodec, TextNumberControl } from './text-number-control.js';

interface DecimalOwnProps
  extends
    FieldInputProps<string | null>,
    Pick<FieldTextInputProps, 'placeholder' | 'autoComplete' | 'enterKeyHint'> {
  /** Exact canonical decimal string values. */
  valueType: 'decimal';
  display?: 'field' | undefined;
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

/** The props of the other modes that an exact decimal does not take. */
type OtherModeProp = Exclude<
  keyof NumberEntryFieldProps | keyof NumberSliderFieldProps | keyof NumberRangeFieldProps,
  keyof DecimalOwnProps
>;

/** The props of a `NumberField` that holds an exact decimal; the other modes' props are refused. */
export type NumberDecimalFieldProps = DecimalOwnProps & { [Name in OtherModeProp]?: never };

/** The canonical text of a value the host may have given in another form. */
function toDecimal(value: string | null): string | null {
  return value === null ? null : toCanonicalDecimal(value);
}

/** The number assistive technology gets for a decimal; the exact one is the value text. */
function toBound(decimal: string | null | undefined): number | undefined {
  return decimal === null || decimal === undefined ? undefined : Number(decimal);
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
  const strings = useText(commonStrings, fieldStrings, tableStrings);
  const { locale } = useLocale();
  const rules = toDecimalRules({ minValue, maxValue, step, scale, roundingMode });
  const writeDecimal = (value: string) => formatLocaleDecimal(value, locale, formatOptions);
  const { state, field, rest } = useFieldControl(props, {
    initialValue: null,
    emptyValue: null,
    isEmpty: (value) => value === null || value === '',
    check: (value) => checkDecimal(value, rules, { strings, format: writeDecimal }),
  });
  const codec: NumberTextCodec<string> = {
    parse: (text) => parseLocaleDecimal(text, locale),
    format: (value) => {
      const decimal = toDecimal(value);
      return decimal === null ? (value ?? '') : writeDecimal(decimal);
    },
    describe: (value) => {
      const decimal = toDecimal(value);
      return decimal === null ? undefined : writeDecimal(decimal);
    },
    toNumber: (value) => toBound(toDecimal(value)),
    settle: (value) => settleDecimal(value, rules, commitBehavior),
    next: (value, direction) => stepFrom(toDecimal(value), direction, rules),
    inputMode: 'decimal',
    unreadable: errorIssue(strings.decimalUnreadable, 'badInput'),
    settlesUnedited: false,
  };
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data: { showStepper, valueType: 'decimal' } })}
      state={state}
      commitOnBlur
    >
      {(control) => (
        <TextNumberControl
          state={state}
          control={control}
          codec={codec}
          config={{
            name: rest.name,
            placeholder,
            autoComplete,
            enterKeyHint,
            showStepper,
            minValue: toBound(rules.minValue),
            maxValue: toBound(rules.maxValue),
          }}
        />
      )}
    </Field>
  );
}
