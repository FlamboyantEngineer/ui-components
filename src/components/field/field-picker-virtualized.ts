'use client';

import { useOpenListVirtualization } from '../../utils/use-open-list-virtualization.js';

/**
 * Whether a picker list renders only the options in view: as `virtualized` says, else when it opens
 * with more than 100 options. The choice holds while the list is open, so neither filtering nor
 * options that arrive swap the list under the reader.
 */
export function usePickerVirtualized(
  virtualized: boolean | undefined,
  list: {
    count: number;
    /** The list shows. Defaults to `true`, for a list that mounts as it opens. */
    isOpen?: boolean | undefined;
    /** The list loads further pages. */
    isPaged?: boolean | undefined;
  },
): boolean {
  const { count, isOpen = true, isPaged } = list;
  const isLong = useOpenListVirtualization(count, { view: isOpen ? 'open' : null, isPaged });
  return virtualized ?? isLong;
}
