/** What several holders share, how many hold it, and how to undo it. */
export type Holds<K extends object> = WeakMap<K, { holders: number; undo: () => void }>;

/** Starts something for `subject` with its first holder, and undoes it when the last one lets go. */
export function hold<K extends object>(
  holds: Holds<K>,
  subject: K,
  start: () => () => void,
): () => void {
  const held = holds.get(subject) ?? { holders: 0, undo: start() };
  held.holders += 1;
  holds.set(subject, held);
  return () => {
    held.holders -= 1;
    if (held.holders > 0) return;
    holds.delete(subject);
    held.undo();
  };
}
