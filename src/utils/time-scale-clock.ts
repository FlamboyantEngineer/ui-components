// Clock ticks of a time scale: whole local hours, minutes and seconds across a domain shorter than days
// (specs/SCALES.md, UIC-SCALES-2.3 and 2.4).

import { fromDate } from '../primitives/index.js';

/** A sub-day tick step: a unit and how many of it. */
interface ClockPlan {
  unit: 'hour' | 'minute' | 'second';
  step: number;
}

/** The first and last instants of a domain, in epoch milliseconds. */
type TimeSpan = readonly [low: number, high: number];

/** The sub-day steps a domain shorter than a few days may tick at, smallest first. */
const clockPlans: readonly ClockPlan[] = [
  ...[1, 5, 15, 30].map((step) => ({ unit: 'second' as const, step })),
  ...[1, 5, 15, 30].map((step) => ({ unit: 'minute' as const, step })),
  ...[1, 2, 3, 6, 12].map((step) => ({ unit: 'hour' as const, step })),
];

const clockUnitMs = { second: 1000, minute: 60_000, hour: 3_600_000 } as const;

/** A portion of the domain whose local clock has one UTC offset, endpoints inclusive. */
interface ClockSpan {
  start: number;
  end: number;
  offset: number;
}

/** Splits the elapsed-time axis at zone transitions, including repeated and skipped wall times. */
function clockSpans([low, high]: TimeSpan, timeZone: string): ClockSpan[] {
  const offsetAt = (at: number) => fromDate(new Date(at), timeZone).offset;
  const spans: ClockSpan[] = [];
  let start = low;
  let offset = offsetAt(start);
  // IANA zone transitions are more than a day apart. When the offset changes inside a day,
  // locate its first changed millisecond, so even a partial-hour change lands on the local grid.
  const day = 24 * clockUnitMs.hour;
  for (let at = low; at < high; at += day) {
    const end = Math.min(at + day, high);
    const next = offsetAt(end);
    if (next === offset) continue;
    let left = at + 1;
    let right = end;
    while (left < right) {
      const middle = left + Math.floor((right - left) / 2);
      if (offsetAt(middle) === offset) left = middle + 1;
      else right = middle;
    }
    spans.push({ start, end: left - 1, offset });
    start = left;
    offset = next;
  }
  spans.push({ start, end: high, offset });
  return spans;
}

/** Whole local clock boundaries, stopping before allocation when the plan exceeds its budget. */
function clockTicks(spans: readonly ClockSpan[], plan: ClockPlan, budget: number) {
  const step = clockUnitMs[plan.unit] * plan.step;
  const instants: number[] = [];
  for (const { start, end, offset } of spans) {
    const first = Math.ceil((start + offset) / step) * step - offset;
    const count = Math.floor((end - first) / step) + 1;
    if (instants.length + count > budget) return undefined;
    for (let at = first; at <= end; at += step) instants.push(at);
  }
  return { unit: plan.unit, instants };
}

/** Clock ticks; `thinned` when no clock step fitted and every few of the coarsest were kept. */
export interface ClockTicks {
  unit: ClockPlan['unit'];
  instants: number[];
  thinned?: true;
}

/**
 * Explicit clock ticks, or the finest clock plan fitting a short date-time domain. When none fits
 * unthinned, the coarsest is thinned and marked, so the caller tries whole days first.
 */
export function findClockTicks(
  span: TimeSpan,
  {
    unit,
    most,
    hasClock,
    countDays,
  }: { unit?: string | undefined; most: number; hasClock: boolean; countDays: () => number },
  timeZone: string,
): ClockTicks | undefined {
  if (unit === 'hour' || unit === 'minute' || unit === 'second')
    return clockTicks(clockSpans(span, timeZone), { unit, step: 1 }, Infinity);
  if (unit || !hasClock || countDays() >= 3) return undefined;
  const spans = clockSpans(span, timeZone);
  let coarsest: ClockTicks | undefined;
  for (const plan of clockPlans) {
    const ticks = clockTicks(spans, plan, Math.max(most, 1000));
    if (!ticks || ticks.instants.length === 0) continue;
    if (ticks.instants.length <= most) return ticks;
    coarsest = ticks;
  }
  // No step puts between one and `count` ticks inside the domain: thin the coarsest that has some.
  // A domain inside one second holds no whole one: it ticks at its start.
  if (!coarsest) return { unit: 'second', instants: [span[0]] };
  const every = Math.ceil(coarsest.instants.length / most);
  return {
    unit: coarsest.unit,
    instants: coarsest.instants.filter((_, index) => index % every === 0),
    thinned: true,
  };
}
