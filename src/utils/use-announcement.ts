'use client';

import { useCallback, useState } from 'react';
import { REANNOUNCE_MARK } from './reannounce.js';

/**
 * The text of a live region and the function that sets it. Every other text carries an invisible
 * mark, so the same words set twice in a row still change the region and are read again.
 */
export function useAnnouncement(): [string, (text: string) => void] {
  const [announced, setAnnounced] = useState({ text: '', isMarked: true });
  const announce = useCallback(
    (text: string) => setAnnounced((previous) => ({ text, isMarked: !previous.isMarked })),
    [],
  );
  const { text, isMarked } = announced;
  return [text && isMarked ? text + REANNOUNCE_MARK : text, announce];
}
