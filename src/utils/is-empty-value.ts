/** Whether a value is nullish, blank text or an empty list. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- this is the boundary reader: it checks an unchecked value and returns a typed one.
export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  return Array.isArray(value) && value.length === 0;
}
