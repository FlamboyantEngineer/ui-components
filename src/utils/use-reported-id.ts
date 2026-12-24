'use client';

import { useId, useLayoutEffect } from 'react';

/** The part's id, `id` or a generated one, reported to its owner while the part is mounted. */
export function useReportedId(
  id: string | undefined,
  report: ((id: string | undefined) => void) | undefined,
): string {
  const generatedId = useId();
  const partId = id ?? generatedId;
  useLayoutEffect(() => {
    report?.(partId);
    return () => report?.(undefined);
  }, [partId, report]);
  return partId;
}
