import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import type { Key } from '../../core/props.js';
import { Tree } from './tree.js';

interface Place {
  id: string;
  name: string;
  children?: Place[];
  isLazy?: boolean;
}

const ocean: Place = { id: 'ocean', name: 'Ocean' };
const places: Place[] = [
  {
    id: 'europe',
    name: 'Europe',
    children: [
      { id: 'france', name: 'France', children: [{ id: 'paris', name: 'Paris' }] },
      { id: 'spain', name: 'Spain' },
    ],
  },
  { id: 'asia', name: 'Asia', children: [{ id: 'japan', name: 'Japan' }] },
  ocean,
];
const getTextValue = (place: Place) => place.name;
const row = (name: string) => screen.getByRole('row', { name });
const menuItem = (name: string) => screen.getByRole('menuitem', { name });

const filteredTree = (filterText: string) => (
  <Tree aria-label="Places" items={places} getTextValue={getTextValue} filterText={filterText} />
);

async function openMenuOn(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.pointer({ keys: '[MouseRight]', target: row(name) });
  return screen.findByRole('menu');
}

it('UIC-TREE-3.10 UIC-CONTEXT-MENU-2.2 asks for the entries of a row only when its menu opens', async () => {
  const user = userEvent.setup();
  const itemMenu = vi.fn((place: Place) => [{ id: 'open', label: `Open ${place.name}` }]);
  render(
    <Tree aria-label="Places" items={places} getTextValue={getTextValue} itemMenu={itemMenu} />,
  );
  await user.click(row('Asia'));
  await user.keyboard('{ArrowUp}{ArrowDown}');
  expect(itemMenu).not.toHaveBeenCalled();
  await openMenuOn(user, 'Asia');
  expect(menuItem('Open Asia')).toBeInTheDocument();
  expect(new Set(itemMenu.mock.calls.map(([place]) => place.id))).toEqual(new Set(['asia']));
});

it('UIC-TREE-3.10 expands every loaded branch from any row by default', async () => {
  const user = userEvent.setup();
  const onExpandedChange = vi.fn();
  render(
    <Tree
      aria-label="Places"
      items={places}
      getTextValue={getTextValue}
      onExpandedChange={onExpandedChange}
    />,
  );
  const menu = await openMenuOn(user, 'Ocean');
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Expand all', 'Collapse all']);
  expect(menuItem('Expand all')).toHaveFocus();
  expect(menuItem('Collapse all')).toHaveAttribute('aria-disabled', 'true');
  await user.keyboard('{Enter}');
  expect(row('Paris')).toBeInTheDocument();
  expect(row('Japan')).toBeInTheDocument();
  expect(new Set(onExpandedChange.mock.lastCall?.[0])).toEqual(
    new Set(['europe', 'france', 'asia']),
  );
  await waitFor(() => expect(row('Ocean')).toHaveFocus());
});

it.each([
  ['drawn in flow', {}],
  ['virtualized', { virtualized: true }],
  ['filtered', { filterText: 'paris' }],
])(
  'UIC-TREE-3.10 moves focus to the top-level row when Collapse all hides the row (%s)',
  async (_case, props) => {
    const user = userEvent.setup();
    render(
      <>
        <Tree
          aria-label="Places"
          items={places}
          getTextValue={getTextValue}
          defaultExpandedKeys={['europe', 'france', 'asia']}
          {...props}
        />
        <button type="button">After</button>
      </>,
    );
    await openMenuOn(user, 'Paris');
    await user.click(menuItem('Collapse all'));
    expect(screen.queryByRole('row', { name: 'Paris' })).not.toBeInTheDocument();
    await waitFor(() => expect(row('Europe')).toHaveFocus());
  },
);

it('UIC-TREE-3.10 collapses every branch and disables what would change nothing', async () => {
  const user = userEvent.setup();
  render(
    <Tree
      aria-label="Places"
      items={places}
      getTextValue={getTextValue}
      defaultExpandedKeys={['europe', 'france', 'asia']}
    />,
  );
  await openMenuOn(user, 'Paris');
  expect(menuItem('Expand all')).toHaveAttribute('aria-disabled', 'true');
  await user.click(menuItem('Collapse all'));
  expect(screen.queryByRole('row', { name: 'France' })).not.toBeInTheDocument();
  expect(screen.queryByRole('row', { name: 'Japan' })).not.toBeInTheDocument();
  expect(row('Europe')).toHaveAttribute('aria-expanded', 'false');
});

it('UIC-TREE-3.10 follows the owner entries and leaves the owner its own keys', async () => {
  const user = userEvent.setup();
  const onItemMenuAction = vi.fn();
  render(
    <Tree
      aria-label="Places"
      items={places}
      getTextValue={getTextValue}
      itemMenu={[{ id: 'open', label: 'Open' }]}
      onItemMenuAction={onItemMenuAction}
    />,
  );
  const menu = await openMenuOn(user, 'Europe');
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Open', 'Expand all', 'Collapse all']);
  expect(within(menu).getByRole('separator')).toBeInTheDocument();
  await user.click(menuItem('Expand all'));
  expect(onItemMenuAction).not.toHaveBeenCalled();
  await openMenuOn(user, 'Europe');
  await user.click(menuItem('Open'));
  expect(onItemMenuAction).toHaveBeenCalledExactlyOnceWith(
    'open',
    expect.objectContaining({ id: 'europe' }),
    expect.any(HTMLElement),
  );
});

