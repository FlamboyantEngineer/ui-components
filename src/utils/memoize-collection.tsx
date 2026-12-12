'use client';

import { type ComponentType, memo, type ReactNode, useLayoutEffect, useState } from 'react';

/** What each array or Set prop held when a props object last rendered or was compared. */
const contentsByProps = new WeakMap<object, ReadonlyMap<string, readonly unknown[]>>();

// oxlint-disable-next-line quality/no-object-parameters -- the props of any collection component; their entries are compared
function readContents(props: object): ReadonlyMap<string, readonly unknown[]> {
  const contents = new Map<string, readonly unknown[]>();
  for (const [name, value] of Object.entries(props)) {
    if (Array.isArray(value) || value instanceof Set)
      contents.set(name, [...(value as Iterable<unknown>)]);
  }
  return contents;
}

function isSameList(before: readonly unknown[] | undefined, now: readonly unknown[]): boolean {
  return (
    before !== undefined &&
    before.length === now.length &&
    before.every((value, index) => Object.is(value, now[index]))
  );
}

/**
 * Keeps the collection's top-level identities stable for rendering and indexing. A caller can
 * reuse an array and replace its entries, so retain a copy to compare on the next render.
 */
export function useItemSnapshot<T>(items: readonly T[]): readonly T[] {
  const [kept, setKept] = useState(() => ({ source: items, snapshot: items.slice() }));
  if (kept.source === items && isSameList(kept.snapshot, items)) return kept.snapshot;
  const snapshot = items.slice();
  setKept({ source: items, snapshot });
  return snapshot;
}

// oxlint-disable-next-line quality/no-object-parameters -- the props of any collection component; their entries are compared
function hasSameValues(before: object, now: object): boolean {
  const entries = Object.entries(now);
  const previous = new Map(Object.entries(before));
  return (
    previous.size === entries.length &&
    entries.every(([name, value]) => previous.has(name) && Object.is(previous.get(name), value))
  );
}

/**
 * Props are equal when each is the same value and each array or Set still holds what it held at
 * the last render, so a key array the caller changed in place renders again (UIC-COMPOSITION-4.1).
 */
// oxlint-disable-next-line quality/no-object-parameters -- the props of any collection component; their entries are compared
function arePropsEqual(before: object, now: object): boolean {
  if (!hasSameValues(before, now)) return false;
  const recorded = contentsByProps.get(before);
  const contents = readContents(now);
  contentsByProps.set(now, contents);
  if (!recorded) return false;
  for (const [name, values] of contents) if (!isSameList(recorded.get(name), values)) return false;
  return true;
}

/**
 * Memoizes a collection component: a parent render with the same props renders nothing, unless an
 * array or Set prop was changed in place since the component last rendered.
 */
export function memoizeCollection<C extends (props: never) => ReactNode>(component: C): C {
  // A generic component's own type is kept for callers; inside, only its props object matters.
  // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- the collection component takes object props
  const Component = component as unknown as ComponentType<object>;
  // oxlint-disable-next-line unicorn/consistent-function-scoping, quality/no-object-parameters -- renders the wrapped Component (a JSX use the rule does not count); the props of any collection component, passed through
  function RecordedCollection(props: object) {
    useLayoutEffect(() => {
      contentsByProps.set(props, readContents(props));
    });
    return <Component {...props} />;
  }
  // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- memo keeps the component's props and generic signature
  return memo(RecordedCollection, arePropsEqual) as unknown as C;
}
