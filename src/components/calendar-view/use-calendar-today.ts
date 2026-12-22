'use client';

import { useState } from 'react';
import { useToday } from '../../core/clock.js';

/**
 * Today in `timeZone`, and the day a calendar without a date opens on: the today it first saw,
 * which stays when today moves on at midnight. Both are `null` until the clock may be read.
 */
export function useCalendarToday(timeZone: string, getNow: (() => Date) | undefined) {
  const today = useToday(timeZone, getNow);
  const [openingDay, setOpeningDay] = useState(today);
  if (openingDay === null && today !== null) setOpeningDay(today);
  return { today, openingDay };
}
