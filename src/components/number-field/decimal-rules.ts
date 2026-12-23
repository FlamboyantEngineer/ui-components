// The rules of a decimal field: its bounds, step grid and scale, how a value is checked against
// them, and how a value the reader typed or stepped settles onto them.

import type { TextOfModules } from '../../core/strings.js';
import type { fieldStrings } from '../../core/strings/index.js';
import { normalizeCount } from '../../utils/count.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import type { FieldIssue } from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import {
  addDecimals,
  clampDecimal,
  compareDecimals,
  countFractionDigits,
  type DecimalBounds,
  type DecimalGrid,
  type DecimalRoundingMode,
  isOnDecimalStep,
  reachableDecimals,
  roundDecimal,
  snapDecimal,
  stepDecimal,
  toCanonicalDecimal,
} from './decimal.js';
import type { NumberFieldCommitBehavior } from './number-field.js';

/** The rules a value is checked and moved by. */
export interface DecimalRules extends DecimalBounds {
  /** The step grid when `step` is given; without one, values only clamp and arrows add 1. */
  grid: DecimalGrid | null;
  reachable: ReturnType<typeof reachableDecimals>;
  scale: number | undefined;
  roundingMode: DecimalRoundingMode;
}

/** The given texts of the rules. */
interface DecimalRuleProps {
  minValue?: string | undefined;
  maxValue?: string | undefined;
  step?: string | undefined;
  scale?: number | undefined;
  roundingMode?: DecimalRoundingMode | undefined;
}

/**
 * A rule's decimal, or none. A rule given in another shape (`1,000`, a locale's text) cannot be
 * read, so the field has no such rule and says so once in development (UIC-NUMBER-FIELD-10.1).
 */
function readRule(
  name: 'minValue' | 'maxValue' | 'step',
  text: string | undefined,
): string | undefined {
  if (text === undefined) return undefined;
  const decimal = toCanonicalDecimal(text);
  if (decimal !== null) return decimal;
  warnInDevelopment(
    `A decimal NumberField's ${name} "${text}" is not a decimal such as "1000.5", so it is ignored.`,
  );
  return undefined;
}

export function toDecimalRules(props: DecimalRuleProps): DecimalRules {
  const minValue = readRule('minValue', props.minValue);
  const maxValue = readRule('maxValue', props.maxValue);
  const step = readRule('step', props.step);
  const scale = normalizeCount(props.scale);
  const grid = step === undefined ? null : { step, origin: minValue ?? '0' };
  return {
    minValue,
    maxValue,
    grid,
    reachable: reachableDecimals({ minValue, maxValue }, grid, scale),
    scale,
    roundingMode: props.roundingMode ?? 'halfExpand',
  };
}

interface CheckContext {
  strings: TextOfModules<[typeof fieldStrings]>;
  /** Writes a decimal in the locale, for the messages. */
  format: (value: string) => string;
}

/** The error of a value below (`under`) or above (`over`) a bound, given as the message writes it. */
export function toRangeIssue(
  side: 'under' | 'over',
  bound: string,
  strings: TextOfModules<[typeof fieldStrings]>,
): FieldIssue {
  return side === 'under'
    ? errorIssue(strings.rangeUnderflow(bound), 'rangeUnderflow')
    : errorIssue(strings.rangeOverflow(bound), 'rangeOverflow');
}

/** The range error of a decimal, if any. */
function checkBounds(value: string, rules: DecimalRules, { strings, format }: CheckContext) {
  if (rules.minValue !== undefined && compareDecimals(value, rules.minValue) < 0) {
    return toRangeIssue('under', format(rules.minValue), strings);
  }
  if (rules.maxValue !== undefined && compareDecimals(value, rules.maxValue) > 0) {
    return toRangeIssue('over', format(rules.maxValue), strings);
  }
  return null;
}

/** The step error of a decimal off the grid, or with more fraction digits than the scale. */
function checkStep(value: string, rules: DecimalRules, { strings, format }: CheckContext) {
  const { scale, grid } = rules;
  const step =
    scale !== undefined && countFractionDigits(value) > scale
      ? scale === 0
        ? '1'
        : `0.${'1'.padStart(scale, '0')}`
      : grid !== null && !isOnDecimalStep(value, grid)
        ? grid.step
        : null;
  if (step === null) return null;
  return errorIssue(strings.stepMismatch(format(step)), 'stepMismatch');
}

/** The issue of a value: no decimal, below or above the range, or off the step or the scale. */
export function checkDecimal(
  value: string | null,
  rules: DecimalRules,
  context: CheckContext,
): FieldIssue | null {
  if (!rules.reachable) {
    return errorIssue(context.strings.decimalNoValues, 'customError');
  }
  if (value === null || value === '') return null;
  const decimal = toCanonicalDecimal(value);
  if (decimal === null) {
    return errorIssue(context.strings.decimalUnreadable, 'badInput');
  }
  return checkBounds(decimal, rules, context) ?? checkStep(decimal, rules, context);
}

/** The value a reader's decimal becomes: rounded to the scale, then snapped unless validated. */
export function settleDecimal(
  value: string,
  rules: DecimalRules,
  behavior: NumberFieldCommitBehavior,
): string {
  const rounded =
    rules.scale === undefined ? value : roundDecimal(value, rules.scale, rules.roundingMode);
  const range = rules.reachable;
  if (behavior === 'validate' || !range) return rounded;
  return range.grid
    ? snapDecimal(rounded, { ...range.grid, ...range })
    : clampDecimal(rounded, range);
}

/**
 * One step up or down from the decimal the input shows, within the bounds: on the grid, or by 1
 * without a step. An empty field starts at the origin.
 */
export function stepFrom(
  value: string | null,
  direction: 1 | -1,
  rules: DecimalRules,
): string | null {
  const range = rules.reachable;
  if (!range) return null;
  if (value === null) return settleDecimal(range.minValue ?? '0', rules, 'snap');
  const next = range.grid
    ? stepDecimal(value, direction, { ...range.grid, ...range })
    : clampDecimal(
        addDecimals(settleDecimal(value, rules, 'validate'), direction === 1 ? '1' : '-1'),
        range,
      );
  return compareDecimals(next, value) === direction ? next : null;
}
