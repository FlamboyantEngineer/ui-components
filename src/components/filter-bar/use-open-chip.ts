'use client';

import { useState } from 'react';
import { assignOccurrenceKeys } from '../../utils/stable-keys.js';
import type { FilterCondition } from './filter-model.js';

/** The condition whose chip has the key, and how many conditions its field has. */
function findOpen(value: readonly FilterCondition[], openKey: string) {
  const open = assignOccurrenceKeys(value, (entry) => entry.field).find(
    ({ key }) => key === openKey,
  )?.value;
  return open && { open, count: value.filter((entry) => entry.field === open.field).length };
}

function isSameCondition(left: FilterCondition, right: FilterCondition): boolean {
  return (
    left.operator === right.operator && JSON.stringify(left.value) === JSON.stringify(right.value)
  );
}

/** Whether the chip open while the list was `before` is gone from `after`. */
function isGone(
  before: readonly FilterCondition[],
  after: readonly FilterCondition[],
  openKey: string,
): boolean {
  const next = findOpen(after, openKey);
  if (!next) return true;
  const last = findOpen(before, openKey);
  // Another condition took the key as the host removed or inserted one; an edit keeps their number.
  return last !== undefined && next.count !== last.count && !isSameCondition(last.open, next.open);
}

/**
 * The key of the chip whose editor is open. Once the chip's condition left the list its editor is
 * closed for good, also when the field's next condition moves into its place.
 */
export function useOpenChip(value: readonly FilterCondition[]) {
  const [open, setOpen] = useState<{ key: string; seen: readonly FilterCondition[] } | null>(null);
  const isClosing = open !== null && isGone(open.seen, value, open.key);
  if (isClosing) setOpen(null);
  else if (open && open.seen !== value) setOpen({ key: open.key, seen: value });
  return {
    openKey: isClosing ? null : (open?.key ?? null),
    setOpenKey: (key: string | null) => setOpen(key === null ? null : { key, seen: value }),
  };
}
