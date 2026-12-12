'use client';

import {
  cloneElement,
  createContext,
  type ReactNode,
  use,
  useEffect,
  useRef,
  useState,
} from 'react';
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
import {
  FieldMenuCommandsContext,
  FieldMenuTargetContext,
  type FieldMenuTargetProps,
} from './field-menu-context.js';
import {
  createMenuCommands,
  defaultFieldMenu,
  type FieldMenuEntry,
  type FieldMenuIcons,
} from './field-menu-entries.js';
import {
  FieldRestoreEntriesContext,
  type FieldRestoreEntry,
  useFieldRestoreEntries,
} from './field-restore-entries.js';
import type { FieldState } from './field-state.js';

export interface FieldMenusProps {
  /** The fields that share these menu settings. */
  children: ReactNode;
  /** Built-in actions by name and custom entries in display order. Defaults to Clear and Reset. */
  menu?: readonly FieldMenuEntry[] | undefined;
  /** Overrides built-in icons by action, including signature actions. A null icon hides it. */
  menuIcons?: FieldMenuIcons | undefined;
  /** Reports the caller's original key after an action runs. */
  onMenuAction?: ((key: Key) => void) | undefined;
}

const FieldMenuOptionsContext = createContext<Omit<FieldMenusProps, 'children'>>({});

interface FieldMenuModel {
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

/** Only reachable actions can stand in for Help, including actions in sections or submenus. */
function hasHelpEntry(menu: readonly FieldMenuEntry[]): boolean {
  return menu.some((entry) => {
    if (typeof entry === 'string') return entry === 'help';
    if (entry.type === 'separator') return false;
    if (entry.type === 'section') return hasHelpEntry(entry.items);
    if (entry.isDisabled || entry.isPending) return false;
    return entry.items?.length ? hasHelpEntry(entry.items) : entry.id === 'help';
  });
}

/**
 * The menu a field offers: the caller's, with Help added at the end while the field has help and
 * the menu does not list it yet. A Help the caller lists in a field without help only reports.
 */
function withHelp(menu: readonly FieldMenuEntry[], hasHelp: boolean): readonly FieldMenuEntry[] {
  return hasHelp && !hasHelpEntry(menu) ? [...menu, 'help'] : menu;
}

function toRestoreEntries(
  markers: readonly FieldRestoreEntry[],
  add: ReturnType<typeof createMenuCommands>['add'],
  { isLocked, restoreValue }: { isLocked: boolean; restoreValue: (label: string) => string },
): MenuEntry[] {
  return markers.map((marker) => ({
    id: add(`restore-value:${marker.key}`, marker.onRestore),
    label: restoreValue(marker.label),
    isDisabled: isLocked || marker.isDisabled,
  }));
}

function useFieldMenu(
  { state, label, onHelp }: FieldMenuTargetProps,
  restorable: readonly FieldRestoreEntry[],
): FieldMenuModel {
  const { menu = defaultFieldMenu, menuIcons, onMenuAction } = use(FieldMenuOptionsContext);
  const controlCommands = use(FieldMenuCommandsContext);
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const { add, commands: actions } = createMenuCommands(menu);
  const entries: MenuEntry[] = [];
  const isLocked = state.isReadOnly || state.isDisabled;
  const own = menu.length ? controlCommands : [];
  for (const command of own) {
    entries.push({
      id: add(command.id, command.run),
      label: command.label,
      icon: resolveActionIcon(menuIcons, command.id, command.icon),
      isDisabled: isLocked,
    });
  }
  const builtins = {
    clear: () => state.clear(),
    reset: () => state.restore(),
    'set-default': () => state.setToDefault(),
    help: () => onHelp?.(),
  };
  const replacesClear = own.some((command) => command.replacesClear);
  for (const entry of withHelp(menu, onHelp !== undefined)) {
    if (entry === 'clear' && replacesClear) continue;
    const item = toMenuEntry(entry, state, { strings, icons: menuIcons });
    if (!item) continue;
    if (own.length && entries.length === own.length) {
      entries.push({ type: 'separator', id: add('pad-actions') });
    }
    if (typeof entry !== 'string') {
      entries.push(entry);
      continue;
    }
    const id = add(entry, () => {
      builtins[entry]();
      onMenuAction?.(entry);
    });
    entries.push({ ...item, id });
    if (entry === 'reset') {
      entries.push(
        ...toRestoreEntries(restorable, add, { isLocked, restoreValue: strings.restoreValue }),
      );
    }
  }
  return {
    label: strings.fieldActions(label),
    entries,
    isDisabled: state.isDisabled || entries.length === 0,
    onAction(key) {
      const run = actions.get(key);
      if (run) run();
      else {
        if (key === 'help') onHelp?.();
        onMenuAction?.(key);
      }
    },
  };
}

/**
 * Makes the field root the field menu's target: a secondary click or long touch anywhere on it, its
 * control's text included, or Shift+F10 or the Context Menu key in it, opens the menu. The root renders the returned menu inside
 * it, so focus in the open menu stays in the field and does not commit its draft. A secondary click
 * from outside the field focuses the control first, so the menu returns focus there on close.
 */
function useFieldContextMenu(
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
        ownProps.onContextMenu?.(event);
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

function FieldMenuTarget(props: FieldMenuTargetProps) {
  const { children, focusControl } = props;
  const { entries, register } = useFieldRestoreEntries();
  const model = useFieldMenu(props, entries);
  const { targetProps, menu } = useFieldContextMenu(model, { ...children.props, focusControl });
  return (
    <FieldMenuCommandsContext value={[]}>
      <FieldRestoreEntriesContext value={register}>
        {cloneElement(children, targetProps, children.props.children, menu)}
      </FieldRestoreEntriesContext>
    </FieldMenuCommandsContext>
  );
}

function renderTarget(props: FieldMenuTargetProps) {
  return <FieldMenuTarget {...props} />;
}

/** Enables context menus for fields in this subtree. Each field owns its menu and actions. */
export function FieldMenus({ children, ...options }: FieldMenusProps) {
  return (
    <FieldMenuOptionsContext value={options}>
      <FieldMenuTargetContext value={renderTarget}>{children}</FieldMenuTargetContext>
    </FieldMenuOptionsContext>
  );
}
