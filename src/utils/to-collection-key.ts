import type { Key } from '../core/props.js';
import { toKeyIdentity } from './to-key-identity.js';

/** What a table column's collection key starts with; an encoded key never holds a colon. */
export const columnKeyPrefix = 'column:';

/** The text of a key that needs no escape, in JSON or in a URL component. */
const plainKey = /^[\w.~-]*$/;

/** Encodes typed keys without whitespace for collection primitives that normalize DOM ids. */
export function toCollectionKey(key: Key): string {
  const text = String(key);
  // The same text as below, about ten times faster: every row encodes its key on each render.
  if (plainKey.test(text)) return `%5B%22${typeof key}%22%2C%22${text}%22%5D`;
  return encodeURIComponent(toKeyIdentity(key));
}

/**
 * The collection key of a section. React Aria keeps a collection's sections and items under one set
 * of keys, so a section takes a prefix that no encoded item key holds (they never hold a colon):
 * a section and an item may then share an id. An undefined id stays undefined.
 */
export function toSectionKey(id: Key): string;
export function toSectionKey(id: Key | undefined): string | undefined;
export function toSectionKey(id: Key | undefined): string | undefined {
  return id === undefined ? undefined : `section:${toCollectionKey(id)}`;
}

/** The collection key of a table column, which shares one set of keys with the table's rows. */
export function toColumnKey(id: Key): string {
  return `${columnKeyPrefix}${toCollectionKey(id)}`;
}

/**
 * The collection key a library collection item hands its primitive for its optional `id`. Each
 * item encodes its own `id`, so one rendered through a host component (React Aria's reuse
 * pattern) keeps the key its collection's selection, disabled keys and panels are encoded to.
 */
export function toCollectionItemKey(id: Key | undefined): string | undefined {
  return id === undefined ? undefined : toCollectionKey(id);
}
