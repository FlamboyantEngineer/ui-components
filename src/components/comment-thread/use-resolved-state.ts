'use client';

import { useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { isThenable } from '../../utils/is-thenable.js';
import { reportFailure } from './report-failure.js';

interface ResolvedStateOptions {
  isResolved: boolean | undefined;
  defaultResolved: boolean;
  onResolvedChange: ((isResolved: boolean) => CallbackResult) | undefined;
  onResolvedChangeError: ((cause: unknown) => void) | undefined;
}

/**
 * The thread's resolved state, controlled or held here, and the toggle its button presses. A
 * returned promise holds the toggle pending: the state flips once it resolves, stays on a
 * rejection, and presses meanwhile do nothing. A throw or a rejection goes to
 * `onResolvedChangeError`, and is rethrown without it.
 */
export function useResolvedState({
  isResolved,
  defaultResolved,
  onResolvedChange,
  onResolvedChangeError,
}: ResolvedStateOptions) {
  const [own, setOwn] = useState(defaultResolved);
  const [isPending, setPending] = useState(false);
  const resolved = isResolved ?? own;
  const toggle = () => {
    if (isPending || !onResolvedChange) return;
    const next = !resolved;
    let result: CallbackResult;
    try {
      result = onResolvedChange(next);
    } catch (error) {
      reportFailure(error, onResolvedChangeError);
      return;
    }
    if (!isThenable(result)) {
      setOwn(next);
      return;
    }
    setPending(true);
    void Promise.resolve(result).then(
      () => {
        setOwn(next);
        setPending(false);
      },
      // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is handed on to the host's error callback as is.
      (error: unknown) => {
        setPending(false);
        reportFailure(error, onResolvedChangeError);
      },
    );
  };
  return { resolved, isPending, toggle };
}
