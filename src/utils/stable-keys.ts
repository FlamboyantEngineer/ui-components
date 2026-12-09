/** A value paired with the React key to render it under. */
export interface KeyedValue<T> {
  key: string;
  value: T;
}

/** The key `assignOccurrenceKeys` gives the `occurrence`th value (from 0) of an identity. */
export function toOccurrenceKey(identity: string, occurrence: number): string {
  return `${identity}:${occurrence}`;
}

/**
 * Pairs each value with a React key built from its identity and how many equal identities came
 * before it (`apple:0`, `apple:1`). Keys follow content rather than position, so inserting or
 * removing an entry keeps the other entries' state; swapping two equal entries is harmless because
 * they render the same content.
 */
export function assignOccurrenceKeys<T>(
  values: readonly T[],
  identity: (value: T) => string,
): Array<KeyedValue<T>> {
  const occurrences = new Map<string, number>();
  return values.map((value) => {
    const base = identity(value);
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    return { key: toOccurrenceKey(base, occurrence), value };
  });
}

/**
 * `next` with each entry whose key and value equal an entry of `previous` replaced by that entry,
 * so a list cached on entry identity redraws only what changed.
 */
export function keepKeyedValues<T>(
  next: ReadonlyArray<KeyedValue<T>>,
  previous: ReadonlyArray<KeyedValue<T>>,
): Array<KeyedValue<T>> {
  const kept = new Map(previous.map((entry) => [entry.key, entry]));
  return next.map((entry) => {
    const old = kept.get(entry.key);
    return old !== undefined && Object.is(old.value, entry.value) ? old : entry;
  });
}
