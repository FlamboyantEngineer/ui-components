'use client';

// The order of a document's open blocking modals, which each publishes as `data-stack-index`.

import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { findOwnerDocument } from '../../utils/owner-window.js';
import { createValueStore, type ValueStore } from '../../utils/value-store.js';
import { usePortalContainer } from '../portal/portal.js';

type DialogStack = ValueStore<readonly object[]>;

/** Each document's open blocking modals, lowest first. */
const stacks = new WeakMap<Document, DialogStack>();

function getStack(owner: Document): DialogStack {
  let stack = stacks.get(owner);
  if (!stack) {
    stack = createValueStore<readonly object[]>([]);
    stacks.set(owner, stack);
  }
  return stack;
}

const noStack = (): (() => void) => () => undefined;

/**
 * The modal's place among the open blocking modals of the document it opens in, from 0 for the
 * lowest, in the order they opened. A modal that closes keeps its last place while it leaves;
 * `undefined` before it first opens, and on the server.
 */
export function useDialogStackIndex(isOpen: boolean): number | undefined {
  const container = usePortalContainer();
  const owner = findOwnerDocument(container);
  const stack = owner ? getStack(owner) : null;
  const [entry] = useState(() => ({}));
  const index = useSyncExternalStore(
    stack ? stack.subscribe : noStack,
    () => (stack ? stack.get().indexOf(entry) : -1),
    () => -1,
  );
  useLayoutEffect(() => {
    if (!isOpen || !stack) return undefined;
    stack.set([...stack.get(), entry]);
    return () => stack.set(stack.get().filter((other) => other !== entry));
  }, [isOpen, stack, entry]);
  const [lastIndex, setLastIndex] = useState<number>();
  if (index >= 0 && index !== lastIndex) setLastIndex(index);
  return index >= 0 ? index : lastIndex;
}
