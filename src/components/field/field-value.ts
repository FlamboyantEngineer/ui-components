// Value comparisons shared by the field state, its history and its menu.

import { isDate } from '../../utils/is-date.js';
import { isPlainRecord } from '../../utils/is-plain-record.js';

/**
 * Keys already built, by object: field values are immutable, and a large one (a document) is
 * compared several times per change, so each object is walked once.
 */
const objectKeys = new WeakMap<object, string>();

/** Numbers for objects compared by identity, as their entries say nothing of their content. */
const identities = new WeakMap<WeakKey, number>();
let identityCount = 0;

function toIdentityKey(value: WeakKey): string {
  let identity = identities.get(value);
  if (identity === undefined) {
    identityCount += 1;
    identity = identityCount;
    identities.set(value, identity);
  }
  return `ref:${identity}`;
}

// oxlint-disable-next-line quality/no-object-parameters -- keys any object a field holds by its entries or identity
function toObjectKey(value: object): string {
  if (Array.isArray(value)) return `[${value.map(toFieldValueKey).join(',')}]`;
  if (isDate(value)) {
    const time = value.getTime();
    return Number.isNaN(time) ? 'date:invalid' : `date:${new Date(time).toISOString()}`;
  }
  // Built-ins and class instances can have state outside their entries. Compare them by identity.
  if (!isPlainRecord(value)) return toIdentityKey(value);
  const entries = Object.entries(value).sort(([left], [right]) => (left < right ? -1 : 1));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${toFieldValueKey(entry)}`).join(',')}}`;
}

/**
 * A string that is the same for structurally equal values: key order and object identity do not
 * count for arrays and plain objects. Other objects (a map, a set, a file) are equal only to
 * themselves.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- compares values of any type by identity or structure.
export function toFieldValueKey(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'bigint') return `bigint:${String(value)}`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? String(value);
  if (isDate(value)) return toObjectKey(value);
  let key = objectKeys.get(value);
  if (key === undefined) {
    key = toObjectKey(value);
    objectKeys.set(value, key);
  }
  return key;
}

/** Whether two field values are equal by structure: key order and object identity do not count. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- compares values of any type by identity or structure.
export function isFieldValueEqual(left: unknown, right: unknown): boolean {
  return Object.is(left, right) || toFieldValueKey(left) === toFieldValueKey(right);
}
