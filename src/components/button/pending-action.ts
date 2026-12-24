import { isThenable } from '../../utils/is-thenable.js';

// oxlint-disable-next-line quality/no-unknown-returns -- a press action may return anything; a returned promise is awaited for the pending state and its value unread
export type PendingAction = (() => unknown) | undefined;

/**
 * Runs `action` unless `blocked`, keeping `setPending(true)` until it settles. Resolves to whether the
 * action ran. A rejection reaches `onError`, or is rethrown.
 */
export async function runPendingAction(options: {
  blocked: boolean;
  setPending: (pending: boolean) => void;
  action?: PendingAction;
  onError?: ((cause: unknown) => void) | undefined;
}): Promise<boolean> {
  if (options.blocked) return false;
  options.setPending(true);
  try {
    await options.action?.();
    return true;
  } catch (error) {
    if (options.onError) {
      options.onError(error);
      return false;
    }
    throw error;
  } finally {
    options.setPending(false);
  }
}

/**
 * Starts `action` at once, pending from then until a promise it returns settles; an action that
 * returns none is never pending. What it throws or rejects with reaches `onError`, or is rethrown.
 */
export function startPendingAction({
  action,
  setPending,
  onError,
}: {
  action: PendingAction;
  setPending: (pending: boolean) => void;
  onError: ((cause: unknown) => void) | undefined;
}): void {
  let result;
  try {
    result = action?.();
  } catch (error) {
    if (!onError) throw error;
    onError(error);
    return;
  }
  if (isThenable(result))
    void runPendingAction({ blocked: false, setPending, action: () => result, onError });
}
