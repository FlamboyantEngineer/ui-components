'use client';

import {
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useControllableState, useControlledHandover } from '../../core/controllable-state.js';
import { useLatest } from '../../utils/use-latest.js';
import { wrapIndex } from '../../utils/wrap-index.js';
import {
  createPageRanges,
  findMatchFrom,
  findTextMatches,
  type PdfMatch,
  type PdfMatchRange,
  type PdfSearchOptions,
} from './pdf-search.js';
import type { LoadedPdf, PdfLifetime } from './use-pdf-document.js';
import { usePdfPageTexts } from './use-pdf-page-texts.js';
import type { PdfPagesController } from './use-pdf-pages.js';

interface UsePdfSearchOptions {
  loaded: Pick<LoadedPdf, 'pages' | 'getTextContent'> | null;
  /** The document's lifetime, which its extracted text lasts for. */
  lifetime: PdfLifetime;
  isDocumentError?: boolean;
  pages: Pick<PdfPagesController, 'currentPage' | 'nearPages' | 'scrollToPage'>;
  /** The caller's query; `undefined` keeps the query in the viewer. */
  searchQuery?: string | undefined;
  onSearchQueryChange?: ((query: string) => void) | undefined;
  /** The caller's current match, taken modulo the number of matches; `undefined` keeps it in the viewer. */
  matchIndex?: number | undefined;
  /** Changes to reveal the current match again, including an unchanged controlled index. */
  matchRevealRequest?: number | undefined;
  onMatchIndexChange?: ((index: number) => void) | undefined;
  /** The caller's find options; `undefined` keeps them in the viewer. */
  searchOptions?: PdfSearchOptions | undefined;
  onSearchOptionsChange?: ((options: PdfSearchOptions) => void) | undefined;
  /** The caller's find controls, the only reader of `results`: without them none are built. */
  renderSearch?: ((search: PdfSearchControls) => ReactNode) | undefined;
}

