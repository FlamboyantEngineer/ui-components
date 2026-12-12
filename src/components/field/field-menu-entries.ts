// The field menu's entries, server-safe so a server component can extend the default menu.

import type { Key } from '../../core/props.js';
import type { MenuEntry } from '../menu/menu.js';
import type { MenuActionIcons } from '../menu/menu-action-icons.js';
import type { SignaturePadAction } from '../signature-pad/signature-pad.js';

/**
 * A built-in field menu action: Clear (the empty value), Reset (the last committed value), Set to
 * default (the default value) or Help.
 */
export type FieldMenuAction = 'clear' | 'reset' | 'set-default' | 'help';

/** The default menu inside FieldMenus: Clear and Reset. */
export const defaultFieldMenu: readonly FieldMenuEntry[] = ['clear', 'reset'];

/** Icons for the field menu's built-in actions, by action; `null` removes an action's own icon. */
export type FieldMenuIcons = MenuActionIcons<FieldMenuAction | SignaturePadAction>;

/** A built-in action by name, or any menu entry. */
export type FieldMenuEntry = FieldMenuAction | MenuEntry;

// Custom ids must keep their identity for nested selections. Allocate only the field's own
// commands, reserving every caller key, including keys reported by a submenu.
function collectKeys(menu: readonly FieldMenuEntry[], keys: Set<Key>) {
  for (const entry of menu) {
    if (typeof entry === 'string') continue;
    keys.add(entry.id);
    if (entry.type !== 'separator' && entry.items) collectKeys(entry.items, keys);
  }
}

export function createMenuCommands(menu: readonly FieldMenuEntry[]) {
  const keys = new Set<Key>();
  const commands = new Map<Key, () => void>();
  collectKeys(menu, keys);
  return {
    add: (name: string, run?: () => void) => {
      let id = name;
      while (keys.has(id)) id += ':';
      keys.add(id);
      if (run) commands.set(id, run);
      return id;
    },
    commands,
  };
}
