'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { toErrorMessage } from '../../utils/to-error-message.js';

interface TreeRenameRequest {
  pending: boolean;
  error: string | null;
  reset: () => void;
  // oxlint-disable-next-line quality/no-unknown-returns -- the host's rename runs here; a returned promise is awaited and its value unread
  run: (action: () => unknown, onSuccess: () => void) => void;
}

/** An inline rename's pending/error feedback, scoped to the editing session that submitted it. */
export function useTreeRenameRequest(onInterrupt: () => void): TreeRenameRequest {
  const strings = useText(commonStrings, contentStrings);
  const token = useRef<symbol | null>(null);
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  useLayoutEffect(
    () => () => {
      // Activity hides the tree without discarding its state. Retire a pending edit
      // with its token so a late result cannot lock or close the next editor.
      if (token.current === null) return;
      token.current = null;
      setPending(false);
      onInterrupt();
    },
    [onInterrupt],
  );
  return useMemo(
    () => ({
      pending,
      error: errorMessage,
      reset() {
        token.current = null;
        setPending(false);
        setErrorMessage(null);
      },
      // oxlint-disable-next-line quality/no-unknown-returns -- the host's rename runs here; a returned promise is awaited and its value unread
      run(action: () => unknown, onSuccess: () => void) {
        if (token.current !== null) return;
        const request = Symbol();
        token.current = request;
        setErrorMessage(null);
        // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
        const settle = (failure?: unknown) => {
          if (token.current !== request) return;
          token.current = null;
          setPending(false);
          if (failure !== undefined) setErrorMessage(toErrorMessage(failure, strings.actionFailed));
          else onSuccess();
        };
        try {
          const result = action();
          if (
            result !== null &&
            typeof result === 'object' &&
            'then' in result &&
            typeof result.then === 'function'
          ) {
            setPending(true);
            Promise.resolve(result).then(
              () => settle(),
              // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
              (error: unknown) => settle(error ?? new Error(strings.actionFailed)),
            );
          } else settle();
        } catch (error) {
          settle(error ?? new Error(strings.actionFailed));
        }
      },
    }),
    [pending, errorMessage, strings.actionFailed],
  );
}
