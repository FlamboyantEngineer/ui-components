'use client';

import { type RefObject, useEffect, useMemo } from 'react';
import { useLocale } from '../../primitives/index.js';
import { getDateTimeFormat } from '../../utils/intl-format.js';
import { useLatest } from '../../utils/use-latest.js';

type DayPeriodNames = readonly [string, string];

/** The locale's names of the two day periods, such as `AM` and `PM`. */
export function useDayPeriodNames(): DayPeriodNames {
  const { locale } = useLocale();
  return useMemo(() => {
    const format = getDateTimeFormat(locale, {
      hour: 'numeric',
      hourCycle: 'h12',
      timeZone: 'UTC',
    });
    const name = (hour: number) =>
      format.formatToParts(Date.UTC(2000, 0, 1, hour)).find((part) => part.type === 'dayPeriod')
        ?.value ?? (hour < 12 ? 'AM' : 'PM');
    return [name(9), name(21)] as const;
  }, [locale]);
}

/** How many characters the two names begin with alike: one in Korean (오전, 오후), none in English. */
function countShared([morning, afternoon]: DayPeriodNames): number {
  let count = 0;
  while (count < morning.length && morning[count] === afternoon[count]) count += 1;
  return count;
}

/**
 * The text the building block reads as the day period typed: it takes the name that starts with
 * the text, the morning's first. Names that begin alike are told apart by the first character in
 * which they differ, and until it is typed the text is empty. `a` and `p` stand for the two halves
 * in every locale that does not begin a name with them.
 */
function readTypedPeriod(text: string, names: DayPeriodNames): string {
  const typed = text.toLowerCase();
  const lower: DayPeriodNames = [names[0].toLowerCase(), names[1].toLowerCase()];
  const count = countShared(lower);
  const shared = lower[0].slice(0, count);
  if (count > 0) {
    if (shared.startsWith(typed)) return '';
    const telling = typed.startsWith(shared) ? typed.charAt(count) : typed.charAt(0);
    if (telling === lower[0].charAt(count)) return names[0];
    if (telling === lower[1].charAt(count)) return names[1];
  }
  if (lower.some((name) => name.startsWith(typed))) return text;
  if (typed === 'a') return names[0];
  return typed === 'p' ? names[1] : text;
}

/**
 * Lets a reader type the day period in every locale, before the building block reads the text:
 * `ref` is a segment's element, and segments of other parts are left alone.
 */
export function useDayPeriodKeys(ref: RefObject<HTMLElement | null>, isDayPeriod: boolean): void {
  const latest = useLatest(useDayPeriodNames());
  useEffect(() => {
    const element = ref.current;
    if (!element || !isDayPeriod) return undefined;
    let shownText = element.textContent;
    const onInput = (event: InputEvent) => {
      const isComposing = event.inputType === 'insertCompositionText';
      // A composition cannot be canceled: it is read from the `input` event, which undoes it.
      if (event.type === 'beforeinput' && isComposing) shownText = element.textContent;
      if (isComposing !== (event.type === 'input') || !event.data) return;
      const text = readTypedPeriod(event.data, latest.current);
      if (text === event.data) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (isComposing) element.textContent = shownText;
      if (!text) return;
      element.dispatchEvent(
        new InputEvent('beforeinput', { inputType: 'insertText', data: text, cancelable: true }),
      );
    };
    // The building block listens on the same element, so these run in the capture phase.
    element.addEventListener('beforeinput', onInput, true);
    element.addEventListener('input', onInput, true);
    return () => {
      element.removeEventListener('beforeinput', onInput, true);
      element.removeEventListener('input', onInput, true);
    };
  }, [ref, isDayPeriod, latest]);
}
