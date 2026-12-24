'use client';

import { useIsClient } from './use-is-client.js';

/** The rows a collection that virtualizes draws on the server by default. */
const SERVER_ROW_COUNT = 20;

/**
 * How many rows a collection that virtualizes draws in flow on the server and while hydrating,
 * where no viewport is known and a virtualizer would draw none: `given`, or 20. Undefined on the
 * client, where it virtualizes, and for a collection that draws every row.
 */
export function useServerLimit(virtualizes: boolean, given?: number): number | undefined {
  const isClient = useIsClient();
  return virtualizes && !isClient ? (given ?? SERVER_ROW_COUNT) : undefined;
}
