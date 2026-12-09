import type { CallbackResult } from '../../core/props.js';
import { isThenable } from '../../utils/is-thenable.js';

/** Hands a failed host callback to its error callback, or rethrows it without one. */
export function reportFailure(cause: unknown, onError: ((cause: unknown) => void) | undefined) {
  if (!onError) throw cause;
  onError(cause);
}

/** Calls `onDelete` without a confirmation, handing a throw or a rejection to `onError`, else rethrowing it. */
export function deleteAtOnce(
  onDelete: () => CallbackResult,
  onError: ((cause: unknown) => void) | undefined,
) {
  let result: CallbackResult;
  try {
    result = onDelete();
  } catch (error) {
    reportFailure(error, onError);
    return;
  }
  if (!isThenable(result)) return;
  void Promise.resolve(result).catch(
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is handed on to the host's error callback as is.
    (error: unknown) => reportFailure(error, onError),
  );
}
