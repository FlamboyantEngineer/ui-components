// Merging props for an element several parties configure: a component's own props, hook props and
// the props a caller adds to a part it renders itself (specs/COMPOSITION.md).

import type { Ref, RefCallback, RefObject } from 'react';

// oxlint-disable-next-line quality/no-unknown-returns -- a handler of any signature; chained handlers return the last one's result unread
type AnyHandler = (...args: never[]) => unknown;

type RefTarget<R> =
  R extends RefObject<infer T>
    ? NonNullable<T>
    : R extends (node: infer T) => void
      ? NonNullable<T>
      : unknown;

type Chained<A extends AnyHandler, B extends AnyHandler> = (
  ...args: A extends (...args: Parameters<B>) => void
    ? Parameters<B>
    : B extends (...args: Parameters<A>) => void
      ? Parameters<A>
      : Parameters<A> & Parameters<B>
) => ReturnType<B>;

type HandlerKey<K> = K extends `on${infer Initial}${string}`
  ? Initial extends Lowercase<Initial>
    ? never
    : K
  : never;

type StyleObject<T> = T extends null ? Record<never, never> : T;

type MergedValue<K, A, B> = B extends undefined
  ? A
  : A extends undefined
    ? B
    : [K, A, B] extends ['className', string, string]
      ? string
      : [K, A, B] extends ['style', object | null, object | null]
        ? MergePair<StyleObject<A>, StyleObject<B>, 'style'>
        : K extends 'ref'
          ? RefCallback<RefTarget<A> & RefTarget<B>>
          : [K, A, B] extends [
                HandlerKey<K>,
                infer First extends AnyHandler,
                infer Last extends AnyHandler,
              ]
            ? Chained<First, Last>
            : B;

// Intersect only the key shapes. A required key stays required even when the other source
// makes it optional, and conflicting literal values cannot collapse the object to never.
type Shape<T> = { [K in keyof T]: true };
type MergedKeys<A, B, Mode, Keys = Shape<A> & Shape<B>> = {
  [K in keyof Keys]: K extends keyof B
    ? K extends keyof A
      ? Mode extends 'style'
        ? B[K] | (undefined extends Shape<B>[K] ? A[K] : never)
        : MergedValue<K, A[K], B[K]>
      : B[K]
    : K extends keyof A
      ? A[K]
      : never;
};

// A union can omit a key in just one branch. Merge each branch before taking its keys.
type MergePair<A, B, Mode = 'props'> = A extends object
  ? B extends object
    ? MergedKeys<A, B, Mode>
    : never
  : never;

/** The props from a left-to-right merge, with the last defined value of each ordinary prop. */
export type MergedProps<T extends readonly object[]> = T extends readonly [
  infer A extends object,
  infer B extends object,
  ...infer Rest extends object[],
]
  ? MergedProps<[MergePair<A, B>, ...Rest]>
  : T extends readonly [infer Only]
    ? Only
    : T extends readonly []
      ? Record<never, never>
      : Partial<T[number]>;

const handlerName = /^on[A-Z]/;

function setRef<T>(ref: Ref<T> | undefined, value: T | null): (() => void) | undefined {
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : () => ref(null);
  }
  if (!ref) return undefined;
  ref.current = value;
  return () => {
    ref.current = null;
  };
}

function isHandler(value: unknown): value is AnyHandler {
  return typeof value === 'function';
}

/** A callback ref, a ref object (anything with a `current` slot) or no ref (`null`). */
function isRef(value: unknown): value is Ref<unknown> {
  return (
    value === null ||
    typeof value === 'function' ||
    (typeof value === 'object' && 'current' in value)
  );
}

function chainHandlers(first: AnyHandler, second: AnyHandler): AnyHandler {
  return (...args) => {
    first(...args);
    return second(...args);
  };
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters, quality/no-unknown-returns -- compares values of any type by identity or structure.
function mergeValue(key: string, current: unknown, next: unknown): unknown {
  if (next === undefined) return current;
  if (current === undefined) return next;
  if (isHandler(current) && isHandler(next) && handlerName.test(key)) {
    return chainHandlers(current, next);
  }
  if (key === 'className' && typeof current === 'string' && typeof next === 'string') {
    return [current, next].filter(Boolean).join(' ');
  }
  if (key === 'style' && typeof current === 'object' && typeof next === 'object') {
    // oxlint-disable-next-line quality/no-known-value-widening -- two style objects merge into one; like every merged prop value it passes on unread
    return { ...current, ...next };
  }
  if (key === 'ref' && isRef(current) && isRef(next)) return mergeRefs(current, next);
  return next;
}

/**
 * One callback ref that hands the element to every ref given (objects and callbacks), and clears
 * them, or runs their React 19 cleanups, when the element leaves.
 */
export function mergeRefs<T>(...refs: ReadonlyArray<Ref<T> | undefined>): RefCallback<T> {
  return (value) => {
    const cleanups = refs.map((ref) => setRef(ref, value));
    return () => {
      for (const cleanup of cleanups) cleanup?.();
    };
  };
}

/**
 * Merges props objects left to right. Handlers named `on` + a capital letter run in order,
 * `className`s are joined, `style` objects are merged, refs are combined with `mergeRefs`, and any
 * other prop comes from the last object that sets it to something other than `undefined`.
 *
 * Two refs merge into a new callback each call, so merging them during render hands the element a
 * new ref every render, which React detaches and attaches again on each commit. A component that
 * merges its own ref with a caller's merges them once, with `useForwardedRef`, and passes one ref.
 */
export function mergeProps<T extends readonly object[]>(...props: T): MergedProps<T> {
  const merged = new Map<string, unknown>();
  for (const source of props) {
    for (const [key, value] of Object.entries(source)) {
      merged.set(key, mergeValue(key, merged.get(key), value));
    }
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- MergedProps<T> describes exactly what the loop above builds from the sources' own keys.
  return Object.fromEntries(merged) as MergedProps<T>;
}
