'use client';

// One timer for all live timestamps. Cancelling a row just removes its subscription.
// If it held the earliest deadline, the timer may check once before the next row is due.

import { useEffect, useReducer, useRef } from 'react';

interface Subscription {
  at: number;
  wake: () => void;
}

const subscriptions = new Map<() => void, Subscription>();
let timer: ReturnType<typeof setTimeout> | undefined;
let timerAt = Infinity;

/**
 * The longest single wait. A timeout stands still while the device sleeps and ignores a clock moved
 * forward, so the clock is read again at least once a minute.
 */
const longestWait = 60_000;

function schedule(at: number): void {
  const next = at === Infinity ? at : Math.min(at, Date.now() + longestWait);
  if (next === timerAt) return;
  clearTimeout(timer);
  timerAt = next;
  timer = next === Infinity ? undefined : setTimeout(fire, Math.max(next - Date.now(), 0));
}

/** How much sooner than its deadline a timer may find itself before the device's clock was set back. */
const clockTolerance = 1000;

function fire(): void {
  const now = Date.now();
  // The timer waited as long as it was told, so an earlier clock was set back meanwhile: every
  // deadline was read from the wrong one, and each owner reads the time again.
  const isSetBack = now < timerAt - clockTolerance;
  timer = undefined;
  timerAt = Infinity;
  let next = Infinity;
  const due: Subscription[] = [];
  for (const subscription of subscriptions.values()) {
    if (isSetBack || subscription.at <= now) due.push(subscription);
    else next = Math.min(next, subscription.at);
  }
  for (const subscription of due) {
    const { wake } = subscription;
    // An earlier callback may have cancelled or replaced this subscription.
    if (subscriptions.get(wake) !== subscription) continue;
    subscriptions.delete(wake);
    wake();
  }
  if (subscriptions.size === 0) schedule(Infinity);
  else if (next < timerAt) schedule(next);
}

/** Wakes `wake` once at `at` (epoch milliseconds); the returned function cancels it. */
export function subscribeClock(at: number, wake: () => void): () => void {
  const subscription = { at, wake };
  subscriptions.set(wake, subscription);
  if (at < timerAt) schedule(at);
  return () => {
    if (subscriptions.get(wake) !== subscription) return;
    subscriptions.delete(wake);
    if (subscriptions.size === 0) schedule(Infinity);
  };
}

/** How long to wait before looking again at a clock that has not moved, in milliseconds. */
const stillClockDelay = 30_000;

/**
 * Renders the calling component again `delay` milliseconds from now, on the shared clock. `now` is
 * the time the caller read its words against: a wake that finds it where the previous wake left it
 * means a clock that stands still or moves in steps, so the next wake waits half a minute at least
 * instead of following the words' own delay, which may be a millisecond.
 */
export function useClockTick(delay: number | null, now: number): void {
  const [tick, wake] = useReducer((count: number) => count + 1, 0);
  const scheduled = useRef<{ tick: number; now: number } | null>(null);
  useEffect(() => {
    const previous = scheduled.current;
    scheduled.current = { tick, now };
    if (delay === null) return undefined;
    const isStill = previous !== null && previous.tick !== tick && previous.now === now;
    return subscribeClock(Date.now() + (isStill ? Math.max(delay, stillClockDelay) : delay), wake);
  }, [delay, tick, now]);
}
