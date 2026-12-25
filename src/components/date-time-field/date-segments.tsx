'use client';

import { type ComponentProps, type RefObject, useEffect, useRef } from 'react';
import { DateInput, DateSegment, useLocale } from '../../primitives/index.js';
import { normalizeIntlSpaces } from '../../utils/intl-format.js';
import { toNamedDigits } from '../../utils/locale-digits.js';
import { DraftAwareSegment } from './date-draft.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import { useDayPeriodKeys } from './day-period-keys.js';
import { useSegmentKeys } from './segment-keys.js';
import { useSegmentWheel } from './time-segment-steps.js';

/** Hands the segment a digit of any script as one of those the locale names, which it reads. */
function useNamedDigits(ref: RefObject<HTMLElement | null>) {
  const { locale } = useLocale();
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const onBeforeInput = (event: InputEvent) => {
      const { data, inputType } = event;
      if (!data || inputType === 'insertCompositionText') return;
      const digits = toNamedDigits(data, locale);
      if (digits === data) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const init = { data: digits, inputType, bubbles: true, cancelable: true };
      element.dispatchEvent(new InputEvent('beforeinput', init));
    };
    // The capture phase on the segment runs before React Aria's listener there.
    element.addEventListener('beforeinput', onBeforeInput, { capture: true });
    return () => element.removeEventListener('beforeinput', onBeforeInput, { capture: true });
  }, [locale, ref]);
}

/** One segment; the wheel over a time segment steps it, Enter in it commits, and AM or PM is typed. */
function SteppingSegment({ segment }: { segment: ComponentProps<typeof DateSegment>['segment'] }) {
  const ref = useRef<HTMLDivElement>(null);
  useSegmentWheel(ref, segment);
  useSegmentKeys(ref, segment.type);
  useDayPeriodKeys(ref, segment.type === 'dayPeriod');
  useNamedDigits(ref);
  return (
    <DateSegment ref={ref} segment={segment} className={hooks.slotClass('segment')}>
      {({ text }) => normalizeIntlSpaces(text, '\u00a0')}
    </DateSegment>
  );
}

/** A run of segments: a value's, or a range's start or end. */
export function Segments({ slot }: { slot?: 'start' | 'end' }) {
  return (
    <DateInput slot={slot} className={hooks.slotClass('input')}>
      {(segment) => (
        <DraftAwareSegment segment={segment} slot={slot}>
          <SteppingSegment segment={segment} />
        </DraftAwareSegment>
      )}
    </DateInput>
  );
}
