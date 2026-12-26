'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocale } from '../../primitives/index.js';
import { readInlineKeys } from '../../utils/arrow-keys.js';
import { foldText } from '../../utils/fold-text.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { hasCommandModifier } from '../../utils/is-free-edit-key.js';
import { type OutlineEntry, readFragment } from './outline-tree.js';

/** How long typed letters keep adding to one type-ahead search, in milliseconds. */
const TYPE_AHEAD_PAUSE = 500;

interface OutlineKeyOptions {
  rootRef: RefObject<HTMLElement | null>;
  entries: readonly OutlineEntry[];
  current: string | null | undefined;
  isExpanded: (entry: OutlineEntry) => boolean;
  setExpanded: (entry: OutlineEntry, isExpanded: boolean) => void;
}

/** The heading id of an outline link, for a key or focus that lands on one. */
function readLinkId(target: EventTarget | null): string | undefined {
  return readFragment(isHTMLElement(target, 'a') ? target : null);
}

/** A key that types a letter: one character, no command modifier. */
function isTypedLetter(event: KeyboardEvent) {
  return event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey;
}

/** The first shown entry from `start` on, wrapping, whose label starts with `text`, case and accents aside. */
function findByLabel(shown: readonly OutlineEntry[], start: number, text: string) {
  const query = foldText(text);
  for (let step = 0; step < shown.length; step += 1) {
    const entry = shown[(start + step) % shown.length];
    if (entry && foldText(entry.heading.label).startsWith(query)) return entry;
  }
  return undefined;
}

/** The shown entries and how to read the tree, for working out where a key goes. */
interface ShownTree {
  shown: readonly OutlineEntry[];
  byId: ReadonlyMap<string, OutlineEntry>;
  isExpanded: (entry: OutlineEntry) => boolean;
  isShown: (entry: OutlineEntry) => boolean;
  isRtl: boolean;
}

/** What a navigation key does on an entry: move focus to an entry, or expand or collapse it. */
type OutlineKeyAction = { focus: OutlineEntry | undefined } | { expand: boolean };

/** The action of Up, Down, Home, End, Left or Right on `entry`; `undefined` for any other key. */
function planKey(key: string, entry: OutlineEntry, tree: ShownTree): OutlineKeyAction | undefined {
  const { shown } = tree;
  const at = shown.indexOf(entry);
  const { forward, backward: back } = readInlineKeys(tree.isRtl);
  const isOpen = entry.children.length > 0 && tree.isExpanded(entry);
  if (key === 'ArrowDown') return { focus: shown[at + 1] };
  if (key === 'ArrowUp') return { focus: shown[at - 1] };
  if (key === 'Home') return { focus: shown[0] };
  if (key === 'End') return { focus: shown.at(-1) };
  if (key === forward) {
    return entry.children.length > 0 && !isOpen ? { expand: true } : { focus: entry.children[0] };
  }
  if (key === back) {
    return isOpen ? { expand: false } : { focus: tree.byId.get(entry.ancestors.at(-1) ?? '') };
  }
  return undefined;
}

/**
 * The link holding the tab stop: the entry focused last, else the current heading's or, while it
 * is collapsed away, its closest shown ancestor's, else the first entry's.
 */
function pickTabStop(
  focused: string | null,
  current: string | null | undefined,
  tree: ShownTree,
): string | undefined {
  const currentEntry =
    current === null || current === undefined ? undefined : tree.byId.get(current);
  const ids = [focused, current, ...(currentEntry?.ancestors.toReversed() ?? [])];
  const entry = ids
    .map((id) => (id === null || id === undefined ? undefined : tree.byId.get(id)))
    .find((candidate) => candidate !== undefined && tree.isShown(candidate));
  return (entry ?? tree.shown[0])?.heading.id;
}

/** Focuses the link of `entry` in the outline. */
function focusEntry(root: HTMLElement | null, entry: OutlineEntry | undefined) {
  if (!entry || !root) return;
  const href = `#${entry.heading.id}`;
  [...root.querySelectorAll('a')].find((link) => link.getAttribute('href') === href)?.focus();
}

/**
 * The outline's keyboard: one tab stop (`pickTabStop`); Up and Down move between shown entries,
 * Home and End to the ends; Right expands a collapsed section, then enters it; Left collapses an
 * expanded one, else goes to the entry it nests under; letters jump to the next entry starting with
 * them. Left and Right swap in a right-to-left locale.
 */
export function useOutlineKeys({
  rootRef,
  entries,
  current,
  isExpanded,
  setExpanded,
}: OutlineKeyOptions) {
  const { direction } = useLocale();
  const [focused, setFocused] = useState<string | null>(null);
  const typed = useRef({ text: '', at: 0 });
  const byId = useMemo(() => new Map(entries.map((entry) => [entry.heading.id, entry])), [entries]);
  const isShown = (entry: OutlineEntry) =>
    entry.ancestors.every((id) => {
      const ancestor = byId.get(id);
      return !ancestor || isExpanded(ancestor);
    });
  const tree: ShownTree = {
    shown: entries.filter(isShown),
    byId,
    isExpanded,
    isShown,
    isRtl: direction === 'rtl',
  };

  const typeAhead = ({ key, timeStamp: now }: KeyboardEvent, entry: OutlineEntry) => {
    const text = now - typed.current.at > TYPE_AHEAD_PAUSE ? key : typed.current.text + key;
    typed.current = { text, at: now };
    // A first letter looks past the focused entry; more letters may still match it.
    const at = tree.shown.indexOf(entry) + (text.length === 1 ? 1 : 0);
    focusEntry(rootRef.current, findByLabel(tree.shown, at, text));
  };

  const handle = (event: KeyboardEvent, entry: OutlineEntry): boolean => {
    const action = planKey(event.key, entry, tree);
    if (action && 'expand' in action) setExpanded(entry, action.expand);
    else if (action) focusEntry(rootRef.current, action.focus);
    else if (isTypedLetter(event)) typeAhead(event, entry);
    else return false;
    return true;
  };

  return {
    tabStop: pickTabStop(focused, current, tree),
    onFocus: (event: FocusEvent) => {
      const id = readLinkId(event.target);
      if (id !== undefined) setFocused(id);
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (hasCommandModifier(event) || (event.shiftKey && event.key.startsWith('Arrow'))) return;
      const entry = byId.get(readLinkId(event.target) ?? '');
      if (entry && handle(event, entry)) event.preventDefault();
    },
  };
}
