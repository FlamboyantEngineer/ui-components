'use client';

import { type FieldErrorSource, FieldFormValue } from '../field/field.js';
import type { DateFieldValue } from './date-values.js';

interface DateFormNames {
  /** The form name of a single value. */
  name?: string | undefined;
  /** The form names of a range's ends. */
  startName?: string | undefined;
  endName?: string | undefined;
}

/**
 * The error sources of a range's ends: errors an enclosing form gives under `startName` or `endName`
 * belong to the field and clear once that end changes.
 */
export function toEndpointErrorSources<T>(names: DateFormNames): FieldErrorSource<T>[] {
  const objectOf = (value: T) => (typeof value === 'object' && value !== null ? value : null);
  const start = (value: T) => {
    const range = objectOf(value);
    return range && 'start' in range ? range.start : null;
  };
  const end = (value: T) => {
    const range = objectOf(value);
    return range && 'end' in range ? range.end : null;
  };
  return [
    { name: names.startName, select: start },
    { name: names.endName, select: end },
  ];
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
  const range = typeof value === 'object' ? value : null;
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
