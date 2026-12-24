// The issue of a failed check, built on the server too.

import type { TextOfModules } from '../../core/strings.js';
import type { fieldStrings } from '../../core/strings/index.js';
import type { FieldIssue, FieldValidity } from './field-validation.js';

/** An error with the validity state it matches. */
export function errorIssue(message: string, validity: FieldValidity): FieldIssue {
  return { severity: 'error', message, validity };
}

/** The error of a date before the earliest or after the latest day a field takes, `limit`. */
export function dateBoundIssue(
  bound: 'min' | 'max',
  limit: string,
  strings: TextOfModules<[typeof fieldStrings]>,
): FieldIssue {
  return bound === 'min'
    ? errorIssue(strings.dateTooEarly(limit), 'rangeUnderflow')
    : errorIssue(strings.dateTooLate(limit), 'rangeOverflow');
}
