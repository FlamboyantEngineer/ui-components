'use client';

import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { Key } from '../../core/props.js';
import { useFilter } from '../../primitives/index.js';
import { useCloseWhenLocked } from '../../utils/use-close-when-locked.js';
import { flattenPickerItems, usePickerEmptyContent } from '../field/field.js';
import {
  type ComboboxCompletion,
  type ComboboxItem,
  type ComboboxOption,
  withKnownOptions,
} from './combobox-options.js';
import type {
  ComboboxInputChangeDetails,
  ComboboxInputChangeReason,
  ComboboxOpenChangeDetails,
  ComboboxOpenChangeReason,
} from './combobox-reasons.js';
import { type ComboboxLoader, useComboboxSearch } from './combobox-search.js';
import { encodeComboboxItems } from './combobox-values.js';

interface InputTextOptions {
  inputValue?: string | undefined;
  defaultInputValue?: string | undefined;
  onInputChange?: ((text: string, details: ComboboxInputChangeDetails) => void) | undefined;
}

/** Why the combobox's text and open state change, as its reasons read them. */
interface ComboboxModelReasons {
  readInput: (text: string) => ComboboxInputChangeReason;
  readClose: () => ComboboxOpenChangeReason;
}

/** Where a combobox's suggestions come from and what its list shows. */
export interface ComboboxModelOptions extends InputTextOptions {
  isOpen?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((isOpen: boolean, details: ComboboxOpenChangeDetails) => void) | undefined;
  items?: Iterable<ComboboxItem> | undefined;
  defaultItems?: Iterable<ComboboxItem> | undefined;
  knownOptions?: Iterable<ComboboxOption> | undefined;
  loadItems?: ComboboxLoader | undefined;
  searchKey?: Key | undefined;
  isSearchScoped?: boolean | undefined;
  minSearchLength?: number | undefined;
  searchDelay?: number | undefined;
  isLoading?: boolean | undefined;
  isDisabled?: boolean | undefined;
  isReadOnly?: boolean | undefined;
  onLoadMore?: (() => void) | undefined;
  isLoadingMore?: boolean | undefined;
  emptyState?: ReactNode;
}

/**
 * Inline completion: the completion the input shows, and a filter that matches options against what
 * the reader typed rather than that completion, with an accent- and case-insensitive `contains`. Off,
 * the building block filters with its own default.
 */
export function useInlineCompletionState({
  completesInline = false,
  suggestions,
}: {
  completesInline?: boolean | undefined;
  suggestions: readonly ComboboxItem[];
}) {
  const options = useMemo(() => flattenPickerItems(suggestions), [suggestions]);
  const [completion, setCompletion] = useState<ComboboxCompletion | null>(null);
  const { contains } = useFilter({ sensitivity: 'base' });
  const completionFilter = useCallback(
    (text: string, input: string) =>
      contains(text, completion?.text === input ? completion.typed : input),
    [contains, completion],
  );
  if (!completesInline) return { defaultFilter: undefined, completion: null, field: null };
  return {
    defaultFilter: completionFilter,
    completion,
    field: { options, onComplete: setCompletion },
  };
}

/**
 * The input's text as the caller controls it or as the reader typed it, and the query a search
 * runs: the text, or nothing while the input shows the label the combobox wrote for a pick. The
 * suggestion list is a collection React Aria builds before its state exists, so the add row reads
 * the text from here.
 */
function useInputText(
  { inputValue, defaultInputValue, onInputChange }: InputTextOptions,
  readInput: ComboboxModelReasons['readInput'],
) {
  const [typed, setTyped] = useState(defaultInputValue ?? '');
  const [written, setWritten] = useState<string | null>(null);
  const onChange = (text: string) => {
    const reason = readInput(text);
    setTyped(text);
    setWritten(reason === 'sync' ? text : null);
    onInputChange?.(text, { reason });
  };
  const text = inputValue ?? typed;
  return { text, query: text === written ? '' : text, onInputChange: onChange };
}

/**
 * The open state (controlled or held here), the input's text, and the suggestions: the caller's, or
 * with `loadItems` the latest search's once the text is long enough to search, with the loading row,
 * busy state and empty content that go with them.
 */
