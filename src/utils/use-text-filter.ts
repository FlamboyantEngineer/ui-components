'use client';

import { useMemo } from 'react';
import { useFilter } from '../primitives/index.js';
import { foldText } from './fold-text.js';

type TextTest = (text: string, query: string) => boolean;

/** How a picker's search compares text: whether a text starts with or contains what was typed. */
export interface TextFilter {
  startsWith: TextTest;
  contains: TextTest;
}

/**
 * The search of the pickers, ignoring case and accents in every locale. React Aria's filter compares
 * by the locale's alphabet, where a Turkish `i` is no `I` and a German `ü` no `u`; the folded texts
 * find those, and the alphabet what folding keeps apart (hiragana and katakana, wide letters). The
 * functions stay the same while the locale does.
 */
export function useTextFilter(): TextFilter {
  const { startsWith, contains } = useFilter({ sensitivity: 'base' });
  return useMemo(
    () => ({
      startsWith: (text, query) =>
        foldText(text).startsWith(foldText(query)) || startsWith(text, query),
      contains: (text, query) => foldText(text).includes(foldText(query)) || contains(text, query),
    }),
    [startsWith, contains],
  );
}
