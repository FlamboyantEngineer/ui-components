// Which facet values a facet list shows: matched by the search, selected first, folded past a limit
// and revealed a page at a time.

import { normalizeMatchText } from '../text-match/match-ranges.js';

/**
 * How many more options each "show more" reveals, and how many matches a query shows at first: a
 * tick redraws every shown checkbox, so the list never shows thousands at once.
 */
export const facetPageSize = 100;

/** One value of a facet. */
export interface FacetListOption {
  /** The stored value. */
  value: string;
  /** The visible text, matched by the search. */
  label: string;
  /** How many records hold the value; absent shows no count. */
  count?: number | undefined;
  isDisabled?: boolean | undefined;
}

interface FacetOptionsQuery {
  options: readonly FacetListOption[];
  /** The search text; while it is not blank, a page of matches shows instead of `limit`. */
  query: string;
  /** Values listed before the others, in option order; `null` keeps option order. */
  firstValues: readonly string[] | null;
  /** How many options show while folded. */
  limit: number;
  /** How many pages of `facetPageSize` more options the reader revealed. */
  pages: number;
}

interface FacetOptions {
  /** The options to draw, in order. */
  shown: readonly FacetListOption[];
  /** How many options matching the search the fold hides. */
  hiddenCount: number;
  /** How many of them the next "show more" reveals. */
  nextCount: number;
  /** How many options match the search. */
  matchCount: number;
}

/** The options a facet list draws, and how many matching ones its fold hides. */
export function listFacetOptions({
  options,
  query,
  firstValues,
  limit,
  pages,
}: FacetOptionsQuery): FacetOptions {
  const needle = normalizeMatchText(query.trim());
  const matches = needle
    ? options.filter((option) => normalizeMatchText(option.label).includes(needle))
    : options;
  let ordered = matches;
  if (firstValues?.length) {
    const first = new Set(firstValues);
    const selected: FacetListOption[] = [];
    const others: FacetListOption[] = [];
    for (const option of matches) {
      (first.has(option.value) ? selected : others).push(option);
    }
    ordered = selected.concat(others);
  }
  const shownCount = (needle ? facetPageSize : limit) + pages * facetPageSize;
  const shown = ordered.length > shownCount ? ordered.slice(0, shownCount) : ordered;
  const hiddenCount = ordered.length - shown.length;
  return {
    shown,
    hiddenCount,
    nextCount: Math.min(hiddenCount, facetPageSize),
    matchCount: matches.length,
  };
}
