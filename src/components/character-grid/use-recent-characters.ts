'use client';

import { useMemo } from 'react';
import { createListCodec } from '../../utils/json-codec.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import type { CharacterGridCategory, CharacterGridCharacter } from './character-filter.js';

/** The characters chosen last, most recent first, and how to choose one, which records it. */
interface RecentCharacters {
  characters: CharacterGridCharacter[];
  /** Records the character, if any, and reports it to the grid's `onSelect`. */
  choose: (character: CharacterGridCharacter | undefined) => void;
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

/** Where a grid's recent characters live: the owner's list, or the grid's own store. */
interface RecentCharacterOptions {
  /** The owner's list (controlled), most recent first. */
  recent: readonly string[] | undefined;
  /** Called with the updated list after a choice. */
  onRecentChange: ((recent: string[]) => void) | undefined;
  /** Where the grid keeps its own list in the provider's storage, when uncontrolled. */
  persistKey: string | undefined;
  /** Receives each chosen character after it is recorded. */
  onSelect: (character: CharacterGridCharacter) => void;
}

/**
 * The characters chosen last: the owner's list, or else kept through the provider's storage under
 * `persistKey` (or for the component's lifetime without one) as a list of characters. A character
 * no category still offers, or one listed again further down, is left out, and the list stops at
 * `recentLimit`.
 */
export function useRecentCharacters(
  { recent: owned, onRecentChange, persistKey, onSelect }: RecentCharacterOptions,
  categories: readonly CharacterGridCategory[],
): RecentCharacters {
  const [stored, setStored] = usePersistedValue<readonly string[]>({
    value: owned,
    defaultValue: () => [],
    persistKey,
    codec: charListCodec,
  });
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
    choose: (character) => {
      if (!character) return;
      const recent = new Set([character.char]);
      for (const char of stored) {
        if (recent.size === recentLimit) break;
        if (known.has(char)) recent.add(char);
      }
      const next = [...recent];
      setStored(next);
      onRecentChange?.(next);
      onSelect(character);
    },
  };
}
