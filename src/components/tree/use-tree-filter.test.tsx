import { render, renderHook, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { TextMatch } from '../text-match/text-match.js';
import { Tree } from './tree.js';
import type { TreeProps } from './tree-props.js';
import { useTreeFilter } from './use-tree-filter.js';

interface Food {
  id: string;
  name: string;
  children?: Food[];
}

const FOOD: Food[] = [
  {
    id: 'fruit',
    name: 'Fruit',
    children: [
      { id: 'apple', name: 'Apple' },
      { id: 'pear', name: 'Pear', children: [{ id: 'conference', name: 'Conference pear' }] },
    ],
  },
  { id: 'vegetables', name: 'Vegetables', children: [{ id: 'kale', name: 'Kale' }] },
  { id: 'nuts', name: 'Nuts' },
];

function FoodTree(props: Partial<TreeProps<Food>>) {
  return <Tree aria-label="Food" items={FOOD} getTextValue={(item) => item.name} {...props} />;
}

const row = (label: string) => screen.getByRole('row', { name: label });
const rowNames = () =>
  screen.queryAllByRole('row').map((element) => element.getAttribute('aria-label'));

describe('Tree filtering', () => {
  it('UIC-TREE-6.1 filters deeply nested items in preorder without a recursive call stack', () => {
    let leaf: Food = { id: '19999', name: 'Match' };
    for (let index = 19_998; index >= 0; index -= 1) {
      leaf = { id: String(index), name: String(index), children: [leaf] };
    }
    const visited: string[] = [];
    const { result } = renderHook(() =>
      useTreeFilter({
        items: [leaf],
        getChildren: (item) => item.children,
        getTextValue: (item) => item.name,
        filterText: 'Match',
        filter: (text, query) => {
          visited.push(text);
          return text === query;
        },
        expansion: { expandedKeys: new Set(), setExpandedKeys() {}, expand() {} },
      }),
    );
    expect(result.current.items).toEqual([leaf]);
    expect(result.current.expansion.expandedKeys.size).toBe(19_999);
    expect(visited).toHaveLength(20_000);
    expect(visited.slice(0, 3)).toEqual(['0', '1', '2']);
    expect(visited.at(-1)).toBe('Match');
    let current = requireDefined(result.current.items[0]);
    for (let index = 1; index < 20_000; index += 1) {
      current = requireDefined(requireDefined(result.current.getChildren(current))[0]);
      expect(current.id).toBe(String(index));
    }
  });

  it('UIC-TREE-6.1 shows matching rows with their ancestors opened and marks the text', () => {
    const { container, rerender } = render(<FoodTree filterText="ale" />);
    expect(rowNames()).toEqual(['Vegetables', 'Kale']);
    expect(row('Vegetables')).toHaveAttribute('aria-expanded', 'true');
    expect(row('Kale').querySelector('mark')).toHaveTextContent('ale');
    expectHooksMatchSpec(container, 'TREE', { slots: ['label'] });

    rerender(<FoodTree filterText="pear" />);
    expect(rowNames()).toEqual(['Fruit', 'Pear', 'Conference pear']);

    // Case and accents are ignored, in the filter and in the marks alike.
    rerender(<FoodTree filterText="KÁLE" />);
    expect(rowNames()).toEqual(['Vegetables', 'Kale']);
    expect(row('Kale').querySelector('mark')).toHaveTextContent('Kale');

    rerender(<FoodTree filterText="  " />);
    expect(rowNames()).toEqual(['Fruit', 'Vegetables', 'Nuts']);
    expect(container.querySelector('mark')).toBeNull();
  });

  it('UIC-TREE-6.1 marks no text in a popover opened from a filtered row', () => {
    render(
      <FoodTree
        filterText="nuts"
        renderActions={() => (
          <PopoverTrigger isOpen>
            <Button>Details</Button>
            <Popover title="About">
              <TextMatch>Nuts are seeds</TextMatch>
            </Popover>
          </PopoverTrigger>
        )}
      />,
    );
    expect(screen.getAllByRole('mark', { hidden: true })).toHaveLength(1);
    expect(screen.getByText('Nuts are seeds')).toBeVisible();
  });

  it('UIC-TREE-6.1 keeps a matching row whole and its own expansion apart from the reader’s', async () => {
    const { rerender } = render(
      <FoodTree defaultExpandedKeys={['vegetables']} filterText="fruit" />,
    );
    expect(rowNames()).toEqual(['Fruit']);
    expect(row('Fruit')).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(within(row('Fruit')).getByRole('button', { name: 'Expand Fruit' }));
    expect(rowNames()).toEqual(['Fruit', 'Apple', 'Pear']);

    rerender(<FoodTree defaultExpandedKeys={['vegetables']} filterText="" />);
    expect(rowNames()).toEqual(['Fruit', 'Vegetables', 'Kale', 'Nuts']);
  });

  it('UIC-TREE-6.1 matches through the caller’s filter function', () => {
    render(
      <FoodTree
        filterText="N"
        filter={(text, query) => text.startsWith(query)}
        renderLabel={(item) => <b>{item.name}</b>}
      />,
    );
    expect(rowNames()).toEqual(['Nuts']);
  });
});

const toggle = (label: string, action: 'Expand' | 'Collapse') =>
  userEvent.click(within(row(label)).getByRole('button', { name: `${action} ${label}` }));

describe('Tree filtering as items arrive', () => {
  const first: Food = { id: 'first', name: 'First', children: [{ id: 'one', name: 'Match one' }] };
  const second: Food = { id: 'second', name: 'Second', children: [{ id: 'two', name: 'Other' }] };
  const third: Food = { id: 'third', name: 'Third', children: [{ id: 'new', name: 'Match new' }] };
  const thirdUnloaded: Food = { id: 'third', name: 'Third' };

  function Branches(props: Partial<TreeProps<Food>>) {
    return (
      <Tree
        aria-label="Branches"
        items={[first, second]}
        getTextValue={(item) => item.name}
        filterText="Match"
        {...props}
      />
    );
  }

  it('UIC-TREE-6.1 reveals a match that arrives after the reader re-expanded a branch', async () => {
    const { rerender } = render(<Branches />);
    expect(rowNames()).toEqual(['First', 'Match one']);
    await toggle('First', 'Collapse');
    await toggle('First', 'Expand');
    rerender(<Branches items={[first, second, third]} />);
    expect(rowNames()).toEqual(['First', 'Match one', 'Third', 'Match new']);
  });

  it('UIC-TREE-6.1 keeps a collapse while revealing a match loaded under another branch', async () => {
    const { rerender } = render(<Branches items={[first, second, thirdUnloaded]} />);
    await toggle('First', 'Collapse');
    expect(rowNames()).toEqual(['First']);
    rerender(<Branches items={[first, second, third]} />);
    expect(rowNames()).toEqual(['First', 'Third', 'Match new']);
    expect(row('First')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-TREE-6.1 starts a new query, or the same query entered again, from its matches', async () => {
    const { rerender } = render(<Branches />);
    await toggle('First', 'Collapse');
    rerender(<Branches filterText="Match one" />);
    expect(rowNames()).toEqual(['First', 'Match one']);
    await toggle('First', 'Collapse');
    rerender(<Branches filterText="" />);
    expect(rowNames()).toEqual(['First', 'Second']);
    rerender(<Branches filterText="Match one" />);
    expect(rowNames()).toEqual(['First', 'Match one']);
  });

  it('UIC-TREE-6.1 forgets a collapse when an intervening query has no expansion changes', async () => {
    const { rerender } = render(<Branches />);
    await toggle('First', 'Collapse');
    expect(rowNames()).toEqual(['First']);

    rerender(<Branches filterText="Other" />);
    expect(rowNames()).toEqual(['Second', 'Other']);
    rerender(<Branches filterText="Match" />);
    expect(rowNames()).toEqual(['First', 'Match one']);
    expect(row('First')).toHaveAttribute('aria-expanded', 'true');
  });
});