it('UIC-TREE-3.10 reports a controlled expansion and leaves unloaded branches closed', async () => {
  const user = userEvent.setup();
  const lazy: Place[] = [
    { id: 'shelf', name: 'Shelf', children: [{ id: 'box', name: 'Box', isLazy: true }] },
  ];
  function Controlled() {
    const [expanded, setExpanded] = useState<Set<Key>>(new Set());
    return (
      <Tree
        aria-label="Storage"
        items={lazy}
        getTextValue={getTextValue}
        hasChildItems={(place) => place.isLazy ?? false}
        expandedKeys={expanded}
        onExpandedChange={setExpanded}
      />
    );
  }
  render(<Controlled />);
  await openMenuOn(user, 'Shelf');
  await user.click(menuItem('Expand all'));
  expect(row('Box')).toHaveAttribute('aria-expanded', 'false');
  await openMenuOn(user, 'Box');
  expect(menuItem('Expand all')).toHaveAttribute('aria-disabled', 'true');
  await user.click(menuItem('Collapse all'));
  expect(screen.queryByRole('row', { name: 'Box' })).not.toBeInTheDocument();
});

it('UIC-TREE-3.10 keeps the browser menu on a tree without branches or with the entries off', async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <Tree aria-label="Places" items={[ocean]} getTextValue={getTextValue} />,
  );
  await user.pointer({ keys: '[MouseRight]', target: row('Ocean') });
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  rerender(
    <Tree aria-label="Places" items={places} getTextValue={getTextValue} expansionMenu={false} />,
  );
  await user.pointer({ keys: '[MouseRight]', target: row('Europe') });
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});

it('UIC-TREE-3.10 disables Expand all while every branch a filter shows is open', async () => {
  const user = userEvent.setup();
  render(filteredTree('Japan'));
  await openMenuOn(user, 'Asia');
  expect(menuItem('Expand all')).toHaveAttribute('aria-disabled', 'true');
  await user.click(menuItem('Collapse all'));
  await openMenuOn(user, 'Asia');
  expect(menuItem('Collapse all')).toHaveAttribute('aria-disabled', 'true');
  await user.click(menuItem('Expand all'));
  expect(row('Japan')).toBeInTheDocument();
});

it('UIC-TREE-3.10 collapses under a filter and expands every branch once it clears', async () => {
  const user = userEvent.setup();
  const { rerender } = render(filteredTree('Japan'));
  await openMenuOn(user, 'Japan');
  expect(menuItem('Collapse all')).not.toHaveAttribute('aria-disabled');
  await user.click(menuItem('Collapse all'));
  expect(screen.queryByRole('row', { name: 'Japan' })).not.toBeInTheDocument();
  rerender(filteredTree(''));
  expect(screen.queryByRole('row', { name: 'Japan' })).not.toBeInTheDocument();
  await openMenuOn(user, 'Asia');
  await user.click(menuItem('Expand all'));
  expect(row('Paris')).toBeInTheDocument();
});

it('UIC-TREE-3.10 UIC-TREE-2.5 refreshes no branch on Expand all, and one the reader then expands', async () => {
  const user = userEvent.setup();
  const load = vi.fn<(place: Place) => Promise<void>>().mockResolvedValue();
  render(
    <Tree
      aria-label="Places"
      items={places}
      getTextValue={getTextValue}
      refreshOnExpand
      onLoadChildren={load}
    />,
  );
  await openMenuOn(user, 'Ocean');
  await user.click(menuItem('Expand all'));
  expect(row('Paris')).toBeInTheDocument();
  expect(load).not.toHaveBeenCalled();
  await user.click(row('Asia'));
  await user.keyboard('{ArrowLeft}{ArrowRight}');
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  expect(load.mock.lastCall?.[0]).toMatchObject({ id: 'asia' });
});

it('UIC-TREE-2.5 refreshes a branch the reader expands after the owner turned Expand all down', async () => {
  const user = userEvent.setup();
  const load = vi.fn<(place: Place) => Promise<void>>().mockResolvedValue();
  function OneAtATime() {
    const [expanded, setExpanded] = useState<Set<Key>>(new Set());
    return (
      <Tree
        aria-label="Places"
        items={places}
        getTextValue={getTextValue}
        refreshOnExpand
        onLoadChildren={load}
        expandedKeys={expanded}
        onExpandedChange={(keys) => {
          if (keys.size < 2) setExpanded(keys);
        }}
      />
    );
  }
  render(<OneAtATime />);
  await openMenuOn(user, 'Asia');
  await user.click(menuItem('Expand all'));
  expect(row('Asia')).toHaveAttribute('aria-expanded', 'false');
  await waitFor(() => expect(row('Asia')).toHaveFocus());
  await user.keyboard('{ArrowRight}');
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
});
