import type { PersistentStateCodec } from './provider.js';

/**
 * Where components persist layout state (panel sizes, column widths, collapsed sections).
 * The library never touches browser storage itself; a host passes an adapter to `UiProvider`.
 */
export interface UiStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** An in-memory store: values last for the page session. This is the default. */
export function createMemoryStorage(initial?: Record<string, string>): UiStorage {
  const values = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

/** The safe wrapper of each storage, so calling `createSafeStorage` in a render keeps one adapter. */
const safeStorages = new WeakMap<UiStorage, UiStorage>();

/**
 * Wraps a storage that may throw (quota, privacy mode) so reads return null and writes are dropped.
 * The same storage always gets the same wrapper, so the provider keeps its adapter when the
 * component holding it renders again.
 */
export function createSafeStorage(storage: UiStorage): UiStorage {
  const known = safeStorages.get(storage);
  if (known) return known;
  const safe: UiStorage = {
    getItem(key) {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        storage.setItem(key, value);
      } catch {
        // Persistence is best effort.
      }
    },
    removeItem(key) {
      try {
        storage.removeItem(key);
      } catch {
        // Persistence is best effort.
      }
    },
  };
  safeStorages.set(storage, safe);
  return safe;
}

/** One lifetime of a state value, plain or persisted under a storage key. */
export interface StorageOwner {
  storage: UiStorage | undefined;
  key: string | undefined;
}

/** A persisted value as read, with the stored text it came from (`null` when nothing was stored). */
interface StoredRead<T> {
  value: T;
  raw: string | null;
}

/** The stored text under `key`, or `null` when there is none or the adapter throws (blocked storage). */
export function readStoredItem({ storage, key }: StorageOwner): string | null {
  if (key === undefined || storage === undefined) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

// Preserve the stored text so a delayed write during an adapter change can be detected.
export function readPersistentValue<T>(
  owner: StorageOwner,
  initialValue: T | (() => T),
  codec: PersistentStateCodec<T>,
): StoredRead<T> {
  return parseStoredText(readStoredItem(owner), initialValue, codec);
}

/** The value a stored text stands for: the initial one without a text or with an unreadable one. */
export function parseStoredText<T>(
  raw: string | null,
  initialValue: T | (() => T),
  codec: PersistentStateCodec<T>,
): StoredRead<T> {
  const fallback = () =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a function initial value is the lazy initializer for T
    typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
  if (raw === null) return { value: fallback(), raw };
  try {
    return { value: codec.parse(raw), raw };
  } catch {
    return { value: fallback(), raw };
  }
}
