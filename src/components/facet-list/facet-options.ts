// Which facet values a facet list shows: matched by the search, selected first, folded past a limit.

import { normalizeMatchText } from '../text-match/match-ranges.js';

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
  /** The search text; the limit does not apply while it is not blank. */
  query: string;
  /** Values listed before the others, in option order; `null` keeps option order. */
  firstValues: readonly string[] | null;
  /** How many options show while folded. */
  limit: number;
  isExpanded: boolean;
}

interface FacetOptions {
  /** The options to draw, in order. */
  shown: readonly FacetListOption[];
  /** How many options matching the search the fold hides. */
  hiddenCount: number;
  /** How many options match the search. */
  matchCount: number;
}

/** The options a facet list draws, and how many matching ones its fold hides. */
export function listFacetOptions({
  options,
  query,
  firstValues,
  limit,
  isExpanded,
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
  const isFolded = !needle && !isExpanded && ordered.length > limit;
  const shown = isFolded ? ordered.slice(0, limit) : ordered;
  return { shown, hiddenCount: ordered.length - shown.length, matchCount: matches.length };
}
