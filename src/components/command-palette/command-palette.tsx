'use client';

import { type KeyboardEvent, useLayoutEffect, useMemo, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { DataSlotNames } from '../../core/data-slot-names.js';
import type { OpenStateProps } from '../../core/events.js';
import { SearchGlyph } from '../../core/glyphs.js';
import { splitDataAttributes } from '../../core/hooks.js';
import { AvailableLoadingBoundary } from '../../core/loading-boundary.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import {
  Autocomplete,
  Dialog,
  Input,
  MenuContext,
  Modal as AriaModal,
  ModalOverlay,
  SearchField,
} from '../../primitives/index.js';
import { FilterNotice, FilterStatus } from '../../utils/filter-status.js';
import { leaveComposingSearchKeys } from '../../utils/is-composing-key.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useOpenListVirtualization } from '../../utils/use-open-list-virtualization.js';
import { useOpener } from '../../utils/use-opener.js';
import { useOpeningCount } from '../../utils/use-opening-count.js';
import { useTextFilter } from '../../utils/use-text-filter.js';
import { Menu, type MenuProps, type MenuSize, prefixMenuDataSlots } from '../menu/menu.js';
import { useLayerZIndex, usePortalContainer, useStackedLayer } from '../portal/portal.js';
import { matchesChord, type ShortcutChord, useShortcut } from '../shortcut/shortcut.js';
import type { CommandPaletteEntry, CommandPaletteFilter } from './command-palette-entries.js';
import { useReturnFocusOnClose } from './command-palette-focus.js';
import { commandPaletteHooks as hooks } from './command-palette-hooks.js';
import { CommandPageHeader, useCommandPages } from './command-palette-pages.js';

export type {
  CommandPaletteEntry,
  CommandPaletteFilter,
  CommandPaletteItem,
  CommandPaletteSection,
} from './command-palette-entries.js';

export interface CommandPaletteProps
  extends
    RefProps<HTMLDivElement>,
    OpenStateProps,
    Pick<MenuProps, 'children' | 'onAction' | 'loadingState' | 'emptyState'>,
    BaseProps {
  /**
   * The commands as data, used when there are no `children`: menu entries whose commands may carry
   * search `keywords` and open a page of further `commands`.
   */
  items?: readonly CommandPaletteEntry[] | undefined;
  /** The ids of the branch commands opened from the first page, controlled. */
  path?: readonly Key[] | undefined;
  /** The page path each opening starts from, uncontrolled. Defaults to the first page. */
  defaultPath?: readonly Key[] | undefined;
  /** Called with the new page path when the reader opens a page or goes back. */
  onPathChange?: ((path: Key[]) => void) | undefined;
  /** Names the dialog. Defaults to the provider's `commandPalette` string. */
  'aria-label'?: string | undefined;
  /** The search field's text, controlled. */
  inputValue?: string | undefined;
  /** The search field's text at each opening, uncontrolled. Defaults to empty. */
  defaultInputValue?: string | undefined;
  /** Called with the search field's text as the reader types. */
  onInputChange?: ((value: string) => void) | undefined;
  /**
   * Keeps the commands whose label or a keyword matches what was typed, in their order. Defaults to
   * ranking the matches, ignoring case and accents; `null` shows the commands as given, already
   * filtered.
   */
  filter?: CommandPaletteFilter | null | undefined;
  /**
   * The chord that opens the palette from anywhere in the document, and closes it from inside.
   * Defaults to `Ctrl+K` (Command+K on macOS); `null` registers none.
   */
  shortcut?: ShortcutChord | null | undefined;
  /** Hints and names the search field. Defaults to the provider's `searchCommands` string. */
  placeholder?: string | undefined;
  /** Row density of the commands. Defaults to `md`. */
  size?: MenuSize | undefined;
  /**
   * Renders only the commands in view as the panel scrolls. Defaults to doing so
   * on a page of more than 100 commands of `items`; `false` always renders every command, `true`
   * always virtualizes (commands given as children too).
   */
  virtualized?: boolean | undefined;
}

