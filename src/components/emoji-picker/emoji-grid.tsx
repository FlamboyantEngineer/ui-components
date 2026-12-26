'use client';

import {
  createContext,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import {
  GridLayout,
  GridList,
  GridListItem,
  type Key,
  Size,
  Virtualizer,
} from '../../primitives/index.js';
import { FallbackImage } from '../../utils/fallback-image.js';
import { keepDrawnWhileHidden } from '../../utils/hidden-layout.js';
import {
  applySkinTone,
  type EmojiEntry,
  getEmojiKey,
  getEmojiLabel,
  type SkinTone,
} from './emoji-catalog.js';
import { emojiPickerHooks as hooks } from './emoji-picker-hooks.js';

interface EmojiGridProps extends BaseProps, RefProps<HTMLDivElement> {
  /** The visible label that names the grid. */
  label: string;
  entries: readonly EmojiEntry[];
  skinTone: SkinTone;
  onSelect: (entry: EmojiEntry) => void;
  /** Reports the entry under the pointer or keyboard focus. */
  onActiveChange: (entry: EmojiEntry) => void;
  renderEmoji?: ((unicode: string) => ReactNode) | undefined;
  gridRef: RefObject<HTMLDivElement | null>;
  /** Renders only the cells in view of the grid, which scrolls itself. Defaults to `true`. */
  virtualized?: boolean | undefined;
  /**
   * `first` focuses the grid's first emoji now, through React Aria's collection, so a virtualized
   * grid brings it into view even when it is not mounted; `onEntered` then reports it done.
   */
  focusOnEntry?: 'first' | undefined;
  onEntered?: (() => void) | undefined;
}

/** The grid props a picker shares between every grid it draws. */
export type EmojiGridOptions = Omit<EmojiGridProps, 'label' | 'entries' | keyof BaseProps>;

// Grid keys stay inside the picker, even at the grid's edges where React Aria lets them bubble,
// so they never reach shortcuts of the surface that owns it.
const gridKeys = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Enter',
  ' ',
]);

// Eight square cells a row with 2-pixel gaps, as the reference sheet draws the plain grid. Cells
// grow with the grid up to a bound: without one, a grid with no measured size (React Aria gives it an
// infinite width in tests) has cells of no finite height, and its content size never settles.
const virtualLayout = {
  minItemSize: new Size(28, 28),
  maxItemSize: new Size(64, 64),
  maxColumns: 8,
  minSpace: new Size(2, 2),
  preserveAspectRatio: true,
};

function stopGridKeys(event: KeyboardEvent) {
  if (gridKeys.has(event.key)) event.stopPropagation();
}

export function EmojiContent({
  entry,
  skinTone,
  renderEmoji,
}: Pick<EmojiGridProps, 'skinTone' | 'renderEmoji'> & { entry: EmojiEntry }) {
  if (entry.kind === 'custom') {
    // A custom emoji whose image fails shows its shortcode instead.
    return (
      <FallbackImage
        {...hooks.slot('image')}
        src={entry.emoji.src}
        alt=""
        loading="lazy"
        draggable={false}
        fallback={`:${entry.emoji.shortcode}:`}
      />
    );
  }
  const unicode = applySkinTone(entry.emoji, skinTone);
  return renderEmoji ? renderEmoji(unicode) : unicode;
}

/** What every cell draws its emoji with, read by the cells rather than passed to them. */
const EmojiCellContext = createContext<Pick<EmojiGridProps, 'skinTone' | 'renderEmoji'>>({
  skinTone: 'default',
});

/**
 * A cell's emoji in the grid's skin tone. The cells read the tone from context, so the grid's
 * collection keeps the same cell elements when the tone changes: React Aria does not rebuild it,
 * and only the cells drawn now render again.
 */
function EmojiCellContent({ entry }: { entry: EmojiEntry }) {
  const { skinTone, renderEmoji } = useContext(EmojiCellContext);
  return <EmojiContent entry={entry} skinTone={skinTone} renderEmoji={renderEmoji} />;
}

/**
 * The grid's cells, which depend on the entries alone, so a new skin tone or a parent render keeps
 * them and React Aria keeps the grid's collection.
 */
function useEmojiCells(
  entries: readonly EmojiEntry[],
  onActiveChange: EmojiGridProps['onActiveChange'],
) {
  return useMemo(
    () =>
      entries.map((entry) => (
        <GridListItem
          key={getEmojiKey(entry)}
          id={getEmojiKey(entry)}
          className={hooks.slotClass('cell')}
          textValue={getEmojiLabel(entry)}
          onHoverStart={() => onActiveChange(entry)}
        >
          <EmojiCellContent entry={entry} />
        </GridListItem>
      )),
    [entries, onActiveChange],
  );
}

/** One labelled grid of emoji; arrow keys move through it in two dimensions. */
export function EmojiGrid({
  label,
  entries,
  skinTone,
  onSelect,
  onActiveChange,
  renderEmoji,
  gridRef,
  virtualized = true,
  focusOnEntry,
  onEntered,
  className,
  ...rest
}: EmojiGridProps) {
  const labelId = useId();
  const [gridLayout] = useState(() => keepDrawnWhileHidden(new GridLayout<object>()));
  // Focus lands on the grid element, which React Aria moves to its first key on entry.
  useLayoutEffect(() => {
    if (!focusOnEntry) return;
    gridRef.current?.focus();
    onEntered?.();
  }, [focusOnEntry, gridRef, onEntered]);
  const byKey = useMemo(
    () => new Map(entries.map((entry) => [getEmojiKey(entry), entry])),
    [entries],
  );
  const choose = (key: Key) => {
    const entry = byKey.get(String(key));
    if (entry) onSelect(entry);
  };
  const cells = useEmojiCells(entries, onActiveChange);
  const cellContext = useMemo(() => ({ skinTone, renderEmoji }), [skinTone, renderEmoji]);
  const grid = (
    <GridList
      ref={gridRef}
      {...hooks.slot('grid', { virtualized })}
      aria-labelledby={labelId}
      layout="grid"
      onAction={choose}
      UNSTABLE_focusOnEntry={focusOnEntry}
    >
      {cells}
    </GridList>
  );
  return (
    <div
      {...rest}
      {...hooks.slot('section', { virtualized }, className)}
      onFocus={(event) => {
        const entry = byKey.get((event.target as HTMLElement).dataset.key ?? '');
        if (entry) onActiveChange(entry);
      }}
      onKeyDown={stopGridKeys}
    >
      <div {...hooks.slot('label')} id={labelId}>
        {label}
      </div>
      <EmojiCellContext value={cellContext}>
        {virtualized ? (
          <Virtualizer layout={gridLayout} layoutOptions={virtualLayout}>
            {grid}
          </Virtualizer>
        ) : (
          grid
        )}
      </EmojiCellContext>
    </div>
  );
}