/** One ordered result, with offsets into its page's source text. */
export interface PdfSearchResult {
  readonly pageIndex: number;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** What find controls read and do: the query, the result count and stepping through matches. */
export interface PdfSearchControls {
  query: string;
  setQuery: (query: string) => void;
  /** The find options in effect, each one set. */
  options: Required<PdfSearchOptions>;
  setOptions: (options: PdfSearchOptions) => void;
  /** A query is waiting for the document or its text. */
  isPending: boolean;
  /** Text extraction state; errors never masquerade as a successful empty search. */
  status: 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';
  /** Ordered results with their page's text; built only for controls drawn by `renderSearch`. */
  results: readonly PdfSearchResult[];
  /** Activates an index in the complete result set, wrapping it. */
  selectResult: (index: number) => void;
  total: number;
  /** The current match, zero-based. */
  current: number;
  findNext: () => void;
  findPrevious: () => void;
}

export interface PdfSearchState {
  /** What find controls read and do, the caller's or the viewer's own. */
  controls: PdfSearchControls;
  /** A page's match ranges, the same array while they have not changed. */
  getPageRanges: (pageIndex: number) => readonly PdfMatchRange[];
  /** Changes whenever the current match should be brought into view. */
  revealKey: number;
}

/** The viewer's own current match: reset to a new query's first match, moved by each step. */
interface OwnSelection {
  matches: readonly PdfMatch[];
  index: number;
  /** Counts resets and steps, so a step that lands on the same match still reveals it. */
  moves: number;
}

const noOptions: PdfSearchOptions = {};
const noResults: readonly PdfSearchResult[] = [];

/** Every find option, with its default where it is not set. */
function resolveSearchOptions(options: PdfSearchOptions): Required<PdfSearchOptions> {
  return {
    highlightAll: options.highlightAll ?? true,
    matchCase: options.matchCase ?? false,
    ignoreAccents: options.ignoreAccents ?? false,
    wholeWords: options.wholeWords ?? false,
  };
}

/** Both signs of zero name the same counter, as do repeated unreadable values. */
function sameCounter(left: number, right: number): boolean {
  return left === right || Object.is(left, right);
}

/** A key that changes whenever the matches change or the current match is moved. */
function useRevealKey(matches: readonly PdfMatch[], move: number, request = 0): number {
  const [reveal, setReveal] = useState({ matches, move, request, key: 0 });
  if (
    reveal.matches !== matches ||
    !sameCounter(reveal.move, move) ||
    !sameCounter(reveal.request, request)
  ) {
    setReveal({ matches, move, request, key: reveal.key + 1 });
  }
  return reveal.key;
}

/** The current match, kept by the viewer or by the caller, and the steps that move it. */
function useCurrentMatch(options: UsePdfSearchOptions, matches: readonly PdfMatch[]) {
  const { matchIndex, onMatchIndexChange, pages } = options;
  const [own, setOwn] = useState<OwnSelection>({ matches, index: 0, moves: 0 });
  if (own.matches !== matches) {
    setOwn({ matches, index: findMatchFrom(matches, pages.currentPage), moves: own.moves + 1 });
  }
  const total = matches.length;
  useControlledHandover(matchIndex, (update) =>
    setOwn((last) => ({ ...last, index: wrapIndex(update(last.index), total) })),
  );
  const isControlled = matchIndex !== undefined;
  const current = isControlled ? wrapIndex(matchIndex, total) : own.index;
  const revealKey = useRevealKey(
    matches,
    isControlled ? matchIndex : own.moves,
    options.matchRevealRequest,
  );

  // A new query starts at its first match on or after the current page, also for the caller.
  const latest = useLatest(options);
  const startedRef = useRef<readonly PdfMatch[] | null>(null);
  useEffect(() => {
    // Shown again after being hidden, the viewer keeps the match the reader is on.
    if (startedRef.current === matches) return;
    startedRef.current = matches;
    const { pages: latestPages, onMatchIndexChange: report } = latest.current;
    if (matches.length > 0) report?.(findMatchFrom(matches, latestPages.currentPage));
  }, [matches, latest]);

  const selectResult = (index: number) => {
    if (total === 0) return;
    const next = wrapIndex(index, total);
    if (!isControlled)
      setOwn((previous) => ({ ...previous, index: next, moves: previous.moves + 1 }));
    onMatchIndexChange?.(next);
  };
  return { current, revealKey, selectResult };
}

/** The find options, kept by the viewer or by the caller. */
function useSearchOptions({ searchOptions, onSearchOptionsChange }: UsePdfSearchOptions) {
  const [current, setOptions] = useControllableState(
    searchOptions,
    noOptions,
    onSearchOptionsChange,
  );
  const resolved = resolveSearchOptions(current);
  const { highlightAll, matchCase, ignoreAccents, wholeWords } = resolved;
  const options = useMemo(
    () => ({ highlightAll, matchCase, ignoreAccents, wholeWords }),
    [highlightAll, matchCase, ignoreAccents, wholeWords],
  );
  return { options, setOptions };
}

/**
 * Find in the document: every match highlighted, one current match the reader steps through, and
 * the count. A query typed while the document loads runs once its text is available. The query,
 * the options and the current match are each the viewer's own unless the caller passes them.
 */
export function usePdfSearch(options: UsePdfSearchOptions): PdfSearchState {
  const { loaded, pages, onSearchQueryChange } = options;
  const { nearPages, scrollToPage } = pages;
  const [query, setQuery] = useControllableState(options.searchQuery, '', onSearchQueryChange);
  // The field shows each key at once; the search follows when React has time, so typing the first
  // letters of a query in a long document never waits for every page to be searched.
  const searched = useDeferredValue(query);
  const isSearching = query.trim() !== '';
  const extraction = usePdfPageTexts(loaded, options.lifetime, query.trim());
  const texts = extraction?.texts ?? null;
  const search = useSearchOptions(options);
  const { matchCase, ignoreAccents, wholeWords, highlightAll } = search.options;
  const matches = useMemo(
    () => (texts ? findTextMatches(texts, searched, { matchCase, ignoreAccents, wholeWords }) : []),
    [texts, searched, matchCase, ignoreAccents, wholeWords],
  );
  const { current, revealKey, selectResult } = useCurrentMatch(options, matches);

  // A match on a page that is not rendered yet is reached by scrolling to its page first.
  const revealed = useRef(0);
  const currentMatch = matches[current];
  useEffect(() => {
    if (revealed.current === revealKey) return;
    revealed.current = revealKey;
    if (currentMatch && nearPages && !nearPages.has(currentMatch.pageIndex)) {
      scrollToPage(currentMatch.pageIndex);
    }
  }, [currentMatch, nearPages, scrollToPage, revealKey]);

  const readsResults = options.renderSearch !== undefined;
  const results = useMemo(
    () =>
      readsResults
        ? matches.map((match) => ({ ...match, text: texts?.[match.pageIndex]?.text ?? '' }))
        : noResults,
    [matches, texts, readsResults],
  );
  const status = !isSearching
    ? 'idle'
    : options.isDocumentError || (extraction?.failed.length ?? 0) > 0
      ? 'error'
      : !texts
        ? 'loading'
        : texts.some((text) => text.text.trim())
          ? 'ready'
          : 'unavailable';
  // Only the pages that draw ask for their ranges; stepping regroups only the current page.
  const pageRanges = useMemo(
    () => createPageRanges(texts ?? [], matches, highlightAll),
    [texts, matches, highlightAll],
  );
  const getPageRanges = useCallback(
    (pageIndex: number) => pageRanges(pageIndex, current),
    [pageRanges, current],
  );
  const controls: PdfSearchControls = {
    ...search,
    query,
    setQuery,
    isPending: status === 'loading' || searched !== query,
    status,
    results,
    selectResult,
    total: matches.length,
    current,
    findNext: () => selectResult(current + 1),
    findPrevious: () => selectResult(current - 1),
  };
  return { controls, getPageRanges, revealKey };
}
