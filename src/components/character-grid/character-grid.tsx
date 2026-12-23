'use client';

import {
  type KeyboardEvent,
  memo,
  type RefObject,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks, measuredProperty, type MeasuredStyle } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, pickerStrings } from '../../core/strings/index.js';
import { GridList, GridListHeader, GridListItem, GridListSection } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement } from '../../utils/is-element.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStoreValue } from '../../utils/use-store-value.js';
import { createValueStore, type ValueStore } from '../../utils/value-store.js';
import { SearchField } from '../search-field/search-field.js';
import {
  type CharacterGridCategory,
  type CharacterGridCharacter,
  filterCharacterCategories,
  formatCharacterCode,
  formatCodePoints,
} from './character-filter.js';
import { useRecentCharacters } from './use-recent-characters.js';

export type { CharacterGridCategory, CharacterGridCharacter } from './character-filter.js';

export interface CharacterGridProps
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /** The characters on offer, one section per category, in order. */
  categories: readonly CharacterGridCategory[];
  /** Called with the character the reader chooses. */
  onSelect: (character: CharacterGridCharacter) => void;
  /** The recently chosen characters, most recent first (controlled). */
  recentCharacters?: readonly string[] | undefined;
  /** Called after a choice with the updated recent characters, most recent first. */
  onRecentCharactersChange?: ((recent: string[]) => void) | undefined;
  /** Keeps the recently chosen characters in the provider's storage under this key, uncontrolled. */
  persistKey?: string | undefined;
  /** Focuses the search field when the grid mounts. */
  autoFocus?: boolean | undefined;
  /** The font the characters show in, such as the font of the text they go into. */
  fontFamily?: string | undefined;
  /** The font weight the characters show in, such as that of the text they go into (`700`). */
  fontWeight?: string | number | undefined;
  /** The font style the characters show in, such as `italic`. */
  fontStyle?: string | undefined;
  /** The CSS color the characters show in, such as the color of the text they go into. */
  color?: string | undefined;
  /** How many cells make a row of each section. Without it, the host's stylesheet decides. */
  columns?: number | undefined;
}

interface CharacterSection {
  key: string;
  label: string;
  characters: readonly CharacterGridCharacter[];
}

const hooks = createHooks('character-grid', [
  'search',
  'grid',
  'section',
  'heading',
  'cell',
  'message',
  'preview',
  'preview-char',
  'preview-name',
  'preview-code',
]);

// Grid keys stay inside the grid, even at its edges where React Aria lets them bubble, so they
// never reach the menu or toolbar that holds it.
const gridKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);

function keepGridKeys(event: KeyboardEvent<HTMLElement>) {
  if (gridKeys.has(event.key)) event.stopPropagation();
}

type CharacterFont = Pick<CharacterGridProps, 'fontFamily' | 'fontWeight' | 'fontStyle' | 'color'>;

/**
 * The caller's font and color for the characters, published once on the root as documented
 * properties (`--ui-character-grid-font-family` and the others) for the host stylesheet to apply
 * to the cells and the preview; only the values given.
 */
