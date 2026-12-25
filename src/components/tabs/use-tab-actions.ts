'use client';

import { useContext, useMemo } from 'react';
import type { Key, Orientation } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { type TabActions, TabsSharedContext } from './tab-actions.js';
import type { TabsListProps } from './tab-list.js';
import { type TabMenuItems, useTabMenu } from './tab-menu.js';
import { createTabRemoval } from './tab-removal.js';
import { createTabRename } from './tab-rename.js';
import { createTabReorder, type TabMove } from './tab-reorder.js';
import { MenuTab, MovableTab } from './tab-with-actions.js';

type TabActionOptions = Pick<
  TabsListProps,
  | 'onRemove'
  | 'onRemoveTabs'
  | 'onRename'
  | 'validateName'
  | 'onDuplicate'
  | 'getMenuItems'
  | 'menuIcons'
> & { onReorder: ((move: TabMove) => void) | undefined };

/** The chords every tab of the list announces, for the actions the owner takes. */
function listKeyShortcuts(options: {
  orientation: Orientation;
  actions: Omit<TabActions, 'keyShortcuts' | 'Tab'>;
}): string | undefined {
  const { orientation, actions } = options;
  const moves = orientation === 'horizontal' ? 'ArrowLeft Alt+ArrowRight' : 'ArrowUp Alt+ArrowDown';
  const chords = [
    actions.rename ? 'F2' : null,
    actions.reorder ? `Alt+${moves}` : null,
    actions.menu.isEnabled ? 'Shift+F10' : null,
  ].filter(Boolean);
  return chords.length > 0 ? chords.join(' ') : undefined;
}

/**
 * What the list lets its tabs do: remove, rename, reorder and open a menu. The actions call the
 * owner's latest callbacks and stay the same object while the list's abilities do, so the tabs that
 * read them do not render again each time the list does, such as on every scroll frame.
 */
export function useTabActions(props: TabActionOptions): TabActions {
  const shared = useContext(TabsSharedContext);
  const isRtl = useLocale().direction === 'rtl';
  const latest = useLatest(props);
  const bulk = props.onRemoveTabs !== undefined;
  const canRemove = bulk || props.onRemove !== undefined;
  const canRename = props.onRename !== undefined;
  const canValidate = props.validateName !== undefined;
  const canReorder = props.onReorder !== undefined;
  const canDuplicate = props.onDuplicate !== undefined;
  const hasMenu = props.getMenuItems !== undefined;
  const { removal, rename, reorder } = useMemo(() => {
    return {
      removal: canRemove
        ? createTabRemoval(shared, bulk, (request) => {
            const { onRemoveTabs, onRemove } = latest.current;
            if (onRemoveTabs) onRemoveTabs(request);
            else if (request.type === 'close') onRemove?.(request.key);
          })
        : null,
      rename: createTabRename({
        shared,
        onRename: canRename
          ? (key, name) => latest.current.onRename?.(fromCollectionKey(key), name)
          : undefined,
        validateName: canValidate
          ? (key, name) => latest.current.validateName?.(fromCollectionKey(key), name)
          : undefined,
      }),
      reorder: createTabReorder({
        shared,
        isRtl,
        onReorder: canReorder
          ? (move) =>
              latest.current.onReorder?.({
                ...move,
                key: fromCollectionKey(move.key),
                targetKey: fromCollectionKey(move.targetKey),
              })
          : undefined,
      }),
    };
  }, [latest, shared, isRtl, bulk, canRemove, canRename, canValidate, canReorder]);
  const onDuplicate = useMemo(
    () =>
      canDuplicate ? (key: Key) => latest.current.onDuplicate?.(fromCollectionKey(key)) : undefined,
    [latest, canDuplicate],
  );
  const getMenuItems = useMemo<TabMenuItems | undefined>(
    () =>
      hasMenu
        ? (key, standard) => latest.current.getMenuItems?.(fromCollectionKey(key), standard) ?? []
        : undefined,
    [latest, hasMenu],
  );
  const menu = useTabMenu({
    shared,
    rename,
    reorder,
    removal,
    onDuplicate,
    getMenuItems,
    menuIcons: props.menuIcons,
  });
  return useMemo(() => {
    const actions = { removal, rename, reorder, menu };
    return {
      ...actions,
      Tab: reorder ? MovableTab : MenuTab,
      keyShortcuts: listKeyShortcuts({ orientation: shared.orientation, actions }),
    };
  }, [removal, rename, reorder, menu, shared.orientation]);
}
