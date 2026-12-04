/** The keys of a sample record as its own key names; each key is checked against the record. */
export function namesOf<T extends object>(record: T): Array<Extract<keyof T, string>> {
  return Object.keys(record).filter((name): name is Extract<keyof T, string> => name in record);
}

/** The picked value when it is one of the options, otherwise the fallback. */
export function readChoice<const T extends string>(
  options: readonly T[],
  value: string | number | null,
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}
