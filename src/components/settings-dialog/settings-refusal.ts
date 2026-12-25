'use client';

// A save-mode dialog's refused Save, shown on the page of the section it names
// (specs/SETTINGS-DIALOG.md, UIC-SETTINGS-DIALOG-4.3).

import { createContext, type RefObject, useContext, useLayoutEffect, useState } from 'react';
import type { Key } from '../../core/props.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { useLatest } from '../../utils/use-latest.js';
import { isSettingsError, type SettingsError } from './settings-error.js';

/** What a refused Save says, and the section it says it about. */
type SettingsRefusal = Pick<SettingsError, 'section' | 'message'>;

/** The refusal the dialog's view shows, until the reader changes a setting or the dialog closes. */
export const SettingsRefusalContext = createContext<SettingsRefusal | null>(null);

interface RefusalOptions {
  isOpen: boolean;
  /** Names the dialog's current opening. */
  opening: object;
  /** Whether a page opens for the section, to show the message on. */
  hasPage: (section: Key) => boolean;
}

/** The dialog's refusal: set by a refused Save, cleared by a change and whenever it is closed. */
export function useSettingsRefusal({ isOpen, opening, hasPage }: RefusalOptions) {
  const [refusal, setRefusal] = useState<SettingsRefusal | null>(null);
  const latest = useLatest({ opening, hasPage });
  // A closed dialog keeps no refusal for its next opening, also when the host closed it.
  if (!isOpen && refusal !== null) setRefusal(null);
  return {
    refusal,
    clear: () => setRefusal(null),
    /**
     * Runs a Save: a refusal is kept to show, or dropped once the opening that sent it is over;
     * any other failure, or a refusal no page can show, goes on to the footer.
     */
    save: async (run: () => Promise<void>) => {
      const sentBy = latest.current.opening;
      // The last message leaves first, so the same one is news when it comes again.
      setRefusal(null);
      try {
        await run();
      } catch (error) {
        if (!isSettingsError(error)) throw error;
        const now = latest.current;
        if (now.opening !== sentBy) return;
        if (!now.hasPage(error.section)) throw error;
        setRefusal({ section: error.section, message: error.message });
      }
    },
  };
}

interface RefusalNavigation {
  open: (key: Key) => void;
  setQuery: (query: string) => void;
  /** The heading of the page shown. */
  titleRef: RefObject<HTMLElement | null>;
}

/**
 * Opens the refused section's page, out of any search, each time a Save is refused, and focuses its
 * heading.
 */
export function useRefusalNavigation({ open, setQuery, titleRef }: RefusalNavigation) {
  const refusal = useContext(SettingsRefusalContext);
  const latest = useLatest({ open, setQuery });
  useLayoutEffect(() => {
    if (!refusal) return;
    latest.current.setQuery('');
    latest.current.open(refusal.section);
    // The page, with a heading of its own, is drawn once this update commits.
    getOwnerWindow(titleRef.current).requestAnimationFrame(() => titleRef.current?.focus());
  }, [refusal, latest, titleRef]);
}
