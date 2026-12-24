# Stable Keys

`assignOccurrenceKeys` gives repeated render values React keys that follow their content rather than their position in the list. The helpers are internal: the package does not export them.

## UIC-STABLE-KEYS-1 - Occurrence keys

### UIC-STABLE-KEYS-1.1 - Identity and occurrence

`assignOccurrenceKeys(values, identity)` shall return each value, in order, with the key `<identity>:<n>`, where `n` counts the earlier values with the same identity from zero. Keys are unique within the list, independent of where unequal values sit, and the input is left unchanged. `toOccurrenceKey(identity, n)` returns the same key, so a caller can name the entry it is about to add (such as the chip a filter bar opens) without rebuilding the format.

Implementation: `src/utils/stable-keys.ts`
Verification: `src/utils/stable-keys.test.tsx`

### UIC-STABLE-KEYS-1.2 - State follows content

Rendered under these keys, an entry shall keep its component state when other entries are inserted before it or removed.

Implementation: `src/utils/stable-keys.ts`
Verification: `src/utils/stable-keys.test.tsx`

### UIC-STABLE-KEYS-1.3 - Kept entries

`keepKeyedValues(next, previous)` shall return `next` with each entry whose key and value equal (`Object.is`) an entry of `previous` replaced by that earlier entry object, so a list that caches its items on entry identity redraws only the entries that changed.

Implementation: `src/utils/stable-keys.ts`
Verification: `src/utils/stable-keys.test.tsx`
