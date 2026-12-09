'use client';

import { useCallback, useState } from 'react';

/** What a hook holds before its setter runs for the current owner. */
const unset: unique symbol = Symbol('unset');

interface OwnedState<T> {
  owner: unknown;
  value: T | typeof unset;
  /** An earlier stay under the same owner has a different lifetime. */
  lifetime: object;
}

/**
 * State that belongs to `owner`, such as the comparison a view draws: the value last set while
 * `owner` stays the same object, and `initial` again once it is a different one. Each change of owner
 * forgets the value, even one the setter never ran for, so returning to an earlier owner starts from
 * `initial` too. The setter stays the same function while `owner` does and expires when it changes.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- any value serves as the identity whose change resets the state.
export function useStateFor<T>(owner: unknown, initial: T): [T, (value: T) => void] {
  const [state, setState] = useState<OwnedState<T>>(() => ({
    owner,
    value: unset,
    lifetime: {},
  }));
  // Like a Map key, NaN identifies itself and both signs of zero identify one owner.
  const isCurrent = state.owner === owner || Object.is(state.owner, owner);
  const current: OwnedState<T> = isCurrent ? state : { owner, value: unset, lifetime: {} };
  if (!isCurrent) setState(current);
  const { value, lifetime } = current;
  const set = useCallback(
    (next: T) => {
      setState((previous) =>
        previous.lifetime === lifetime ? { ...previous, value: next } : previous,
      );
    },
    [lifetime],
  );
  return [value === unset ? initial : value, set];
}
