/** A sample record's keys typed as its own key names; each key is checked against the record. */
export function namesOf<T extends object>(record: T): Array<Extract<keyof T, string>> {
  return Object.keys(record).filter((name): name is Extract<keyof T, string> => name in record);
}

/** A sample record's entries with keys typed as its own key names. */
export function entriesOf<K extends string, V>(record: Readonly<Record<K, V>>): Array<[K, V]> {
  return namesOf(record).map((name) => [name, record[name]]);
}
