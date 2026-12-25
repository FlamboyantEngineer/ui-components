'use client';

import type { Ref } from 'react';
import { useIsClockReadable, useNow, useTimeZone } from '../../core/clock.js';
import { useClockTick } from '../../core/clock-tick.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { capitalizeText } from '../../utils/capitalize-text.js';
import {
  describeRelativeTime,
  formatStableTime,
  type RelativeTimePrecision,
  type RelativeTimeStyle,
  type RelativeTimeText,
  type RelativeTimeUnitStyle,
} from '../../utils/relative-time.js';
import { TimeWithTooltip } from './relative-time-tooltip.js';

export type {
  RelativeTimePrecision,
  RelativeTimeStyle,
  RelativeTimeUnitStyle,
} from '../../utils/relative-time.js';

export interface RelativeTimeProps extends RefProps<HTMLTimeElement | HTMLSpanElement>, BaseProps {
  /** An ISO 8601 date (`YYYY-MM-DD`) or date and time, local or with an offset. */
  value: string | null | undefined;
  /** Values this many calendar days away or more read as the absolute date. Defaults to 7. */
  fallbackAfterDays?: number | undefined;
  /**
   * How finely an instant within a minute reads: `minute` shows `Now`, then `1 minute ago`;
   * `second` counts live seconds (`5 seconds ago`). Defaults to `minute`.
   */
  precision?: RelativeTimePrecision | undefined;
  /** How the words spell their units: `long` (`5 minutes ago`), `short` or `narrow`. Defaults to `long`. */
  unitStyle?: RelativeTimeUnitStyle | undefined;
  /** The absolute date's style. Defaults to `medium`. */
  dateStyle?: RelativeTimeStyle | undefined;
  /** The absolute time's style, for a date and time. Defaults to `short`. */
  timeStyle?: RelativeTimeStyle | undefined;
  /** The clock the value is read against. Defaults to the provider's, else the current time. */
  getNow?: (() => Date) | undefined;
  /** The IANA time zone days and times are read in. Defaults to the provider's, else the device's. */
  timeZone?: string | undefined;
  /** Shows the absolute date in a tooltip on hover and keyboard focus. Defaults to true. */
  showTooltip?: boolean | undefined;
  /** Upper-cases the first letter, as at the start of a label. Defaults to true. */
  capitalize?: boolean | undefined;
  /** The text shown when the value is missing or unreadable. Without it nothing renders. */
  placeholder?: string | undefined;
}

const hooks = createHooks('relative-time', ['tooltip']);

// The root is a `<time>`, or a `<span>` for the placeholder, so each takes the ref as its own.
/** The placeholder of a missing or unreadable value, or nothing without one. */
function EmptyTime({
  placeholder,
  capitalize,
  className,
  ...rest
}: Pick<RelativeTimeProps, 'placeholder' | 'className'> & {
  capitalize: boolean;
  ref: Ref<HTMLSpanElement> | undefined;
}) {
  const { locale } = useLocale();
  if (!placeholder) return null;
  return (
    <span {...rest} {...hooks.root({ className, data: { empty: true } })}>
      {capitalize ? capitalizeText(placeholder, locale) : placeholder}
    </span>
  );
}

type RelativeTimeTextOptions = Pick<
  RelativeTimeProps,
  | 'fallbackAfterDays'
  | 'precision'
  | 'unitStyle'
  | 'dateStyle'
  | 'timeStyle'
  | 'getNow'
  | 'timeZone'
  | 'capitalize'
>;

interface RelativeTimeReading {
  /** The time against the clock; null without a readable value, on the server and while hydrating. */
  reading: RelativeTimeText | null;
  /** The words to show. */
  words: string | undefined;
}

/** A relative time's words, starting with a capital when asked; an absolute time as written. */
function toShownWords(
  { isRelative, relative }: RelativeTimeText,
  locale: string,
  isCapitalized: boolean,
) {
  return isRelative && isCapitalized ? capitalizeText(relative, locale) : relative;
}

