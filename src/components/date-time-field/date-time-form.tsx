'use client';

import { useCallback, useMemo } from 'react';
import {
  type FieldAsyncValidate,
  type FieldErrorSource,
  FieldFormValue,
  type FieldInputProps,
  type FieldIssue,
  useFieldControl,
} from '../field/field.js';
import {
  type DateFieldValue,
  type DateTimeFieldMode,
  type DateValueOptions,
  normalizeDateValue,
} from './date-values.js';

interface DateFormNames {
  /** The form name of a single value. */
  name?: string | undefined;
  /** The form names of a range's ends. */
  startName?: string | undefined;
  endName?: string | undefined;
}

function toRange(value: DateFieldValue) {
  return typeof value === 'object' ? value : null;
}

/**
 * The error sources of a range's ends: errors an enclosing form gives under `startName` or `endName`
 * belong to the field and clear once that end changes.
 */
function toEndpointErrorSources(names: DateFormNames): FieldErrorSource<DateFieldValue>[] {
  return [
    { name: names.startName, select: (value) => toRange(value)?.start ?? null },
    { name: names.endName, select: (value) => toRange(value)?.end ?? null },
  ];
}

/**
 * Validate and submit exactly the text an edit would write. Keep the original value in the
 * field so changing zone or precision can derive a fresh text without rewriting the input.
 */
export function useDateFieldControl<T extends DateFieldValue>(
  props: FieldInputProps<T> & DateFormNames,
  mode: DateTimeFieldMode,
  {
    timeZone,
    localZone,
    granularity,
    check,
  }: DateValueOptions & { check: (value: T) => FieldIssue | null },
) {
  const normalize = useCallback(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- normalization preserves each mode's shape, including null
    (value: T) => normalizeDateValue(value, mode, { timeZone, localZone, granularity }) as T,
    [mode, timeZone, localZone, granularity],
  );
  const { validateAsync } = props;
  const checkAsync = useMemo<FieldAsyncValidate<T> | undefined>(
    () => validateAsync && ((value, signal) => validateAsync(normalize(value), signal)),
    [validateAsync, normalize],
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- all date modes have null as their empty value
  const empty = null as T;
  const { state, field } = useFieldControl<T, FieldInputProps<T>>(
    {
      ...props,
      validate: (value) => {
        const written = normalize(value);
        return check(written) ?? props.validate?.(written) ?? null;
      },
      validateAsync: checkAsync,
    },
    { initialValue: empty, emptyValue: empty, errorSources: toEndpointErrorSources(props) },
  );
  return { state, field, formValue: normalize(state.value) };
}

/**
 * The field's value in its form: hidden inputs holding the canonical text of a single value, or of a
 * range's start and end, empty while there is none. A disabled field submits nothing.
 */
export function DateFormInputs({
  value,
  names,
  isDisabled,
}: {
  value: DateFieldValue;
  names: DateFormNames;
  isDisabled: boolean;
}) {
  const range = toRange(value);
  return (
    <>
      <FieldFormValue
        name={names.name}
        value={typeof value === 'string' ? value : ''}
        isDisabled={isDisabled}
      />
      <FieldFormValue name={names.startName} value={range?.start ?? ''} isDisabled={isDisabled} />
      <FieldFormValue name={names.endName} value={range?.end ?? ''} isDisabled={isDisabled} />
    </>
  );
}
