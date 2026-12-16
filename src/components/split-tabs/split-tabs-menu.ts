// The entries a split tabs surface adds to each tab's menu, the keyboard way to do what dragging
// does: split a view or move a tab to the view before or after its own.

import type { Key } from '../../core/props.js';
import type { CommonStrings } from '../../core/strings/common.js';
import type { MenuEntry } from '../menu/menu.js';
import type { TabMenuItems } from '../tabs/tabs.js';
import {
  canMoveSplitTab,
  listSplitTabsGroups,
  type SplitTabsDrop,
  type SplitTabsMove,
  type SplitTabsNode,
} from './split-tabs-layout.js';

interface SplitTabsMenuOptions {
  layout: SplitTabsNode;
  groupId: string;
  isRtl: boolean;
  text: Pick<CommonStrings, 'splitView' | 'moveToView'>;
  onMove: (move: SplitTabsMove) => void;
}

/** The menu items of a view's tabs: the list's own entries, then splitting and moving between views. */
export function createSplitTabsMenuItems(options: SplitTabsMenuOptions): TabMenuItems {
  const { layout, groupId, isRtl, text, onMove } = options;
  const groups = listSplitTabsGroups(layout);
  const index = groups.findIndex((group) => group.id === groupId);
  const entry = (key: Key, item: { id: string; label: string; drop: SplitTabsDrop | null }) => {
    const move = item.drop && { key, drop: item.drop };
    return {
      id: item.id,
      label: item.label,
      isDisabled: !move || !canMoveSplitTab(layout, move),
      onAction: () => {
        if (move) onMove(move);
      },
    };
  };
  const neighbour = (step: -1 | 1): SplitTabsDrop | null => {
    const group = groups[index + step];
    return group ? { type: 'group', groupId: group.id } : null;
  };
  const split = (orientation: 'horizontal' | 'vertical'): SplitTabsDrop => ({
    type: 'split',
    groupId,
    orientation,
    position: 'after',
  });
  return (key, standard) => {
    const entries: MenuEntry[] = [
      entry(key, {
        id: 'split-right',
        label: text.splitView(isRtl ? 'left' : 'right'),
        drop: split('horizontal'),
      }),
      entry(key, { id: 'split-down', label: text.splitView('down'), drop: split('vertical') }),
    ];
    if (groups.length > 1) {
      entries.push(
        entry(key, {
          id: 'move-previous-view',
          label: text.moveToView('previous'),
          drop: neighbour(-1),
        }),
        entry(key, { id: 'move-next-view', label: text.moveToView('next'), drop: neighbour(1) }),
      );
    }
    const separator: MenuEntry[] =
      standard.length > 0 ? [{ type: 'separator', id: 'split-tabs-views' }] : [];
    return [...standard, ...separator, ...entries];
  };
}
