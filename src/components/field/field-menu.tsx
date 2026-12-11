'use client';

import { useEffect, useRef, useState } from 'react';
import { CloseGlyph, HelpGlyph, RefreshGlyph, RestoreGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import { getComposedActiveElement } from '../../utils/focus-target.js';
import {
  ContextMenu,
  type ContextMenuTargetProps,
  useContextMenuTarget,
  useMenuController,
  useMenuControllerState,
} from '../context-menu/context-menu.js';
import { Menu, type MenuEntry } from '../menu/menu.js';
import { resolveActionIcon } from '../menu/menu-action-icons.js';
import type { FieldMenuEntry, FieldMenuIcons } from './field-menu-entries.js';
import type { FieldRestoreEntry } from './field-restore-entries.js';
import type { FieldState } from './field-state.js';

interface FieldMenuModel {
  /** The accessible name of both menus. */
  label: string;
  entries: MenuEntry[];
  onAction: (key: Key) => void;
  isDisabled: boolean;
}

function toMenuEntry(
  entry: FieldMenuEntry,
  state: FieldState<unknown>,
  {
    strings,
    icons,
  }: {
    strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>;
    icons: FieldMenuIcons | undefined;
  },
): MenuEntry | null {
  if (entry === 'clear') {
    // A field that can never be cleared does not offer it.
    if (!state.isClearable) return null;
    const icon = resolveActionIcon(icons, entry, CloseGlyph);
    return { id: entry, label: strings.clear, icon, isDisabled: !state.canClear };
  }
  if (entry === 'reset') {
    return {
      id: entry,
      label: strings.resetValue,
      icon: resolveActionIcon(icons, entry, RestoreGlyph),
      isDisabled: !state.isDirty,
    };
  }
  if (entry === 'set-default') {
    return {
      id: entry,
      label: strings.setDefault,
      icon: resolveActionIcon(icons, entry, RefreshGlyph),
      isDisabled: !state.canSetDefault,
    };
  }
  if (entry === 'help') {
    return { id: entry, label: strings.help, icon: resolveActionIcon(icons, entry, HelpGlyph) };
  }
  return entry;
}

/** Whether `menu` lists Help, as the built-in action or an entry of its own with the id `help`. */
function hasHelpEntry(menu: readonly FieldMenuEntry[]): boolean {
  return menu.some(
    (entry) => entry === 'help' || (typeof entry === 'object' && entry.id === 'help'),
  );
}

/**
 * The menu a field offers: the caller's, with Help added at the end while the field has help and
 * the menu does not list it yet. A Help the caller lists in a field without help only reports.
 */
function withHelp(menu: readonly FieldMenuEntry[], hasHelp: boolean): readonly FieldMenuEntry[] {
  return hasHelp && !hasHelpEntry(menu) ? [...menu, 'help'] : menu;
}

/** The prefix of the menu ids of the values the field's markers can put back. */
const restoreEntryPrefix = 'restore-value:';

/**
 * The menu with one `Restore <label>` entry after Reset for each value the field's markers can put
 * back (UIC-FIELD-6.7). A menu without Reset offers none.
 */
function withRestoreEntries(
  entries: MenuEntry[],
  restorable: readonly FieldRestoreEntry[],
  {
    strings,
    isLocked,
  }: {
    strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>;
    isLocked: boolean;
  },
): MenuEntry[] {
  const reset = entries.findIndex((entry) => entry.id === 'reset');
  if (reset === -1 || restorable.length === 0) return entries;
  const own = restorable.map((entry): MenuEntry => ({
    id: `${restoreEntryPrefix}${entry.key}`,
    label: strings.restoreValue(entry.label),
    isDisabled: isLocked || entry.isDisabled,
  }));
  return [...entries.slice(0, reset + 1), ...own, ...entries.slice(reset + 1)];
}

/**
 * The field menu's entries in the caller's order, with built-in actions applied to the field state
 * before `onMenuAction` hears of any chosen entry. Help, offered whenever the field has help, shows
 * it through `onHelp`; each value the field's markers can put back follows Reset.
 */
export function useFieldMenu(
  state: FieldState<unknown>,
  label: string,
  options: {
    menu: readonly FieldMenuEntry[];
    menuIcons?: FieldMenuIcons | undefined;
    onMenuAction?: ((key: Key) => void) | undefined;
    onHelp?: (() => void) | undefined;
    restoreEntries?: readonly FieldRestoreEntry[] | undefined;
  },
): FieldMenuModel {
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const restorable = options.restoreEntries ?? [];
  const entries = withRestoreEntries(
    withHelp(options.menu, options.onHelp !== undefined)
      .map((entry) => toMenuEntry(entry, state, { strings, icons: options.menuIcons }))
      .filter((entry) => entry !== null),
    restorable,
    { strings, isLocked: state.isReadOnly || state.isDisabled },
  );
  return {
    label: strings.fieldActions(label),
    entries,
    isDisabled: state.isDisabled || entries.length === 0,
    onAction(key) {
      const apply = { clear: state.clear, reset: state.restore, 'set-default': state.setToDefault };
      if (key === 'clear' || key === 'reset' || key === 'set-default') apply[key]();
      if (key === 'help') options.onHelp?.();
      const restoring = restorable.find((entry) => `${restoreEntryPrefix}${entry.key}` === key);
      if (restoring) restoring.onRestore();
      else options.onMenuAction?.(key);
    },
  };
}

/**
 * Makes the field root the field menu's target: a secondary click or long touch anywhere on it, its
 * control's text included, or Shift+F10 or the Context Menu key in it, opens the menu. The root renders the returned menu inside
 * it, so focus in the open menu stays in the field and does not commit its draft. A secondary click
 * from outside the field focuses the control first, so the menu returns focus there on close.
 */
export function useFieldContextMenu(
  model: FieldMenuModel,
  own: ContextMenuTargetProps & { focusControl: () => void },
) {
  const controller = useMenuController();
  const targetRef = useRef<HTMLElement | null>(null);
  const { focusControl, ...ownProps } = own;
  const targetProps = useContextMenuTarget({
    controller,
    isDisabled: model.isDisabled,
    opensInsideText: true,
    own: {
      ...ownProps,
      onContextMenu(event) {
        const root = event.currentTarget;
        const isOpening = !model.isDisabled && !event.defaultPrevented;
        if (isOpening && !root.contains(getComposedActiveElement(root))) focusControl();
      },
    },
    targetRef,
  });
  useEffect(() => {
    if (model.isDisabled) controller.close();
  }, [model.isDisabled, controller]);
  // The menu mounts when it first opens and stays for its closing animation and later opens, so a
  // field that is never right-clicked pays for no menu; one with nothing to offer mounts none.
  const { isOpen } = useMenuControllerState(controller);
  const [hasOpened, setHasOpened] = useState(false);
  if (isOpen && !hasOpened) setHasOpened(true);
  const menu =
    model.isDisabled || !(hasOpened || isOpen) ? null : (
      <ContextMenu controller={controller} triggerRef={targetRef} aria-label={model.label}>
        <Menu items={model.entries} onAction={model.onAction} />
      </ContextMenu>
    );
  return { targetProps, menu };
}
