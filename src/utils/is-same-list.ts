/** Whether two lists hold the same values (`Object.is`), in the same order; never without `before`. */
export function isSameList<T>(before: readonly T[] | undefined, now: readonly T[]): boolean {
  return (
    before !== undefined &&
    before.length === now.length &&
    before.every((value, index) => Object.is(value, now[index]))
  );
}
