import { useMemo } from 'react';
import type { DateTimeFieldDateState } from './date-time-field.js';
import {
  type DateFieldValue,
  type DateTimeFieldMode,
  type DateTimeFieldRangeAvailability,
  type DateValueOptions,
  isUnavailableValue,
} from './date-values.js';

interface DateAvailability {
  isDateUnavailable?: ((date: string) => boolean) | undefined;
  getDateState?: ((date: string) => DateTimeFieldDateState | undefined) | undefined;
}

/** One availability predicate serves typed values, ranges, presets and calendar interaction. */
export function createDateUnavailableCheck(
  options: DateAvailability,
): ((date: string) => boolean) | undefined {
  if (!options.isDateUnavailable && !options.getDateState) return undefined;
  return (date) => {
    const state = options.getDateState?.(date);
    return Boolean(state?.isDisabled || state?.isTaken || options.isDateUnavailable?.(date));
  };
}

/** The most verdicts kept: the value, the presets and the values typed since the rules changed. */
const VERDICT_LIMIT = 64;

function toVerdictKey(value: NonNullable<DateFieldValue>): string {
  return typeof value === 'string' ? value : `${value.start}\n${value.end}`;
}

type RangeRules = DateAvailability & {
  rangeAvailability?: DateTimeFieldRangeAvailability | undefined;
};

/** `isUnavailableValue` for one set of rules, remembering its verdict for each value it checked. */
function createUnavailableValueCheck(
  rules: RangeRules,
  mode: DateTimeFieldMode,
  options: DateValueOptions,
): (value: DateFieldValue) => boolean {
  const check = createDateUnavailableCheck(rules);
  const settings = { ...options, rangeAvailability: rules.rangeAvailability };
  const verdicts = new Map<string, boolean>();
  return (value) => {
    if (!value || !check) return false;
    const key = toVerdictKey(value);
    let verdict = verdicts.get(key);
    if (verdict === undefined) {
      verdict = isUnavailableValue(value, mode, { ...settings, isDateUnavailable: check });
      if (verdicts.size >= VERDICT_LIMIT) verdicts.clear();
      verdicts.set(key, verdict);
    }
    return verdict;
  };
}

/**
 * Whether a value falls on an unavailable date (`isUnavailableValue`), remembered by value for as
 * long as the caller's callbacks, the mode and the options keep their identity: the field validates
 * its value on every render and a range is checked day by day, so a render with the same value asks
 * the caller nothing.
 */
export function useUnavailableValueCheck(
  props: RangeRules,
  mode: DateTimeFieldMode,
  { timeZone, localZone, granularity }: DateValueOptions,
): (value: DateFieldValue) => boolean {
  const { isDateUnavailable, getDateState, rangeAvailability } = props;
  return useMemo(
    () =>
      createUnavailableValueCheck({ isDateUnavailable, getDateState, rangeAvailability }, mode, {
        timeZone,
        localZone,
        granularity,
      }),
    [isDateUnavailable, getDateState, rangeAvailability, mode, timeZone, localZone, granularity],
  );
}