export function useComboboxModel(options: ComboboxModelOptions, reasons: ComboboxModelReasons) {
  const openReasonRef = useRef<ComboboxOpenChangeReason>('dismiss');
  const [open, setOpen] = useControllableState(
    options.isOpen,
    Boolean(options.defaultOpen),
    (next) => options.onOpenChange?.(next, { reason: openReasonRef.current }),
  );
  const isLocked = Boolean(options.isDisabled || options.isReadOnly);
  const isOpen = open && !isLocked;
  const setOpenFor = (next: boolean, reason: ComboboxOpenChangeReason) => {
    openReasonRef.current = reason;
    setOpen(next);
  };
  useCloseWhenLocked(open, isLocked, () => setOpenFor(false, 'lock'));
  const input = useInputText(options, reasons.readInput);
  const search = useComboboxSearch({ ...options, isOpen, text: input.query });
  const renderEmpty = usePickerEmptyContent(search, options.emptyState);
  const source = options.items ?? options.defaultItems;
  // A generator yields only once, so each source is read once and every projection shares the copy.
  const given = useMemo(() => Array.from(source ?? []), [source]);
  const suggestions = search && !search.isTooShort ? search.results : given;
  const flatOptions = useMemo(() => flattenPickerItems(suggestions), [suggestions]);
  const more = search?.hasMore
    ? { onLoadMore: search.loadMore, isLoading: search.isLoadingMore }
    : { onRetry: search?.hasFailedMore ? search.loadMore : undefined };
  return {
    isOpen,
    // React Aria reports the open state it holds; reporting only changes keeps a controlled list quiet.
    // React Aria names what opened the list; a close is a pick or a dismissal.
    onOpenChange: (next: boolean, trigger?: 'focus' | 'input' | 'manual') => {
      if (next && isLocked) return;
      if (next !== isOpen) setOpenFor(next, next ? (trigger ?? 'manual') : reasons.readClose());
    },
    input,
    suggestions,
    /** Every suggested option with the caller's ids, sections opened. */
    flatOptions,
    /** The suggestions are the caller's filtered list or a search's results, never filtered here. */
    isControlled: Boolean(search ?? options.items),
    isLoading: Boolean(options.isLoading || search?.isLoading),
    loading: search ? more : { onLoadMore: options.onLoadMore, isLoading: options.isLoadingMore },
    renderEmpty,
  };
}

const noOptions: readonly ComboboxOption[] = [];

function isKeyList(value: Key | readonly Key[]): value is readonly Key[] {
  return Array.isArray(value);
}

/** The ids of a value React Aria or the caller holds: none, one, or a list. */
function valueIds(value: Key | readonly Key[] | null): readonly Key[] {
  if (value === null) return [];
  return isKeyList(value) ? value : [value];
}

type ComboboxIds = Key | readonly Key[] | null;

/** The value a combobox names from memory. */
interface NamedValue {
  value?: ComboboxIds | undefined;
  defaultValue?: ComboboxIds | undefined;
  /** The owning picker names every id itself, so nothing is remembered. */
  isSearchScoped?: boolean | undefined;
}

/** The option of each id: the listed one, else the one remembered for it. */
function findOptions(
  ids: ReadonlySet<Key>,
  remembered: readonly ComboboxOption[],
  listed: readonly ComboboxOption[],
): readonly ComboboxOption[] {
  if (ids.size === 0) return noOptions;
  const byId = new Map<Key, ComboboxOption>();
  for (const option of remembered) if (ids.has(option.id)) byId.set(option.id, option);
  for (const option of listed) if (ids.has(option.id)) byId.set(option.id, option);
  const next = [...byId.values()];
  const isSame =
    next.length === remembered.length &&
    next.every((option, index) => option === remembered[index]);
  return isSame ? remembered : next;
}

/**
 * The options of the chosen ids as they were last listed, so the ids keep naming them once a later
 * search or the caller's changed items no longer list them. They are read as the options render and,
 * through `remember`, as the combobox reports a value, which may take its option off the list in
 * the same event. Only the ids of the value, and of the last one reported until the caller answers,
 * are kept, so the memory never outgrows the value.
 */
export function useNamedOptions(listed: readonly ComboboxOption[], named: NamedValue) {
  const [reported, setReported] = useState<ComboboxIds>(null);
  const [remembered, setRemembered] = useState(noOptions);
  const held = named.value === undefined ? named.defaultValue : named.value;
  const ids = named.isSearchScoped
    ? new Set<Key>()
    : new Set([...valueIds(held ?? null), ...valueIds(reported)]);
  const options = findOptions(ids, remembered, listed);
  if (options !== remembered) setRemembered(options);
  const remember = (value: ComboboxIds) => {
    if (named.isSearchScoped) return;
    setReported(value);
    setRemembered(findOptions(new Set([...ids, ...valueIds(value)]), options, listed));
  };
  return { options, remember };
}

/**
 * The suggestions with their ids encoded for React Aria, the options that name chosen ids the
 * suggestions may not list (the caller's known options, then the remembered ones), and the collection React Aria reads: the suggestions, joined by those options while the
 * list is closed, so a chosen id the suggestions leave out keeps its label in the input.
 */
export function useComboboxCollection(
  model: { isOpen: boolean; suggestions: readonly ComboboxItem[] },
  knownOptions: Iterable<ComboboxOption> | undefined,
  remembered: readonly ComboboxOption[],
) {
  const { isOpen, suggestions: given } = model;
  const suggestions = useMemo(() => encodeComboboxItems(given), [given]);
  const known = useMemo(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- known options are options, and withKnownOptions keeps their kind
    () => withKnownOptions(Array.from(knownOptions ?? []), remembered) as ComboboxOption[],
    [knownOptions, remembered],
  );
  // Built from the encoded suggestions, so opening and closing the list keeps every item's
  // identity and React Aria draws no option again.
  const closed = useMemo(() => {
    const missing = withKnownOptions(given, known).slice(given.length);
    return missing.length === 0 ? suggestions : [...suggestions, ...encodeComboboxItems(missing)];
  }, [given, suggestions, known]);
  return { suggestions, known, collection: isOpen ? suggestions : closed };
}
