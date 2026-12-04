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
  const names = Object.keys(now);
  return (
    Object.keys(before).length === names.length &&
    names.every(
      (name) =>
        Object.hasOwn(before, name) &&
        Object.is(
          (before as Record<string, unknown>)[name],
          (now as Record<string, unknown>)[name],
        ),
    )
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
  const Component = component as unknown as ComponentType<object>;
  function RecordedCollection(props: object) {
    useLayoutEffect(() => {
      contentsByProps.set(props, readContents(props));
    });
    return <Component {...props} />;
  }
  return memo(RecordedCollection, arePropsEqual) as unknown as C;
}
