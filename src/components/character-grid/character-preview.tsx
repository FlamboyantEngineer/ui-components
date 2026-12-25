'use client';

import { useMemo } from 'react';
import { useStoreValue } from '../../utils/use-store-value.js';
import type { ValueStore } from '../../utils/value-store.js';
import { type CharacterGridCharacter, formatCodePoints } from './character-filter.js';
import { characterGridHooks as hooks } from './character-grid-hooks.js';

export interface CharacterSection {
  key: string;
  label: string;
  characters: readonly CharacterGridCharacter[];
}

/**
 * The decorative preview of the character last hovered or focused while the grid shows it, or else
 * the first one shown (the one Enter in the search chooses): itself, its name and code. It reads
 * the active character from a store, so a hover re-renders the preview alone, not the grid. With no
 * character shown it is left out.
 */
export function CharacterPreview({
  active,
  sections,
}: {
  active: ValueStore<CharacterGridCharacter | null>;
  sections: readonly CharacterSection[];
}) {
  const shown = useMemo(
    () =>
      new Map(sections.flatMap(({ characters }) => characters.map((entry) => [entry.char, entry]))),
    [sections],
  );
  const last = useStoreValue(active);
  const character = (last && shown.get(last.char)) ?? sections[0]?.characters[0];
  if (!character) return null;
  return (
    <div {...hooks.slot('preview')} aria-hidden="true">
      <span {...hooks.slot('preview-char')}>{character.char}</span>
      <span {...hooks.slot('preview-name')}>{character.name}</span>
      <span {...hooks.slot('preview-code')}>{formatCodePoints(character.char)}</span>
    </div>
  );
}
