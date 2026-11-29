'use client';

import { useMemo } from 'react';
import { usePersistentState } from '../../core/provider.js';
import { createListCodec } from '../../utils/json-codec.js';
import type { CharacterGridCategory, CharacterGridCharacter } from './character-filter.js';

/** The characters chosen last, most recent first, and how to record a choice. */
interface RecentCharacters {
  characters: CharacterGridCharacter[];
  remember: (character: CharacterGridCharacter) => void;
}

const charListCodec = createListCodec((value): value is string => typeof value === 'string');

/** How many recent characters a grid keeps. */
const recentLimit = 16;

/**
 * The stored characters the categories offer, each once at its most recent place, at most
 * `recentLimit` of them, so any stored list, however it was written, builds a valid collection.
 */
function toRecentCharacters(
  stored: readonly string[],
  known: ReadonlyMap<string, CharacterGridCharacter>,
): CharacterGridCharacter[] {
  const recent = new Map<string, CharacterGridCharacter>();
  for (const char of stored) {
    if (recent.size === recentLimit) break;
    const character = known.get(char);
    if (character && !recent.has(char)) recent.set(char, character);
  }
  return [...recent.values()];
}

/**
 * The characters chosen last, kept through the provider's storage under `persistKey` (or for the
 * component's lifetime without one) as a list of characters. A stored character no category still
 * offers, or one stored again further down, is left out, and the list stops at `recentLimit`.
 */
export function useRecentCharacters(
  persistKey: string | undefined,
  categories: readonly CharacterGridCategory[],
): RecentCharacters {
  const [stored, setStored] = usePersistentState(persistKey, () => [], { codec: charListCodec });
  const known = useMemo(() => {
    const byChar = new Map<string, CharacterGridCharacter>();
    for (const character of categories.flatMap((category) => category.characters)) {
      if (!byChar.has(character.char)) byChar.set(character.char, character);
    }
    return byChar;
  }, [categories]);
  // One list while neither changes, so the sections built from it are kept too.
  const characters = useMemo(() => toRecentCharacters(stored, known), [stored, known]);
  return {
    characters,
    remember: (character) =>
      setStored((previous) => {
        const recent = new Set([character.char]);
        for (const char of previous) {
          if (known.has(char)) recent.add(char);
          if (recent.size === recentLimit) break;
        }
        return [...recent];
      }),
  };
}
