/** An error's nonempty message, or the caller's fallback for other rejection values. */
export function toErrorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

/** A rejection or thrown value as an error: itself, or one with its text as the message. */
export function toError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause));
}
