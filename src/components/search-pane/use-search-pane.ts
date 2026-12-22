'use client';

import {
  type KeyboardEvent,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { Key } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isNode } from '../../utils/is-element.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { useLatest } from '../../utils/use-latest.js';
import { readCommandKey } from '../shortcut/shortcut.js';
import {
  resolveSearchPaneState,
  type SearchPaneReplaceMode,
  type SearchPaneStatus,
  stepSearchResult,
} from './search-pane-state.js';
import type { SearchPaneResult } from './search-results.js';

/** Moves focus into a search pane, as Ctrl+F or Cmd+F and Ctrl+H or Cmd+H elsewhere in a host do. */
export interface SearchPaneHandle {
  /** Focuses the query and selects its text. */
  focusQuery: () => void;
  /** Shows the replace controls and focuses the replacement; does nothing when the pane cannot replace. */
  focusReplacement: () => void;
}

/** The pane's controlled pairs and the facts its state depends on. */
interface SearchPaneModelOptions {
  query?: string | undefined;
  defaultQuery?: string | undefined;
  onQueryChange?: ((query: string) => void) | undefined;
  currentKey?: Key | null | undefined;
  defaultCurrentKey?: Key | null | undefined;
  onCurrentKeyChange?: ((key: Key) => void) | undefined;
  isReplaceExpanded?: boolean | undefined;
  defaultReplaceExpanded?: boolean | undefined;
  onReplaceExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  results: readonly SearchPaneResult[];
  status: SearchPaneStatus;
  replaceMode: SearchPaneReplaceMode;
  onClose?: (() => void) | undefined;
  handleRef?: Ref<SearchPaneHandle> | undefined;
}

/** Focuses an input and selects its text. */
function selectInput(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

interface CurrentRepairOptions {
  results: readonly SearchPaneResult[];
  query: string;
  currentKey: Key | null;
  /** Whether the pane holds the current key itself (uncontrolled). */
  isOwn: boolean;
  setCurrentKey: (key: Key) => void;
}

/**
 * The index of the current result, and a note of the result Replace was pressed on. When the pane
 * holds the current key and the host removes that replaced result, the result now at its former
 * place (the last one past the end) becomes current at once, and the pane stores and reports it
 * after the render, so replacing one match after another needs only Replace. The note holds only
 * for its query and until the results run out: a later search starts with no current result.
 */
function useReplacedCurrent(options: CurrentRepairOptions) {
  const { results, query, currentKey, isOwn, setCurrentKey } = options;
  const [note, setNote] = useState<{ key: Key; index: number; query: string } | null>(null);
  const isNoteLive =
    note !== null && note.key === currentKey && note.query === query && results.length > 0;
  // A note outlives neither its use, its query nor the results: dropped in the render that shows it.
  if (note !== null && !isNoteLive) setNote(null);
  const found = results.findIndex((result) => result.id === currentKey);
  const repaired = isOwn && found < 0 && isNoteLive ? Math.min(note.index, results.length - 1) : -1;
  const repairedKey = repaired >= 0 ? results[repaired]?.id : undefined;
  const latestSet = useLatest(setCurrentKey);
  useEffect(() => {
    // The pane stores the result it already shows and tells the host; the new current key uses up the note.
    if (repairedKey !== undefined) latestSet.current(repairedKey);
  }, [repairedKey, latestSet]);
  return {
    index: found >= 0 ? found : repaired,
    noteReplaced: (key: Key) => {
      setNote({ key, index: found, query });
    },
  };
}

/**
 * The pane's state: the query, the current result and stepping with wrapping, the replace
 * disclosure, the inputs focus moves to, and the keys the pane handles anywhere inside it: Ctrl+F or
 * Cmd+F focuses the query, Ctrl+H or Cmd+H the replacement (unless the replace mode is `none`), and
 * Escape closes the pane, or else only keeps the query box from emptying, so the results stay. A
 * menu's keys are the menu's own, and a composing key the input method's.
 */
export function useSearchPane(options: SearchPaneModelOptions) {
  const { results, status, replaceMode, onClose, onCurrentKeyChange } = options;
  const isReplaceMode = replaceMode !== 'none';
  const [query, setQuery] = useControllableState(
    options.query,
    options.defaultQuery ?? '',
    options.onQueryChange,
  );
  const [currentKey, setCurrentKey] = useControllableState<Key | null>(
    options.currentKey,
    options.defaultCurrentKey ?? null,
    (key) => key !== null && onCurrentKeyChange?.(key),
  );
  const [isExpanded, setExpanded] = useControllableState(
    options.isReplaceExpanded,
    options.defaultReplaceExpanded ?? false,
    options.onReplaceExpandedChange,
  );
  const queryRef = useRef<HTMLInputElement>(null);
  const replacementRef = useRef<HTMLInputElement>(null);
  const requestFocus = useFocusRequest();
  const { index: currentIndex, noteReplaced } = useReplacedCurrent({
    results,
    query,
    currentKey,
    isOwn: options.currentKey === undefined,
    setCurrentKey,
  });
  const handle: SearchPaneHandle = {
    focusQuery: () => selectInput(queryRef.current),
    focusReplacement: () => {
      if (!isReplaceMode) return;
      // A hidden replacement box is drawn first, so focus moves once it has rendered.
      if (replacementRef.current) selectInput(replacementRef.current);
      else
        requestFocus(() => {
          replacementRef.current?.select();
          return replacementRef.current;
        });
      if (replaceMode === 'hidable') setExpanded(true);
    },
  };
  useImperativeHandle(options.handleRef, () => handle);
  const activate = (index: number) => {
    const result = results[index];
    if (!result) return;
    // Activating the current match still asks the host to reveal it again.
    if (result.id === currentKey) onCurrentKeyChange?.(result.id);
    else setCurrentKey(result.id);
  };
  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    if (!isNode(event.target) || !event.currentTarget.contains(event.target)) return;
    const key = readCommandKey(event.nativeEvent);
    const isCommand = (event.ctrlKey || event.metaKey) && !event.altKey;
    if (isCommand && (key === 'f' || (key === 'h' && isReplaceMode))) {
      event.preventDefault();
      if (key === 'f') handle.focusQuery();
      else handle.focusReplacement();
      return;
    }
    if (event.key !== 'Escape' || (!onClose && event.target !== queryRef.current)) return;
    event.preventDefault();
    event.stopPropagation();
    onClose?.();
  };
  return {
    queryRef,
    replacementRef,
    query,
    setQuery,
    state: resolveSearchPaneState(status, query, results.length),
    currentIndex,
    current: results[currentIndex],
    setCurrentIndex: activate,
    step: (by: 1 | -1) => activate(stepSearchResult(currentIndex, results.length, by)),
    isExpanded: replaceMode === 'shown' || (replaceMode === 'hidable' && isExpanded),
    setExpanded,
    onKeyDownCapture,
    noteReplaced,
  };
}
