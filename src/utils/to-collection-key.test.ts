import { describe, expect, it } from 'vitest';
import {
  toCollectionItemKey,
  toCollectionKey,
  toColumnKey,
  toSectionKey,
} from './to-collection-key.js';
import { toKeyIdentity } from './to-key-identity.js';

describe('toCollectionKey', () => {
  it('UIC-COMPOSITION-4.1 keeps typed and whitespace-normalized collection keys distinct', () => {
    const keys = [1, '1', 'a b', 'ab', '', '["string","a b"]', '%5B', '\t\n'];
    const encoded = keys.map(toCollectionKey);
    expect(new Set(encoded).size).toBe(keys.length);
    expect(encoded.every((key) => !/\s/.test(key))).toBe(true);
  });

  it('UIC-COMPOSITION-4.1 encodes a plain key as it encodes one that needs escapes', () => {
    const keys = [1, -1.5, 1e21, Number.NaN, 'a', 'a b', '', 'é', '"', 'row-1_~.', '1', 'a\n', '%'];
    for (const key of keys) {
      expect(toCollectionKey(key), String(key)).toBe(encodeURIComponent(toKeyIdentity(key)));
    }
  });

  it('UIC-COMPOSITION-4.2 encodes an item id and leaves a missing one missing', () => {
    expect(toCollectionItemKey('a b')).toBe(toCollectionKey('a b'));
    expect(toCollectionItemKey(0)).toBe(toCollectionKey(0));
    expect(toCollectionItemKey(undefined)).toBeUndefined();
  });

  it('UIC-COMPOSITION-4.1 keeps a section, a column and an item with one id apart', () => {
    expect(new Set([toSectionKey('a'), toColumnKey('a'), toCollectionKey('a')]).size).toBe(3);
    expect(toSectionKey(undefined)).toBeUndefined();
  });
});
