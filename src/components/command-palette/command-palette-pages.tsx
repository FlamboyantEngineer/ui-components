'use client';

import { type KeyboardEvent, useCallback, useMemo, useRef, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { ChevronLeftGlyph, ChevronRightGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useTextFilter } from '../../utils/use-text-filter.js';
import { Button } from '../button/button.js';
import {
  type CommandPage,
  type CommandPaletteEntry,
  type CommandPaletteFilter,
  countCommands,
  isBranchCommand,
  rankCommands,
  resolveCommandPage,
  toMenuEntries,
} from './command-palette-entries.js';
import { commandPaletteHooks as hooks } from './command-palette-hooks.js';

interface CommandPagesOptions {
  items: readonly CommandPaletteEntry[] | undefined;
  path: readonly Key[] | undefined;
  defaultPath: readonly Key[] | undefined;
  onPathChange: ((path: Key[]) => void) | undefined;
  query: string;
  setQuery: (query: string) => void;
  filter: CommandPaletteFilter | null | undefined;
  onAction: ((key: Key) => void) | undefined;
}

/**
 * The palette's pages: the path of branch commands opened from the top, the commands the current
 * page shows for the query, ranked, and the moves between pages. Opening a page keeps the query
 * typed on the page it leaves, and Back restores it. Without `items` (commands as children) there
 * is one page and the search field's own filter narrows it.
 */
export function useCommandPages(options: CommandPagesOptions) {
  const { items, query, setQuery, filter } = options;
  const [requestedPath, setPath] = useControllableState<readonly Key[]>(
    options.path,
    options.defaultPath ?? [],
    options.onPathChange && ((path) => options.onPathChange?.([...path])),
  );
  // A controlled path written inline is a new array on each render; the same ids are the same page.
  const requested = useStableArray(requestedPath);
  const [savedQueries, setSavedQueries] = useState<readonly string[]>([]);
  const { startsWith, contains } = useTextFilter();
  const page = useMemo(
    () => (items ? resolveCommandPage(items, requested) : { entries: [], pages: [] }),
    [items, requested],
  );
  const depth = page.pages.length;
  // Ranking reads every command: only the page, the query or the tests start it again, not a
  // render for a highlight move or the parent's.
  const menuItems = useMemo(() => {
    if (!items) return undefined;
    const ranked =
      filter === null
        ? page.entries
        : rankCommands(page.entries, { query, match: { startsWith, contains }, filter });
    return toMenuEntries(ranked);
  }, [items, page, query, filter, startsWith, contains]);
  const commandCount = useMemo(() => countCommands(page.entries), [page]);
  const enter = (id: Key) => {
    // Each page before this one keeps its place, a page opened through `defaultPath` an empty query.
    const before = Array.from({ length: depth }, (_, index) => savedQueries[index] ?? '');
    setSavedQueries([...before, query]);
    setPath([...page.pages.map((each) => each.id), id]);
    setQuery('');
  };
  const back = () => {
    if (depth === 0) return;
    setPath(page.pages.slice(0, -1).map((each) => each.id));
    setQuery(savedQueries[depth - 1] ?? '');
  };
  // A Backspace that went back a page, while it is held: its repeats neither go back further nor
  // delete the query the page before restored.
  const backspaceHeld = useRef(false);
  // Seen before the field: on an empty field of an inner page, Escape and Backspace go back a page.
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    if (!event.repeat) backspaceHeld.current = false;
    if (event.key === 'Backspace' && event.repeat && backspaceHeld.current) {
      event.preventDefault();
      return;
    }
    if (depth === 0 || query !== '' || isComposingKey(event.nativeEvent)) return;
    if (event.key !== 'Escape' && event.key !== 'Backspace') return;
    event.preventDefault();
    event.stopPropagation();
    backspaceHeld.current = event.key === 'Backspace';
    back();
  };
  // One function for every render, reading the latest page, so the menu is not drawn again for it.
  const latestAction = useLatest((key: Key) => {
    if (items && isBranchCommand(page.entries, key)) enter(key);
    else options.onAction?.(key);
  });
  const onAction = useCallback((key: Key) => latestAction.current(key), [latestAction]);
  return {
    pages: page.pages,
    /** Tells one page from another: the ids of the branches that lead to it. */
    path: JSON.stringify(page.pages.map((each) => each.id)),
    menuItems,
    /** The commands of the current page, before the query narrows them. */
    commandCount,
    /** The search field's own filter: off while the palette ranks its `items`. */
    usesOwnFilter: items === undefined,
    onAction,
    back,
    onKeyDownCapture,
  };
}

/** Above the search field on an inner page: a Back button and the page's title. */
export function CommandPageHeader({ pages, onBack }: { pages: CommandPage[]; onBack: () => void }) {
  const strings = useText(commonStrings, contentStrings);
  const isRtl = useLocale().direction === 'rtl';
  const current = pages.at(-1);
  if (!current) return null;
  return (
    <div {...hooks.slot('page')}>
      <Button
        className={hooks.slotClass('back')}
        icon={isRtl ? ChevronRightGlyph : ChevronLeftGlyph}
        label={strings.back}
        size="sm"
        variant="ghost"
        onPress={onBack}
      />
      <span {...hooks.slot('page-title')}>{current.label}</span>
    </div>
  );
}
