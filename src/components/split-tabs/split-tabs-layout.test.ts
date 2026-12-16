import { describe, expect, it } from 'vitest';
import {
  canMoveSplitTab,
  findSplitTabsGroup,
  listSplitTabsGroups,
  moveSplitTab,
  removeSplitTabs,
  resizeSplitTabs,
  selectSplitTab,
  type SplitTabsNode,
} from './split-tabs-layout.js';

const twoViews: SplitTabsNode = {
  type: 'split',
  id: 'root',
  orientation: 'horizontal',
  sizes: [60, 40],
  children: [
    { type: 'group', id: 'a', tabs: ['one', 'two', 'three'], selectedKey: 'two' },
    { type: 'group', id: 'b', tabs: ['four'] },
  ],
};

const tabsOf = (layout: SplitTabsNode) =>
  listSplitTabsGroups(layout).map((group) => [group.id, group.tabs.join(' ')]);

describe('Split tabs layout', () => {
  it('UIC-SPLIT-TABS-1.4 moves a tab beside a tab of another view and selects it there', () => {
    const next = moveSplitTab(twoViews, {
      key: 'one',
      drop: { type: 'tab', targetKey: 'four', position: 'before' },
    });
    expect(tabsOf(next)).toEqual([
      ['a', 'two three'],
      ['b', 'one four'],
    ]);
    expect(findSplitTabsGroup(next, 'one')?.selectedKey).toBe('one');
    expect(findSplitTabsGroup(next, 'two')?.selectedKey).toBe('two');
    expect(tabsOf(twoViews)).toEqual([
      ['a', 'one two three'],
      ['b', 'four'],
    ]);
  });

  it('UIC-SPLIT-TABS-1.4 reorders within a view and selects the next tab when the selected one leaves', () => {
    const reordered = moveSplitTab(twoViews, {
      key: 'one',
      drop: { type: 'tab', targetKey: 'three', position: 'after' },
    });
    expect(tabsOf(reordered)[0]).toEqual(['a', 'two three one']);
    const moved = moveSplitTab(twoViews, { key: 'two', drop: { type: 'group', groupId: 'b' } });
    expect(tabsOf(moved)).toEqual([
      ['a', 'one three'],
      ['b', 'four two'],
    ]);
    expect(findSplitTabsGroup(moved, 'one')?.selectedKey).toBe('three');
  });

  it('UIC-SPLIT-TABS-1.4 closes an emptied view, gives its share away and unwraps a lone child', () => {
    const next = moveSplitTab(twoViews, {
      key: 'four',
      drop: { type: 'tab', targetKey: 'one', position: 'before' },
    });
    expect(next).toEqual({
      type: 'group',
      id: 'a',
      tabs: ['four', 'one', 'two', 'three'],
      selectedKey: 'four',
    });
  });

  it('UIC-SPLIT-TABS-1.4 splits a view in half on the asked side', () => {
    const below = moveSplitTab(twoViews, {
      key: 'three',
      drop: { type: 'split', groupId: 'a', orientation: 'vertical', position: 'after' },
    });
    expect(below).toMatchObject({
      type: 'split',
      sizes: [60, 40],
      children: [
        {
          type: 'split',
          orientation: 'vertical',
          sizes: [50, 50],
          children: [
            { id: 'a', tabs: ['one', 'two'] },
            { id: 'a-2', tabs: ['three'], selectedKey: 'three' },
          ],
        },
        { id: 'b' },
      ],
    });
    // A horizontal split inside the horizontal root folds into it, sharing b's room.
    const beside = moveSplitTab(twoViews, {
      key: 'one',
      drop: { type: 'split', groupId: 'b', orientation: 'horizontal', position: 'before' },
    });
    expect(beside).toMatchObject({
      type: 'split',
      sizes: [60, 20, 20],
      children: [{ id: 'a' }, { id: 'b-2', tabs: ['one'] }, { id: 'b', tabs: ['four'] }],
    });
  });

  it('UIC-SPLIT-TABS-1.4 returns the layout itself for moves that change nothing', () => {
    const moves = [
      { key: 'missing', drop: { type: 'group', groupId: 'b' } },
      { key: 'one', drop: { type: 'group', groupId: 'a' } },
      { key: 'one', drop: { type: 'group', groupId: 'missing' } },
      { key: 'one', drop: { type: 'tab', targetKey: 'two', position: 'before' } },
      { key: 'two', drop: { type: 'tab', targetKey: 'one', position: 'after' } },
      { key: 'one', drop: { type: 'tab', targetKey: 'one', position: 'after' } },
      {
        key: 'four',
        drop: { type: 'split', groupId: 'b', orientation: 'vertical', position: 'after' },
      },
    ] as const;
    for (const move of moves) {
      expect(canMoveSplitTab(twoViews, move)).toBe(false);
      expect(moveSplitTab(twoViews, move)).toBe(twoViews);
    }
  });

  it('UIC-SPLIT-TABS-1.4 removes tabs and keeps an empty root view', () => {
    const fewer = removeSplitTabs(twoViews, ['four', 'two']);
    expect(fewer).toEqual({ type: 'group', id: 'a', tabs: ['one', 'three'], selectedKey: 'three' });
    expect(removeSplitTabs(fewer, ['one', 'three'])).toEqual({
      type: 'group',
      id: 'a',
      tabs: [],
      selectedKey: undefined,
    });
    expect(removeSplitTabs(twoViews, ['missing'])).toBe(twoViews);
  });

  it('UIC-SPLIT-TABS-1.4 selects a tab and sets a split’s shares', () => {
    const selected = selectSplitTab(twoViews, 'three');
    expect(findSplitTabsGroup(selected, 'three')?.selectedKey).toBe('three');
    expect(selectSplitTab(twoViews, 'two')).toBe(twoViews);
    expect(resizeSplitTabs(twoViews, { id: 'root', sizes: [30, 70] })).toMatchObject({
      sizes: [30, 70],
    });
    expect(resizeSplitTabs(twoViews, { id: 'missing', sizes: [30, 70] })).toBe(twoViews);
  });
});
