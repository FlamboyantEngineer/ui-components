'use client';

import { useMemo, useState } from 'react';
import { type PlacedEventCache, readEvents } from './calendar-layout.js';
import type { CalendarViewEvent } from './calendar-view.js';

/**
 * The events read in `timeZone`, each event object keeping its placed object while the zone stays,
 * so replacing one event draws again only the days it covers (UIC-CALENDAR-VIEW-2.6).
 */
export function usePlacedEvents(events: readonly CalendarViewEvent[], timeZone: string) {
  const [cache] = useState<PlacedEventCache>(() => new WeakMap());
  return useMemo(() => readEvents(events, timeZone, cache), [events, timeZone, cache]);
}
