'use client';

import {
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useUiStrings } from '../../core/provider.js';
import { GridList, GridListHeader, GridListItem, GridListSection } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement } from '../../utils/is-element.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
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
  /** Keeps the recently chosen characters in the provider's storage under this key. */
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

/** The caller's font and color for the characters, as the cells and the preview show them. */
function toFontStyle(font: CharacterFont): CSSProperties | undefined {
  const entries = Object.entries(font).filter(([, value]) => value !== undefined && value !== '');
  return entries.length > 0 ? (Object.fromEntries(entries) as CSSProperties) : undefined;
}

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
  font,
}: {
  active: ValueStore<CharacterGridCharacter | null>;
  first: CharacterGridCharacter | undefined;
  font: CSSProperties | undefined;
}) {
  const character = useStoreValue(active) ?? first;
  if (!character) return null;
  return (
    <div {...hooks.slot('preview')} aria-hidden="true">
      <span {...hooks.slot('preview-char')} style={font}>
        {character.char}
      </span>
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
  font: CSSProperties | undefined;
  columns: number | undefined;
  gridRef: RefObject<HTMLDivElement | null>;
  onAction: (key: Key) => void;
  onActiveChange: (character: CharacterGridCharacter) => void;
}

/** The grid list: one section per category, headed by its label, one cell per character. */
function CharacterSections({
  sections,
  font,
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
              style={font}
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
}

/** The sections shown: recent characters first while nothing is searched, else the matches. */
function useSections(
  categories: readonly CharacterGridCategory[],
  query: string,
  recent: readonly CharacterGridCharacter[],
) {
  const { recentCharacters } = useUiStrings();
  return useMemo(() => {
    const shown: CharacterSection[] = filterCharacterCategories(categories, query).map(
      (category) => ({ key: `category-${category.id}`, ...category }),
    );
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
  const font = toFontStyle({ fontFamily, fontWeight, fontStyle, color });
  const strings = useUiStrings();
  const [query, setQuery] = useState('');
  const [active] = useState(() => createValueStore<CharacterGridCharacter | null>(null));
  const recent = useRecentCharacters(persistKey, categories);
  const { sections, byKey } = useSections(categories, query, recent.characters);
  const { gridRef, moveToGrid } = useMoveToGrid();
  const labelledBy = rest['aria-labelledby'];
  const label = labelledBy ? undefined : (rest['aria-label'] ?? strings.characterGrid);
  const choose = (character: CharacterGridCharacter | undefined) => {
    if (!character) return;
    recent.remember(character);
    onSelect(character);
  };
  return (
    <div
      ref={ref}
      {...hooks.root({ className, props: rest, data: { searching: query.trim() !== '' } })}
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
          font={font}
          columns={columns}
          gridRef={gridRef}
          onAction={(key) => choose(byKey.get(key))}
          onActiveChange={active.set}
        />
      )}
      <CharacterPreview active={active} first={sections[0]?.characters[0]} font={font} />
    </div>
  );
}
