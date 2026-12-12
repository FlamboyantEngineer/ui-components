'use client';

// The menu of a tab's actions, opened from the tab like a context menu.
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import {
  ArrowDownGlyph,
  ArrowLeftGlyph,
  ArrowRightGlyph,
  ArrowUpGlyph,
  CloseGlyph,
  CopyGlyph,
  DeleteGlyph,
  EditGlyph,
} from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { isContextMenuKey } from '../../utils/is-context-menu-key.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  ContextMenu,
  type MenuController,
  useContextMenuTarget,
} from '../context-menu/context-menu.js';
import type { IconSource } from '../icon/icon.js';
import { joinMenuGroups, type MenuEntry, type MenuItemEntry } from '../menu/menu.js';
import { type MenuActionIcons, resolveActionIcon } from '../menu/menu-action-icons.js';
import { isTabAvailable, type TabListModel, type TabsShared } from './tab-actions.js';
import type { TabRemoval, TabRemovalActions } from './tab-removal.js';
import type { TabRename } from './tab-rename.js';
import { stepTabMove, type TabReorder } from './tab-reorder.js';

/** Lists the entries of a tab's menu, given the tab's `id` and the standard entries. */
export type TabMenuItems = (key: Key, standard: readonly MenuEntry[]) => readonly MenuEntry[];

/** The standard actions of a tab's menu. */
export type TabMenuAction =
  'rename' | 'duplicate' | 'move-backward' | 'move-forward' | 'delete' | TabRemoval['type'];

/** Icons for a tab menu's standard actions, by action; `null` removes an action's own icon. */
export type TabMenuIcons = MenuActionIcons<TabMenuAction>;

/** A list's tab menu, shared with its tabs. */
export interface TabMenu {
  controller: MenuController;
  /** Whether the list offers standard close actions or the owner lists entries. */
  isEnabled: boolean;
  /** The entries of the tab `key`'s menu. */
  getEntries: (key: Key) => readonly MenuEntry[];
  /** Shows the entries of the tab `key`, whose menu is opening. */
  showFor: (key: Key) => void;
  /** The tab whose menu is open, or `null`. */
  openKey: () => Key | null;
  /** Whether the tab `key` is in the list and enabled, given the drawn list's state. */
  isAvailable: (key: Key, state?: TabListModel) => boolean;
}

interface TabMenuOptions {
  shared: TabsShared;
  rename: TabRename | null;
  reorder: TabReorder | null;
  onDuplicate: ((key: Key) => void) | undefined;
  removal: TabRemovalActions | null;
  getMenuItems: TabMenuItems | undefined;
  menuIcons: TabMenuIcons | undefined;
}

interface TabMenuTargetOptions {
  tabKey: Key | undefined;
  isDisabled: boolean;
  /** The caller's own handler, which runs first. */
  onContextMenu: ((event: MouseEvent<HTMLDivElement>) => void) | undefined;
}

type MoveDirection = 'left' | 'right' | 'up' | 'down';

const moveGlyphs: Record<MoveDirection, IconSource> = {
  left: ArrowLeftGlyph,
  right: ArrowRightGlyph,
  up: ArrowUpGlyph,
  down: ArrowDownGlyph,
};

/** The directions a tab moves toward the start and the end of its list, as the reader sees them. */
function findMoveDirections(reorder: TabReorder): [MoveDirection, MoveDirection] {
  if (reorder.orientation === 'vertical') return ['up', 'down'];
  return reorder.isRtl ? ['right', 'left'] : ['left', 'right'];
}

/**
 * The menu entries of the actions a list takes: rename and duplicate, moves, then removal. Each
 * action runs with the list's current callbacks and order, and only while its tab is still in the
 * list and enabled.
 */
