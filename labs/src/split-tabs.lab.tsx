import { type CSSProperties, useState } from 'react';
import {
  listSplitTabsGroups,
  SplitTabs,
  type SplitTabsNode,
} from '../../src/components/split-tabs/split-tabs.js';
import type { Key } from '../../src/core/props.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';

const notes = {
  harbour: {
    title: 'Harbour',
    text: 'Boats leave the harbour at dawn and come back with the tide.',
  },
  orchard: { title: 'Orchard', text: 'The orchard has forty apple trees and a row of pears.' },
  meadow: { title: 'Meadow', text: 'Wild flowers cover the meadow from May to July.' },
  river: { title: 'River', text: 'The river bends twice before it reaches the town bridge.' },
  summit: { title: 'Summit', text: 'From the summit you can see three lakes on a clear day.' },
  village: { title: 'Village', text: 'The village square holds a market every Saturday.' },
} satisfies Record<string, { title: string; text: string }>;

const findNote = (key: Key): { title: string; text: string } | undefined =>
  Object.entries(notes).find(([id]) => id === String(key))?.[1];

const frame = (height: number): CSSProperties => ({
  height,
  outline: '1px dotted currentColor',
  display: 'flex',
});

const renderTab = (key: Key) => findNote(key)?.title ?? String(key);

function NotePanel({ id }: { id: Key }) {
  const note = findNote(id);
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <strong>{note?.title}</strong>
      <p style={{ margin: 0 }}>{note?.text}</p>
      <textarea aria-label={`${note?.title ?? ''} draft`} rows={3} placeholder="Type a note" />
    </div>
  );
}

const renderPanel = (key: Key) => <NotePanel id={key} />;

const sideBySide: SplitTabsNode = {
  type: 'split',
  id: 'main',
  orientation: 'horizontal',
  sizes: [55, 45],
  children: [
    { type: 'group', id: 'left', tabs: ['harbour', 'orchard', 'meadow'], selectedKey: 'orchard' },
    {
      type: 'split',
      id: 'right',
      orientation: 'vertical',
      children: [
        { type: 'group', id: 'right-top', tabs: ['river', 'summit'] },
        { type: 'group', id: 'right-bottom', tabs: ['village'] },
      ],
    },
  ],
};

const oneView: SplitTabsNode = {
  type: 'group',
  id: 'only',
  tabs: ['harbour', 'orchard', 'meadow', 'river'],
};

function Workspace() {
  const [layout, setLayout] = useState(sideBySide);
  const [closed, setClosed] = useState<readonly Key[]>([]);
  const open = new Set(listSplitTabsGroups(layout).flatMap((group) => group.tabs));
  const reopen = Object.keys(notes).filter((key) => !open.has(key));
  return (
    <div data-lab-demo="workspace" style={{ display: 'grid', gap: 8 }}>
      <div style={frame(360)}>
        <SplitTabs
          aria-label="Notes"
          layout={layout}
          onLayoutChange={setLayout}
          renderTab={renderTab}
          renderPanel={renderPanel}
          onRemove={setClosed}
          emptyState="No notes open"
        />
      </div>
      <p style={{ margin: 0 }}>
        Views: {listSplitTabsGroups(layout).length}. Last closed: {closed.join(', ') || 'none'}.{' '}
        {reopen.length > 0 && (
          <button
            type="button"
            onClick={() =>
              setLayout((current) => {
                const [first] = listSplitTabsGroups(current);
                if (!first) return current;
                return reopenInto(current, first.id, reopen);
              })
            }
          >
            Reopen closed notes
          </button>
        )}
      </p>
    </div>
  );
}

/** Puts `keys` back at the end of the view `groupId`. */
function reopenInto(node: SplitTabsNode, groupId: string, keys: readonly Key[]): SplitTabsNode {
  if (node.type === 'group') {
    return node.id === groupId ? { ...node, tabs: [...node.tabs, ...keys] } : node;
  }
  return { ...node, children: node.children.map((child) => reopenInto(child, groupId, keys)) };
}

function OneView() {
  return (
    <div data-lab-demo="one-view" style={frame(260)}>
      <SplitTabs
        aria-label="Places"
        defaultLayout={oneView}
        renderTab={renderTab}
        renderPanel={renderPanel}
      />
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Views side by side and stacked"
      description="Drag a tab onto another view's tabs or body to move it there, or onto the left, right, top or bottom edge of a view to split that view. A tab's menu (right click, Shift+F10) splits and moves it from the keyboard. Close a tab with its close mark; a view left without tabs closes."
    >
      <Workspace />
    </LabSection>
    <LabSection
      title="One view to split"
      description="An uncontrolled surface starting from one view: drag a tab to an edge, or choose Split right or Split down in its menu."
    >
      <OneView />
    </LabSection>
    <LabSection title="Sizes and an empty view">
      <StateMatrix
        axes={{ size: ['sm', 'md', 'lg'] as const }}
        render={({ size }) => (
          <div style={{ ...frame(140), width: 320 }}>
            <SplitTabs
              aria-label={`Size ${size}`}
              size={size}
              defaultLayout={{
                type: 'split',
                id: `size-${size}`,
                orientation: 'horizontal',
                children: [
                  { type: 'group', id: `size-${size}-a`, tabs: ['summit'] },
                  { type: 'group', id: `size-${size}-b`, tabs: [] },
                ],
              }}
              renderTab={renderTab}
              renderPanel={renderPanel}
              emptyState="Drop a tab here"
            />
          </div>
        )}
      />
    </LabSection>
  </>,
);
