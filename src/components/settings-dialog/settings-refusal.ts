'use client';

// A save-mode dialog's refused Save, shown on the page of the section it names
// (specs/SETTINGS-DIALOG.md, UIC-SETTINGS-DIALOG-4.3).

import { createContext, useContext, useLayoutEffect, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useLatest } from '../../utils/use-latest.js';
import { isSettingsError, type SettingsError } from './settings-error.js';

/** The refusal the dialog's view shows, until the reader changes a setting or the dialog closes. */
export const SettingsRefusalContext = createContext<SettingsError | null>(null);

/** The dialog's refusal: set by a refused Save, cleared by a change and whenever it is closed. */
export function useSettingsRefusal(isOpen: boolean) {
  const [refusal, setRefusal] = useState<SettingsError | null>(null);
  // A closed dialog keeps no refusal for its next opening, also when the host closed it.
  if (!isOpen && refusal !== null) setRefusal(null);
  return {
    refusal,
    clear: () => setRefusal(null),
    /** Runs a Save: a refusal is kept to show, any other failure goes on to the footer. */
    save: async (run: () => Promise<void>) => {
      try {
        await run();
      } catch (error) {
        if (!isSettingsError(error)) throw error;
        setRefusal(error);
      }
    },
  };
}

/** The view's refusal, whose section opens, out of any search, each time a Save is refused. */
export function useRefusalNavigation(open: (key: Key) => void, setQuery: (query: string) => void) {
  const refusal = useContext(SettingsRefusalContext);
  const latest = useLatest({ open, setQuery });
  useLayoutEffect(() => {
    if (!refusal) return;
    latest.current.setQuery('');
    latest.current.open(refusal.section);
  }, [refusal, latest]);
  return refusal;
}