function useStandardEntries(options: TabMenuOptions) {
  const strings = useText(commonStrings, contentStrings);
  const latestRef = useLatest(options);
  const { rename, reorder, onDuplicate, removal } = options;
  return useCallback(
    (key: Key): MenuEntry[] => {
      const act = (run: (current: TabMenuOptions) => void) => () => {
        if (isTabAvailable(latestRef.current.shared, key)) run(latestRef.current);
      };
      // The icons are read when the menu opens, so a caller's inline map keeps the menu stable.
      const icon = (action: TabMenuAction, glyph?: IconSource) =>
        resolveActionIcon(latestRef.current.menuIcons, action, glyph);
      const edits: MenuItemEntry[] = [];
      if (rename) {
        edits.push({
          id: 'rename',
          label: strings.rename,
          icon: icon('rename', EditGlyph),
          onAction: act((current) => current.rename?.start(key)),
        });
      }
      if (onDuplicate) {
        edits.push({
          id: 'duplicate',
          label: strings.duplicate,
          icon: icon('duplicate', CopyGlyph),
          onAction: act((current) => current.onDuplicate?.(key)),
        });
      }
      const moves: MenuItemEntry[] = [];
      if (reorder) {
        findMoveDirections(reorder).forEach((direction, index) => {
          const step = index === 0 ? -1 : 1;
          const id = index === 0 ? 'move-backward' : 'move-forward';
          moves.push({
            id,
            label: strings.moveItem(direction),
            icon: icon(id, moveGlyphs[direction]),
            isDisabled: stepTabMove(reorder.listKeys(), key, step) === null,
            // The move is worked out from the order when it runs, not when the menu was drawn.
            onAction: act(({ reorder: current }) => {
              const move = current && stepTabMove(current.listKeys(), key, step);
              if (current && move) current.onReorder(move);
            }),
          });
        });
      }
      const closing: MenuItemEntry[] = [];
      if (removal?.bulk) {
        const labels = {
          close: strings.close,
          'close-others': strings.closeOtherTabs,
          'close-all': strings.closeAllTabs,
        };
        for (const id of ['close', 'close-others', 'close-all'] as const) {
          closing.push({
            id,
            label: labels[id],
            icon: icon(id, id === 'close' ? CloseGlyph : undefined),
            isDisabled: !removal.canRemove(key, id),
            onAction: act((current) => current.removal?.remove(key, id)),
          });
        }
      } else if (removal) {
        closing.push({
          id: 'delete',
          label: strings.delete,
          icon: icon('delete', DeleteGlyph),
          isDisabled: !removal.canRemove(key),
          tone: 'danger',
          onAction: act((current) => current.removal?.remove(key)),
        });
      }
      return joinMenuGroups([edits, moves, closing]);
    },
    [latestRef, strings, rename, reorder, onDuplicate, removal],
  );
}

/** The list shares one menu across its tabs while its actions stay the same. */
export function useTabMenu(options: TabMenuOptions): TabMenu {
  const listStandard = useStandardEntries(options);
  const { getMenuItems, shared } = options;
  const isEnabled = getMenuItems !== undefined || options.removal?.bulk === true;
  const { menuKey: menuKeyRef } = shared;
  return useMemo<TabMenu>(() => {
    const getEntries = (key: Key) => {
      const standard = listStandard(key);
      return getMenuItems ? getMenuItems(key, standard) : standard;
    };
    return {
      controller: shared.controller,
      isEnabled,
      getEntries,
      showFor: (key) => {
        menuKeyRef.current = key;
        shared.controller.setItems(getEntries(key));
      },
      openKey: () => (shared.controller.isOpen() ? menuKeyRef.current : null),
      isAvailable: (key, state) => isTabAvailable(shared, key, state),
    };
  }, [getMenuItems, listStandard, shared, menuKeyRef, isEnabled]);
}

/**
 * The menu a list's tabs open; it shows the entries of the tab that opened it. As the list changes
 * under an open menu, the menu follows: it lists the tab's current entries, and closes once the
 * tab leaves the list, turns disabled or the list stops listing entries.
 */
export function TabMenuOverlay({ menu, state }: { menu: TabMenu; state: TabListModel }) {
  useLayoutEffect(() => {
    const key = menu.openKey();
    if (key === null) return;
    if (!menu.isEnabled || !menu.isAvailable(key, state)) menu.controller.close();
    else menu.controller.setItems(menu.getEntries(key));
  });
  return menu.isEnabled ? <ContextMenu controller={menu.controller} /> : null;
}

/**
 * Makes a tab open its list's menu: a secondary click focuses the tab and opens it at the pointer,
 * the Context Menu key or Shift+F10 below the tab, a long touch at the touch point. Returns `null`
 * without a menu.
 */
export function useTabMenuTarget(menu: TabMenu, options: TabMenuTargetOptions) {
  const { tabKey, isDisabled, onContextMenu } = options;
  const targetRef = useRef<HTMLElement | null>(null);
  const isOn = menu.isEnabled && tabKey !== undefined && !isDisabled;
  const showEntries = () => {
    if (tabKey !== undefined) menu.showFor(tabKey);
  };
  const target = useContextMenuTarget({
    controller: menu.controller,
    isDisabled: !isOn,
    targetRef,
    own: {
      onContextMenu: (event) => {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the tab's context menu fires on the tab's div
        onContextMenu?.(event as MouseEvent<HTMLDivElement>);
        if (!isOn) return;
        // The menu returns focus where it was; on the tab, an action such as Rename continues there.
        event.currentTarget.focus({ preventScroll: true });
        showEntries();
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (isContextMenuKey(event)) showEntries();
      },
      onPointerDownCapture: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType === 'touch') showEntries();
      },
    },
  });
  return isOn ? target : null;
}
