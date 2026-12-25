// Today in a field's calendar and segments by the provider's clock and zone, where the building
// blocks read the device's (specs/DATE-TIME-FIELD.md, UIC-DATE-TIME-FIELD-2.2).

import { getDateFormatter, normalizeIntlSpaces } from '../../utils/intl-format.js';

/** What a day cell publishes about today: its mark, and its spoken name, which starts with the word. */
interface TodayProps {
  'data-today'?: unknown;
  'aria-label'?: string | undefined;
}

/**
 * A day cell's mark and name by the provider's today. The building block names its own today in its
 * words (`Today, Monday, March 9, 2026`); on another day the name starts at the date again, and the
 * provider's today takes the provider's word.
 */
export function readTodayProps(
  props: TodayProps,
  { date, isToday, locale, word }: DayReading,
): TodayProps {
  const isMarked = Boolean(props['data-today']);
  const name = props['aria-label'];
  if (isMarked === isToday || !name) return {};
  if (isToday) return { 'data-today': true, 'aria-label': `${word}, ${name}` };
  const day = getDateFormatter(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date.toDate('UTC'));
  const plainName = normalizeIntlSpaces(name);
  return {
    'data-today': undefined,
    'aria-label': plainName.slice(Math.max(plainName.indexOf(day), 0)),
  };
}

interface DayReading {
  /** The cell's day. */
  date: { toDate(timeZone: string): Date };
  isToday: boolean;
  locale: string;
  /** The provider's word for today. */
  word: string;
}
