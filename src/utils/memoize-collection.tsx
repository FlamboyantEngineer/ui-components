'use client';

import { type ComponentType, memo, type ReactNode, useLayoutEffect } from 'react';

/** What each array or Set prop held when a props object last rendered or was compared. */
const contentsByProps = new WeakMap<object, ReadonlyMap<string, readonly unknown[]>>();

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
  // oxlint-disable-next-line quality/no-chained-type-assertions -- the collection component takes object props
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the collection component takes object props
  const Component = component as unknown as ComponentType<object>;
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- renders the wrapped Component (a JSX use the rule does not count)
  function RecordedCollection(props: object) {
    useLayoutEffect(() => {
      contentsByProps.set(props, readContents(props));
    });
    return <Component {...props} />;
  }
  // oxlint-disable-next-line quality/no-chained-type-assertions -- memo keeps the component's props and generic signature
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo keeps the component's props and generic signature
  return memo(RecordedCollection, arePropsEqual) as unknown as C;
}
