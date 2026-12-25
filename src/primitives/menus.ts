'use client';

// Menus, menu triggers, submenus and filtering.

import { createElement, type ReactElement, type ReactNode } from 'react';
import {
  Autocomplete as AriaAutocomplete,
  type AutocompleteProps,
  FieldInputContext,
  type KeyboardEvent,
  useSlottedContext,
} from 'react-aria-components';
import { isElement } from '../utils/is-element.js';
import { getOwnerWindow, getTreeRoot } from '../utils/owner-window.js';

export { useMenuTrigger } from 'react-aria';
export {
  AutocompleteStateContext,
  MenuContext,
  MenuItem,
  MenuLoadMoreItem,
  MenuSection,
  RootMenuTriggerStateContext,
  SubmenuTrigger,
  useFilter,
} from 'react-aria-components';
export { useMenuTriggerState } from 'react-stately';
// Not exported by the entries: the press context a menu trigger hands its button, and whether a
// component renders in a collection's hidden pass.
export { useIsHidden } from 'react-aria/private/collections/Hidden';
export { PressResponder } from 'react-aria/private/interactions/PressResponder';
export type { AutocompleteProps } from 'react-aria-components';

/**
 * Runs `handler` with the script's `document.getElementById` answering for `root` first, and
 * returns the last element it found there.
 */
function lookUpIn(root: Document | ShadowRoot, handler: () => void): Element | null {
  const own = Object.getOwnPropertyDescriptor(document, 'getElementById');
  const findInPage = document.getElementById.bind(document);
  let found: Element | null = null;
  Object.defineProperty(document, 'getElementById', {
    configurable: true,
    value: (id: string) => {
      const element = root.getElementById(id);
      found = element ?? found;
      return element ?? findInPage(id);
    },
  });
  try {
    handler();
  } finally {
    if (own) Object.defineProperty(document, 'getElementById', own);
    else Reflect.deleteProperty(document, 'getElementById');
  }
  return found;
}

/** Stops each field's wait for the release of the last key it passed on. */
const waits = new WeakMap<Element, AbortController>();

/** Hands the entry that took a key the release of that key, which the field hears in its place. */
function passKeyUp(field: Element, entry: Element) {
  const wait = new AbortController();
  waits.set(field, wait);
  const onKeyUp = (event: globalThis.KeyboardEvent) => {
    if (event.composedPath()[0] !== field) return;
    event.stopImmediatePropagation();
    entry.dispatchEvent(new globalThis.KeyboardEvent(event.type, event));
  };
  const options = { capture: true, once: true, signal: wait.signal };
  getOwnerWindow(field).addEventListener('keyup', onKeyUp, options);
}

/** A handler of the field whose lookups answer for the field's own tree; it returns what they found. */
function inOwnTree<E extends { currentTarget: Element }>(
  handler: ((event: E) => void) | undefined,
): (event: E) => Element | null {
  return (event) => {
    const root = getTreeRoot(event.currentTarget);
    if (root !== document) return lookUpIn(root, () => handler?.(event));
    handler?.(event);
    return null;
  };
}

// The field of an autocomplete keeps the focus and React Aria 3.53 passes its keys on to the
// highlighted entry, which it looks up in the script's document. An entry in a shadow root or in
// another window is not there, and its keys were dropped (UIC-PRIMITIVES-3.11). There, and only
// there, the lookups of the field's handlers answer for the field's own tree. Drop this when a
// pinned React Aria looks entries up in that tree itself.
function OwnTreeField({ children }: { children: ReactNode }): ReactElement {
  const field = useSlottedContext(FieldInputContext);
  const onKeyDown = inOwnTree(field?.onKeyDown);
  const value = {
    ...field,
    onFocus: inOwnTree(field?.onFocus),
    onBlur: inOwnTree(field?.onBlur),
    onKeyDown: (event: KeyboardEvent) => {
      const input: unknown = event.currentTarget;
      if (isElement(input)) waits.get(input)?.abort();
      const entry = onKeyDown(event);
      if (entry && isElement(input)) passKeyUp(input, entry);
    },
  };
  return createElement(FieldInputContext, { value }, children);
}

/** React Aria's `Autocomplete`, whose keys reach the entries in a shadow root or another window. */
export function Autocomplete<T>(props: AutocompleteProps<T>): ReactElement {
  const children = createElement(OwnTreeField, null, props.children);
  return createElement(AriaAutocomplete<T>, props, children);
}
