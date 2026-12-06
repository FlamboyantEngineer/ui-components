import { type ReactNode, useMemo } from 'react';

/**
 * A collection's `emptyState` node as the render function a React Aria collection takes, kept the
 * same while the node is, and `undefined` without one so the collection draws nothing.
 */
export function useEmptyStateRender(emptyState: ReactNode): (() => ReactNode) | undefined {
  return useMemo(() => (emptyState === undefined ? undefined : () => emptyState), [emptyState]);
}
