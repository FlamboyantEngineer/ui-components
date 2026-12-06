/** The build mode a bundler writes in, or Node's environment; absent in an unbundled browser. */
declare const process: { env: { NODE_ENV?: string | undefined } };

const warned = new Set<string>();

/**
 * Whether the code runs in a development build: one whose `process.env.NODE_ENV` (as a bundler
 * replaces it, or Node's) is not `production`. Without either, as unbundled in a browser, it is not.
 */
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/**
 * Warns a developer of a misuse the library corrected, once per message, in development builds
 * only; production builds stay silent.
 */
export function warnInDevelopment(message: string): void {
  if (!isDevelopment() || warned.has(message)) return;
  warned.add(message);
  // oxlint-disable-next-line eslint/no-console -- the development warning is this function's purpose; production builds return above.
  console.warn(`[ui-components] ${message}`);
}
