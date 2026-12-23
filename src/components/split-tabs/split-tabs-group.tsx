'use client';

// One view of a split tabs surface: its tab list and the panel of its selected tab, whose body
// takes dragged tabs.

import { type ReactNode, type RefObject, useRef } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { Tabs, TabsContent, TabsList, type TabsSize, TabsTrigger } from '../tabs/tabs.js';
import { useSplitTabsBodyDrop } from './split-tabs-drop.js';
import { splitTabsHooks as hooks } from './split-tabs-hooks.js';
import {
  canMoveSplitTab,
  resolveSplitTabsSelection,
  type SplitTabsGroup,
  type SplitTabsMove,
  type SplitTabsNode,
} from './split-tabs-layout.js';
import { createSplitTabsMenuItems } from './split-tabs-menu.js';

/** What every view of a surface shares. */
export interface SplitTabsGroupShared {
  layout: SplitTabsNode;
  /** The views' label, and how many views there are, to name each view's tab list. */
  label: string | undefined;
  viewCount: number;
  size: TabsSize | undefined;
  draggingKey: RefObject<Key | null>;
  renderTab: (key: Key) => ReactNode;
  renderPanel: (key: Key) => ReactNode;
  emptyState: ReactNode;
  onMove: (move: SplitTabsMove) => void;
  onSelect: (key: Key) => void;
  onRemove: ((keys: readonly Key[]) => void) | undefined;
}

interface SplitTabsGroupViewProps {
  group: SplitTabsGroup;
  /** The view's place among the views, from 1. */
  index: number;
  shared: SplitTabsGroupShared;
}

/** A view: its tabs, reorderable and movable to other views, and its selected tab's panel. */
export function SplitTabsGroupView({ group, index, shared }: SplitTabsGroupViewProps) {
  const { layout, renderTab, renderPanel, onMove, onRemove } = shared;
  const text = useText(commonStrings);
  const { direction } = useLocale();
  const isRtl = direction === 'rtl';
  const bodyRef = useRef<HTMLDivElement>(null);
  const { dropProps, zone } = useSplitTabsBodyDrop({
    ref: bodyRef,
    groupId: group.id,
    isRtl,
    draggingKey: shared.draggingKey,
    canDrop: (key, drop) => canMoveSplitTab(layout, { key, drop }),
    onDrop: (key, drop) => onMove({ key, drop }),
  });
  const selectedKey = resolveSplitTabsSelection(group);
  const label =
    shared.label !== undefined && shared.viewCount > 1
      ? text.viewOfViews(shared.label, index, shared.viewCount)
      : shared.label;
  return (
    <div {...hooks.slot('group', { dropZone: zone ?? undefined })}>
      <Tabs
        layout="fill"
        size={shared.size}
        selectedKey={selectedKey}
        onSelectionChange={shared.onSelect}
      >
        {group.tabs.length > 0 && (
          <TabsList
            aria-label={label}
            overflow="scroll"
            reorder={{
              onMove: ({ key, targetKey, position }) =>
                onMove({ key, drop: { type: 'tab', targetKey, position } }),
            }}
            onRemoveTabs={onRemove && (({ keys }) => onRemove(keys))}
            getMenuItems={createSplitTabsMenuItems({
              layout,
              groupId: group.id,
              isRtl,
              text,
              onMove,
            })}
          >
            {group.tabs.map((key) => (
              <TabsTrigger key={key} id={key}>
                {renderTab(key)}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        {/* An emptied view has no tab to hold focus, so its body takes it. */}
        <div
          ref={bodyRef}
          {...dropProps}
          {...hooks.slot('body')}
          tabIndex={selectedKey === undefined ? -1 : undefined}
        >
          {selectedKey === undefined ? (
            <div {...hooks.slot('empty')}>{shared.emptyState}</div>
          ) : (
            // Each tab's panel is its own, so panels of one component share no state.
            <TabsContent key={toCollectionKey(selectedKey)} id={selectedKey}>
              {renderPanel(selectedKey)}
            </TabsContent>
          )}
          {zone && <div aria-hidden {...hooks.slot('drop-indicator', { zone })} />}
        </div>
      </Tabs>
    </div>
  );
}
