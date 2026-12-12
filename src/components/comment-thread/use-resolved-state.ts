'use client';

import { useControllableState } from '../../core/controllable-state.js';
import { isThenable } from '../../utils/is-thenable.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { usePendingAction } from '../button/button.js';
import type { CommentThreadProps } from './comment-thread.js';

type ResolvedStateOptions = Pick<
  CommentThreadProps,
  'isResolved' | 'defaultResolved' | 'onResolvedChange' | 'onResolvedChangeError'
>;

/** A controlled state follows the host. An uncontrolled state commits only after acceptance. */
export function useResolvedState({
  isResolved,
  defaultResolved = false,
  onResolvedChange,
  onResolvedChangeError,
}: ResolvedStateOptions) {
  const [resolved, setResolved] = useControllableState(isResolved, defaultResolved);
  const [failed, setFailed] = useStateFor(resolved, false);
  const { pending: isPending, run } = usePendingAction({
    isDisabled: !onResolvedChange,
    onError: onResolvedChangeError ?? (() => setFailed(true)),
  });
  const toggle = () =>
    run(() => {
      setFailed(false);
      const next = !resolved;
      const result = onResolvedChange?.(next);
      if (isThenable(result)) return Promise.resolve(result).then(() => setResolved(next));
      setResolved(next);
      return undefined;
    });
  return { resolved, isPending, failed, toggle };
}
