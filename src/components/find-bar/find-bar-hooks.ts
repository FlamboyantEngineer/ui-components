'use client';

import { createContext } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';

/** The find bar's hooks, which its parts share. */
export const findBarHooks = createHooks('find-bar', [
  'query',
  'navigation',
  'status',
  'previous',
  'next',
  'options',
  'replace-group',
  'replacement',
  'replace',
  'replace-all',
  'close',
]);

/**
 * Whether a find bar is its own search landmark; false inside a component that is the landmark
 * itself, such as a search pane.
 */
export const FindBarLandmarkContext = createContext(true);

/** A search landmark's role, name (the caller's labelling, else `fallback`) and description. */
export function searchLandmark(labelling: AriaLabellingProps, fallback: string) {
  const labelledBy = labelling['aria-labelledby'];
  return {
    role: 'search',
    'aria-label': labelling['aria-label'] ?? (labelledBy ? undefined : fallback),
    'aria-labelledby': labelledBy,
    'aria-describedby': labelling['aria-describedby'],
    'aria-details': labelling['aria-details'],
  } as const;
}
