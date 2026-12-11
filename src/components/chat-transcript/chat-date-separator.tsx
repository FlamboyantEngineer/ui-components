'use client';

import { useTimeZone } from '../../core/clock.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { parseIsoDate, parseIsoDateTime, toCalendarDate } from '../../primitives/index.js';
import { Marker, MarkerContent } from '../marker/marker.js';
import { RelativeTime, type RelativeTimeProps } from '../relative-time/relative-time.js';

export interface ChatDateSeparatorProps
  extends RefProps<HTMLDivElement>, BaseProps, Pick<RelativeTimeProps, 'getNow'> {
  /**
   * The day the messages after it were written: an ISO 8601 date (`YYYY-MM-DD`), or a date and
   * time, read as a day in the provider's time zone (the device's once it may be read, UTC on the
   * server and while hydrating), as `RelativeTime` reads today.
   */
  date: string;
}

const hooks = createHooks('chat-date-separator', ['label']);

/** The calendar day of a date or a date and time in `timeZone`, as `YYYY-MM-DD`; `null` when unreadable. */
function toDay(value: string, timeZone: string): string | null {
  if (parseIsoDate(value)) return value;
  const dateTime = parseIsoDateTime(value, timeZone);
  return dateTime ? toCalendarDate(dateTime).toString() : null;
}

/**
 * A separator `Marker` that marks the day the following messages were written: `Today`, `Yesterday`, or the full date in
 * the reader's locale. It has no role, so it may sit between the articles of a feed, and its words
 * move on at midnight like any `RelativeTime`.
 */
export function ChatDateSeparator({ date, getNow, className, ...rest }: ChatDateSeparatorProps) {
  const day = toDay(date, useTimeZone());
  if (!day) return null;
  return (
    <Marker {...rest} {...hooks.root({ className, props: rest })} variant="separator">
      <MarkerContent>
        <RelativeTime
          value={day}
          getNow={getNow}
          fallbackAfterDays={2}
          dateStyle="full"
          showTooltip={false}
          className={hooks.slotClass('label')}
        />
      </MarkerContent>
    </Marker>
  );
}