/**
 * The words of a time, kept current on the shared clock, with what they were read from. The server
 * and hydration read the stable absolute text, without the reading; a missing or unreadable value
 * has no words.
 */
export function useRelativeTimeText(
  value: string | null | undefined,
  options: RelativeTimeTextOptions,
): RelativeTimeReading {
  const { locale } = useLocale();
  const { getNow, timeZone, capitalize = true, fallbackAfterDays = 7, ...format } = options;
  const now = useNow(getNow);
  const zone = useTimeZone(timeZone);
  const reading =
    value && now
      ? describeRelativeTime(value, { ...format, now, locale, fallbackAfterDays, timeZone: zone })
      : null;
  useClockTick(reading?.nextChange ?? null, now?.getTime() ?? 0);
  if (reading) return { reading, words: toShownWords(reading, locale, capitalize) };
  const stable = value && !now ? formatStableTime(value, locale, format) : null;
  return { reading, words: stable ?? undefined };
}

/** The live timestamp: the words against `getNow()`, kept current on the shared clock. */
function LiveTime({
  value,
  fallbackAfterDays,
  precision,
  unitStyle,
  dateStyle,
  timeStyle,
  getNow,
  timeZone,
  showTooltip = true,
  capitalize = true,
  placeholder,
  className,
  ref,
  ...rest
}: RelativeTimeProps) {
  const { reading: text, words } = useRelativeTimeText(value, {
    fallbackAfterDays,
    precision,
    unitStyle,
    dateStyle,
    timeStyle,
    getNow,
    timeZone,
    capitalize,
  });
  if (!text || !value) {
    const empty = {
      ...rest,
      placeholder,
      capitalize,
      className,
      ref,
    };
    return <EmptyTime {...empty} />;
  }
  const data = { relation: text.relation, format: text.isRelative ? 'relative' : 'absolute' };
  const timeProps = {
    ...rest,
    ...hooks.root({ className, data }),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the ref accepts each element the root may render, and this branch renders this one.
    ref: ref as Ref<HTMLTimeElement> | undefined,
    dateTime: value,
  };
  // A timestamp already read as the absolute date has nothing to add in a tooltip.
  if (!showTooltip || !text.isRelative) return <time {...timeProps}>{words}</time>;
  return (
    <TimeWithTooltip
      {...timeProps}
      tooltip={text.absolute}
      tooltipClassName={hooks.slotClass('tooltip')}
    >
      {words}
    </TimeWithTooltip>
  );
}

/** The timestamp before the clock may be read: the stable absolute text, without a tooltip. */
function StableTime({
  value,
  dateStyle,
  timeStyle,
  capitalize = true,
  placeholder,
  className,
  ...props
}: RelativeTimeProps) {
  const { locale } = useLocale();
  const { fallbackAfterDays, precision, unitStyle, getNow, timeZone, showTooltip, ref, ...rest } =
    props;
  const text = value ? formatStableTime(value, locale, { dateStyle, timeStyle }) : null;
  if (!text || !value) {
    const empty = {
      ...rest,
      placeholder,
      capitalize,
      className,
      ref,
    };
    return <EmptyTime {...empty} />;
  }
  const data = { format: 'absolute' };
  return (
    <time
      {...rest}
      {...hooks.root({ className, data })}
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the ref accepts each element the root may render, and this branch renders this one.
      ref={ref as Ref<HTMLTimeElement> | undefined}
      dateTime={value}
    >
      {text}
    </time>
  );
}

/**
 * A timestamp read relative to now (`Now`, `5 minutes ago`, `Yesterday`) in a `<time>` element, which
 * updates on one clock shared by every timestamp on the page and shows the absolute date in a
 * tooltip. Past `fallbackAfterDays` it reads as the absolute date. The server and hydration render
 * the stable absolute text instead, then the live words.
 */
export function RelativeTime(props: RelativeTimeProps) {
  return useIsClockReadable() ? <LiveTime {...props} /> : <StableTime {...props} />;
}