type CommandPaletteDialogProps = Omit<
  CommandPaletteProps,
  'isOpen' | 'defaultOpen' | 'onOpenChange' | 'className' | `data-${string}`
> & {
  /** False while the dialog leaves: its chord then reaches the document and opens it again. */
  isOpen: boolean;
  close: () => void;
};

/** Its list's parts are named as cmdk's: `command-list`, `command-item` (UIC-COMMAND-PALETTE-3.3). */
const commandSlotNames = prefixMenuDataSlots({
  to: 'command',
  parts: { content: 'list', label: null },
});

/**
 * The dialog: a search field over a menu of commands (React Aria `Autocomplete`). Focus stays in
 * the field while the arrow keys move through the commands; each opening starts from
 * `defaultInputValue`.
 */
function CommandPaletteDialog({
  id,
  'aria-label': label,
  inputValue,
  defaultInputValue,
  onInputChange,
  filter,
  shortcut,
  placeholder,
  emptyState,
  isOpen,
  close,
  items,
  path,
  defaultPath,
  onPathChange,
  onAction,
  virtualized,
  ...menu
}: CommandPaletteDialogProps) {
  const strings = useText(commonStrings, contentStrings);
  const { contains } = useTextFilter();
  const [query, setQuery] = useControllableState(
    inputValue,
    defaultInputValue ?? '',
    onInputChange,
  );
  const pages = useCommandPages({
    items,
    path,
    defaultPath,
    onPathChange,
    query,
    setQuery,
    filter,
    onAction,
  });
  const hint = placeholder ?? strings.searchCommands;
  const dialogRef = useRef<HTMLElement>(null);
  useOpener({ dialogRef, container: usePortalContainer() });
  const inputRef = usePageFocus(pages.pages.length);
  const menuContext = useMemo(() => ({ onClose: close }), [close]);
  const onKeyDownCapture = createDialogKeys({ isOpen, shortcut, close, pages });
  // Decided by the page as it opens, not the matches: a list that switched while the reader types
  // or as commands arrive would mount a new menu under the field.
  const isLong = useOpenListVirtualization(pages.commandCount, { view: pages.path });
  const isVirtualized = virtualized ?? isLong;
  return (
    <Dialog
      ref={dialogRef}
      id={id}
      aria-label={label ?? strings.commandPalette}
      {...hooks.slot('dialog', { virtualized: isVirtualized })}
      render={(props) => <section {...props} onKeyDownCapture={onKeyDownCapture} />}
    >
      {/* Its own place to work while the page beneath loads. */}
      <AvailableLoadingBoundary>
        <CommandPageHeader pages={pages.pages} onBack={pages.back} />
        <Autocomplete
          inputValue={query}
          onInputChange={setQuery}
          filter={pages.usesOwnFilter && filter !== null ? (filter ?? contains) : undefined}
        >
          <FilterStatus>
            <SearchField {...hooks.slot('search')} aria-label={hint} autoFocus>
              <Glyph icon={SearchGlyph} className={hooks.slotClass('search-icon')} />
              <Input ref={inputRef} {...hooks.slot('search-input')} placeholder={hint} />
            </SearchField>
            <MenuContext value={menuContext}>
              <CommandList
                menu={menu}
                pages={pages}
                emptyState={emptyState}
                isVirtualized={isVirtualized}
              />
            </MenuContext>
          </FilterStatus>
        </Autocomplete>
      </AvailableLoadingBoundary>
    </Dialog>
  );
}