function toFontProperties(font: CharacterFont): MeasuredStyle | undefined {
  const properties: Array<[string, string | number | undefined]> = [
    ['character-grid-font-family', font.fontFamily],
    [
      'character-grid-font-weight',
      font.fontWeight === undefined ? undefined : String(font.fontWeight),
    ],
    ['character-grid-font-style', font.fontStyle],
    ['character-grid-color', font.color],
  ];
  const style: MeasuredStyle = {};
  for (const [name, value] of properties) {
    if (value !== undefined && value !== '') Object.assign(style, measuredProperty(name, value));
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

/** How many matches a search shows at most, best first in the categories' order, as the emoji picker does. */
const searchLimit = 60;

/**
 * The grid's element, and the capture handler by which Down from the search field moves to the
 * first cell: a search field with a key handler of its own would keep Escape from closing the
 * surface around it.
 */
function useMoveToGrid() {
  const gridRef = useRef<HTMLDivElement>(null);
  const moveToGrid = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (!isElement(target)) return;
    if (event.key !== 'ArrowDown' || isComposingKey(event.nativeEvent)) return;
    if (!target.closest(`.${hooks.slotClass('search')}`)) return;
    event.preventDefault();
    gridRef.current?.querySelector<HTMLElement>(`.${hooks.slotClass('cell')}`)?.focus();
  };
  return { gridRef, moveToGrid };
}

function getCellKey(section: string, char: string): string {
  return encodeURIComponent(JSON.stringify([section, char]));
}

/**
 * The decorative preview of the character last hovered or focused, or else the first one shown
 * (the one Enter in the search chooses): itself, its name and code. It reads the active character
 * from a store, so a hover re-renders the preview alone, not the grid. With no character shown it
 * is left out.
 */
function CharacterPreview({
  active,
  first,
}: {
  active: ValueStore<CharacterGridCharacter | null>;
  first: CharacterGridCharacter | undefined;
}) {
  const character = useStoreValue(active) ?? first;
  if (!character) return null;
  return (
    <div {...hooks.slot('preview')} aria-hidden="true">
      <span {...hooks.slot('preview-char')}>{character.char}</span>
      <span {...hooks.slot('preview-name')}>{character.name}</span>
      <span {...hooks.slot('preview-code')}>{formatCodePoints(character.char)}</span>
    </div>
  );
}

interface CharacterSectionsProps extends Pick<
  AriaLabellingProps,
  'aria-label' | 'aria-labelledby'
> {
  sections: readonly CharacterSection[];
  columns: number | undefined;
  gridRef: RefObject<HTMLDivElement | null>;
  onAction: (key: Key) => void;
  onActiveChange: (character: CharacterGridCharacter) => void;
}

/**
 * The grid list: one section per category, headed by its label, one cell per character. Every cell is
 * drawn, so the list is skipped while its props stay the same.
 */
const CharacterSections = memo(function CharacterSections({
  sections,
  columns,
  gridRef,
  onAction,
  onActiveChange,
  ...labelling
}: CharacterSectionsProps) {
  return (
    <GridList
      ref={gridRef}
      className={hooks.slotClass('grid')}
      {...labelling}
      layout="grid"
      onAction={onAction}
    >
      {sections.map((section) => (
        <GridListSection
          key={section.key}
          id={toCollectionKey(section.key)}
          className={hooks.slotClass('section')}
          style={
            columns === undefined
              ? undefined
              : { gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))` }
          }
        >
          <GridListHeader className={hooks.slotClass('heading')}>{section.label}</GridListHeader>
          {section.characters.map((character) => (
            <GridListItem
              key={getCellKey(section.key, character.char)}
              id={getCellKey(section.key, character.char)}
              className={hooks.slotClass('cell')}
              textValue={character.name}
              onHoverStart={() => onActiveChange(character)}
            >
              <span title={`${character.char} ${formatCharacterCode(character.char)}`}>
                {character.char}
              </span>
            </GridListItem>
          ))}
        </GridListSection>
      ))}
    </GridList>
  );
});

/** The first `limit` characters of the categories, in order; categories left empty are dropped. */
function limitMatches(
  categories: readonly CharacterGridCategory[],
  limit: number,
): CharacterGridCategory[] {
  let left = limit;
  return categories.flatMap((category) => {
    if (left <= 0) return [];
    const characters = category.characters.slice(0, left);
    left -= characters.length;
    return characters.length === category.characters.length
      ? [category]
      : [{ ...category, characters }];
  });
}

/** The sections shown: recent characters first while nothing is searched, else the matches. */
function useSections(
  categories: readonly CharacterGridCategory[],
  query: string,
  recent: readonly CharacterGridCharacter[],
) {
  const { recentCharacters } = useText(commonStrings, pickerStrings);
  return useMemo(() => {
    const shown: CharacterSection[] = limitMatches(
      filterCharacterCategories(categories, query),
      query.trim() === '' ? Infinity : searchLimit,
    ).map((category) => ({ key: `category-${category.id}`, ...category }));
    if (query.trim() === '' && recent.length > 0) {
      shown.unshift({ key: 'recent', label: recentCharacters, characters: recent });
    }
    const byKey = new Map<Key, CharacterGridCharacter>();
    shown.forEach((section) => {
      for (const character of section.characters)
        byKey.set(getCellKey(section.key, character.char), character);
    });
    return { sections: shown, byKey };
  }, [categories, query, recent, recentCharacters]);
}

/** Chooses the character of a cell's key, through one function for the memoized list. */
function useKeyChoice(
  byKey: ReadonlyMap<Key, CharacterGridCharacter>,
  choose: (character: CharacterGridCharacter | undefined) => void,
) {
  const latest = useLatest((key: Key) => choose(byKey.get(key)));
  return useCallback((key: Key) => latest.current(key), [latest]);
}

/**
 * A searchable grid of characters, such as symbols to insert, grouped in the caller's categories:
 * one React Aria grid list whose sections are headed by category, moved through with the arrow keys
 * in two dimensions. The search matches names and code points, the recently chosen characters lead
 * the grid (kept through the provider's storage), and a preview names the hovered or focused one, or the first one shown.
 */
export function CharacterGrid({
  ref,
  categories,
  onSelect,
  recentCharacters,
  onRecentCharactersChange,
  persistKey,
  autoFocus = false,
  fontFamily,
  fontWeight,
  fontStyle,
  color,
  columns,
  className,
  id,
  ...rest
}: CharacterGridProps) {
  const strings = useText(commonStrings, pickerStrings);
  const [query, setQuery] = useState('');
  const [active] = useState(() => createValueStore<CharacterGridCharacter | null>(null));
  const { characters: recent, choose } = useRecentCharacters(
    { recent: recentCharacters, onRecentChange: onRecentCharactersChange, persistKey, onSelect },
    categories,
  );
  const { sections, byKey } = useSections(categories, query, recent);
  const { gridRef, moveToGrid } = useMoveToGrid();
  const chooseKey = useKeyChoice(byKey, choose);
  const labelledBy = rest['aria-labelledby'];
  const label = labelledBy ? undefined : (rest['aria-label'] ?? strings.characterGrid);
  return (
    <div
      ref={ref}
      {...hooks.root({ className, props: rest, data: { searching: query.trim() !== '' } })}
      style={toFontProperties({ fontFamily, fontWeight, fontStyle, color })}
      id={id}
      role="group"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={rest['aria-describedby']}
      aria-details={rest['aria-details']}
      onFocus={(event) => {
        const character = byKey.get((event.target as HTMLElement).dataset.key ?? '');
        if (character) active.set(character);
      }}
      onKeyDownCapture={moveToGrid}
      onKeyDown={keepGridKeys}
    >
      <SearchField
        className={hooks.slotClass('search')}
        label={strings.searchCharacters}
        isReadOnly={false}
        placeholder={strings.searchCharacters}
        size="sm"
        value={query}
        onChange={(text) => {
          // The preview follows the first match, the one Enter chooses, until a cell is reached.
          active.set(null);
          setQuery(text);
        }}
        onSubmit={() => choose(sections[0]?.characters[0])}
        autoFocus={autoFocus}
      />
      {sections.length === 0 ? (
        <div {...hooks.slot('message')} role="status">
          {strings.noResults}
        </div>
      ) : (
        <CharacterSections
          aria-label={label}
          aria-labelledby={labelledBy}
          sections={sections}
          columns={columns}
          gridRef={gridRef}
          onAction={chooseKey}
          onActiveChange={active.set}
        />
      )}
      <CharacterPreview active={active} first={sections[0]?.characters[0]} />
    </div>
  );
}
