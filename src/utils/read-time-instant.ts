import {
  parseIsoDate,
  parseIsoDateTime,
  readAbsoluteInstant,
  toZoned,
} from '../primitives/index.js';

/**
 * Epoch milliseconds of an ISO date or date-time in `timeZone`, or NaN for unreadable text. A text
 * that names its instant (`Z` or an offset) is read with plain arithmetic, the same reader
 * `parseIsoDateTime` uses, so both read every text alike.
 */
export function readTimeInstant(text: string, timeZone: string): number {
  const absolute = readAbsoluteInstant(text);
  if (absolute !== undefined) return absolute;
  const date = parseIsoDate(text);
  if (date) return toZoned(date, timeZone).toDate().getTime();
  const dateTime = parseIsoDateTime(text, timeZone);
  return dateTime && 'timeZone' in dateTime ? dateTime.toDate().getTime() : Number.NaN;
}
