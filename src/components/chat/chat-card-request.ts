'use client';

import { useLayoutEffect, useRef } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { isThenable } from '../../utils/is-thenable.js';
import { useRetainedState } from '../../utils/use-retained-state.js';

/** Why a request failed: what its callback threw, or its promise rejected with. */
interface CardFailure<Kind> {
  kind: Kind;
  reason: unknown;
}

/** One request; the object's identity tells it from an earlier or later one. */
interface CardRequest<Kind> {
  scope: string;
  kind: Kind;
  /** Set once the request failed; until then its promise has not settled. */
  failure?: CardFailure<Kind>;
}

interface CardRequests<Kind> {
  /** The request whose promise has not settled. */
  running: Kind | null;
  /** The last request's failure, until the next one. */
  failure: CardFailure<Kind> | null;
  /**
   * Sends a request through `action`, unless one is running, and returns its result. A failure
   * also reaches the caller: a throw is thrown on, and a rejection stays in the returned promise.
   */
  run: (kind: Kind, action: () => CallbackResult) => CallbackResult;
}

/**
 * The requests a waiting card sends its host, one at a time, retained under `stateKey` while a
 * virtualized transcript has the card unmounted. They belong to `scope`, the card's identity while
 * it waits: a card that changes identity or stops waiting starts over, so a request sent for one
 * card never marks, fails or blocks another, nor the same card waiting again. The caller resets
 * `stateKey` once the card stops waiting. A callback that returns no promise leaves no trace
 * unless it throws.
 */
export function useCardRequest<Kind extends string>(
  stateKey: string,
  scope: string | undefined,
): CardRequests<Kind> {
  const [stored, setStored] = useRetainedState<CardRequest<Kind> | null>(
    scope === undefined ? undefined : stateKey,
    null,
  );
  // The request in flight, which refuses a second one before the first renders.
  const inFlight = useRef<CardRequest<Kind> | null>(null);
  useLayoutEffect(() => {
    inFlight.current = null;
  }, [scope]);
  const current = stored?.scope === scope ? stored : null;
  // Only a request held outside a chat outlives its scope: a retained one leaves with its key.
  if (stored && !current) setStored(null);
  const isRunning = current !== null && !current.failure;
  const run = (kind: Kind, action: () => CallbackResult): CallbackResult => {
    if (scope === undefined || isRunning || inFlight.current) return undefined;
    const request: CardRequest<Kind> = { scope, kind };
    let result: CallbackResult;
    try {
      result = action();
    } catch (error) {
      setStored({ ...request, failure: { kind, reason: error } });
      throw error;
    }
    if (!isThenable(result)) {
      setStored(null);
      return result;
    }
    inFlight.current = request;
    setStored(request);
    const settle = (next: CardRequest<Kind> | null) => {
      if (inFlight.current === request) inFlight.current = null;
      setStored((last) => (last === request ? next : last));
    };
    result.then(
      () => settle(null),
      // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; the card reads it into a message.
      (error: unknown) => settle({ ...request, failure: { kind, reason: error } }),
    );
    return result;
  };
  return { running: isRunning ? current.kind : null, failure: current?.failure ?? null, run };
}
