'use client';

// Prop comparison for the calendar's memoized days and events (specs/CALENDAR-VIEW.md,
// UIC-CALENDAR-VIEW-1.8): the layouts build new arrays and style objects on every pass, so a part
// is drawn again only when what it shows changed.

import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { isSameArray } from '../../utils/use-stable-array.js';

/**
 * Whether a calendar part's props are the same: each the same value, an array of the same items
 * (laid out bars compared field by field), or, for `style`, an object with the same fields.
 */
export function areCalendarPropsEqual<P extends object>(previous: P, next: P): boolean {
  const before = new Map<string, unknown>(Object.entries(previous));
  const after: Array<[string, unknown]> = Object.entries(next);
  if (before.size !== after.length) return false;
  return after.every(([key, value]) => {
    const old = before.get(key);
    if (Object.is(old, value)) return true;
    if (Array.isArray(old) && Array.isArray(value)) return isSameArray(old, value);
    const isStyle = key === 'style' && typeof old === 'object' && typeof value === 'object';
    return isStyle && isShallowEqual(old, value);
  });
}
