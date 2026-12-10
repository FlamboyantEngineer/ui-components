'use client';

import { createContext, use, useCallback, useLayoutEffect, useRef, useState } from 'react';

/** One value the field's markers can put back, as its menu offers it. */
export interface FieldRestoreEntry {
  /** Stable while the marker stays. */
  key: string;
  /** What the entry restores; the menu names it `Restore <label>`. */
  label: string;
  isDisabled: boolean;
  onRestore: () => void;
}

type RegisterRestoreEntry = (entry: FieldRestoreEntry) => () => void;

/** How a previous-value marker inside a field offers its restore to the field menu. */
export const FieldRestoreEntriesContext = createContext<RegisterRestoreEntry | null>(null);

/** The field's side: the entries its markers offer, in the order they mounted. */
export function useFieldRestoreEntries() {
  const [entries, setEntries] = useState<readonly FieldRestoreEntry[]>([]);
  const register = useCallback<RegisterRestoreEntry>((entry) => {
    setEntries((current) =>
      current.some(({ key }) => key === entry.key)
        ? current.map((held) => (held.key === entry.key ? entry : held))
        : [...current, entry],
    );
    return () => setEntries((current) => current.filter(({ key }) => key !== entry.key));
  }, []);
  return { entries, register };
}

/**
 * The marker's side: offers `onRestore` to the field menu while the marker has a label to name it
 * by. The latest `onRestore` runs, so a new function each render does not register again.
 */
export function useOfferRestoreEntry(
  key: string,
  {
    label,
    isDisabled,
    onRestore,
  }: { label: string; isDisabled: boolean; onRestore: (() => void) | undefined },
) {
  const register = use(FieldRestoreEntriesContext);
  const latest = useRef(onRestore);
  useLayoutEffect(() => {
    latest.current = onRestore;
  });
  const canRestore = onRestore !== undefined;
  useLayoutEffect(() => {
    if (!register || !canRestore || !label) return undefined;
    return register({ key, label, isDisabled, onRestore: () => latest.current?.() });
  }, [register, key, label, isDisabled, canRestore]);
}