/** The commands of the open page, as cmdk names its parts, all of them or those in view. */
function CommandList({
  menu,
  pages,
  emptyState,
  isVirtualized,
}: {
  menu: Omit<MenuProps, 'items' | 'onAction' | 'emptyState'>;
  pages: ReturnType<typeof useCommandPages>;
  emptyState: CommandPaletteProps['emptyState'];
  isVirtualized: boolean;
}) {
  const strings = useText(commonStrings, contentStrings);
  const empty = emptyState === undefined ? strings.noResults : emptyState;
  const emptyElement = useMemo(
    () => (
      <span {...hooks.slot('empty')}>
        <FilterNotice>{empty}</FilterNotice>
      </span>
    ),
    [empty],
  );
  return (
    <DataSlotNames names={commandSlotNames}>
      <Menu
        {...menu}
        aria-label={pages.pages.at(-1)?.label}
        items={pages.menuItems}
        onAction={pages.onAction}
        highlightMatches
        emptyState={emptyElement}
        virtualized={isVirtualized}
      />
    </DataSlotNames>
  );
}

/**
 * The dialog's keys, seen before the field, which would otherwise keep them: the Enter that
 * confirms an input method candidate runs no command, Escape and Backspace on an empty field of an
 * inner page go back, and the palette's chord closes it.
 */
function createDialogKeys(options: {
  isOpen: boolean;
  shortcut: ShortcutChord | null | undefined;
  close: () => void;
  pages: { onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => void };
}) {
  const { isOpen, shortcut, close, pages } = options;
  return (event: KeyboardEvent<HTMLElement>) => {
    leaveComposingSearchKeys(event);
    if (event.isPropagationStopped()) return;
    pages.onKeyDownCapture(event);
    if (event.isPropagationStopped()) return;
    const { nativeEvent } = event;
    if (!isOpen || !shortcut || nativeEvent.isComposing) return;
    if (!matchesChord(nativeEvent, shortcut)) return;
    event.preventDefault();
    event.stopPropagation();
    // The chord still held after opening the palette repeats: it neither closes it nor reaches the browser.
    if (!event.repeat) close();
  };
}

/** Returns focus to the search field after the reader opens a page or goes back. */
function usePageFocus(depth: number) {
  const inputRef = useRef<HTMLInputElement>(null);
  const depthRef = useRef(depth);
  useLayoutEffect(() => {
    if (depthRef.current === depth) return;
    depthRef.current = depth;
    inputRef.current?.focus();
  }, [depth]);
  return inputRef;
}

/**
 * A command palette: a modal dialog holding a search field and the commands it narrows (React Aria
 * `ModalOverlay`, `Dialog`, `Autocomplete` and the library `Menu`). A document-wide chord opens it;
 * running a command, Escape on an empty field or a press outside closes it, and focus returns to
 * where it was.
 */
export function CommandPalette({
  ref,
  isOpen,
  defaultOpen,
  onOpenChange,
  shortcut = 'Ctrl+K',
  size = 'md',
  className,
  ...rest
}: CommandPaletteProps) {
  const [open, setOpen] = useControllableState(isOpen, defaultOpen ?? false, onOpenChange);
  // A dialog keyed by the count starts afresh at each opening, even when the overlay was still
  // leaving and kept the previous dialog mounted.
  const opening = useOpeningCount(open);
  const zIndex = useLayerZIndex(useStackedLayer('modal'));
  const [, dialogProps] = splitDataAttributes(rest);
  const changeOpen = (next: boolean) => {
    if (next !== open) setOpen(next);
  };
  // Document-wide, from fields too: one press opens one palette, the one registered last.
  useShortcut(shortcut, () => changeOpen(true), {
    isGlobal: true,
    allowsEditable: true,
    allowsReserved: true,
  });
  const [overlayRef, rootRefs] = useForwardedRef(ref);
  useReturnFocusOnClose(open, overlayRef);
  return (
    <ModalOverlay
      ref={rootRefs}
      {...hooks.root({ className, props: rest, data: { layer: 'modal', size } })}
      isOpen={open}
      onOpenChange={changeOpen}
      isDismissable
      style={{ position: 'fixed', inset: 0, zIndex }}
    >
      <AriaModal {...hooks.slot('panel')}>
        <CommandPaletteDialog
          key={opening}
          {...dialogProps}
          shortcut={shortcut}
          size={size}
          isOpen={open}
          close={() => changeOpen(false)}
        />
      </AriaModal>
    </ModalOverlay>
  );
}
