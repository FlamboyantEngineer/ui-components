// The issue of a failed check, built on the server too.

import type { FieldIssue, FieldValidity } from './field-validation.js';

/** An error with the validity state it matches. */
export function errorIssue(message: string, validity: FieldValidity): FieldIssue {
  return { severity: 'error', message, validity };
}
