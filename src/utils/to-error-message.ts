/** An error's nonempty message, or the caller's fallback for other rejection values. */
export function toErrorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}
