import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Tree } from './tree.js';

const fruit = { id: 1, name: 'Fruit', children: [{ id: 2, name: 'Apple' }] };
const vegetables = { id: '1', name: 'Vegetables' };
const entries = [fruit, vegetables];
// These tests read the owner's menu alone; tree-expansion-menu.test.tsx covers the tree's own entries.
const base = {
  'aria-label': 'Food',
  items: entries,
  getTextValue: (item: { name: string }) => item.name,
  expansionMenu: false,
};
const row = (name: string) => screen.getByRole('row', { name });

const catalog = (entry: (typeof entries)[number]) => (
  <Tree
    {...base}
    virtualized
    items={[entry]}
    itemMenu={(item) => [{ id: 'open', label: item.name }]}
  />
);

it('UIC-TREE-3.8 keeps a second click on a nested control out of the row action', async () => {
  const user = userEvent.setup();
  const onAction = vi.fn();
  render(
    <Tree
      {...base}
      selectionMode="multiple"
      selectionBehavior="replace"
      onAction={onAction}
      checkboxSelection
      renderActions={() => (
        <>
          <button type="button">
            <span>Info</span>
          </button>
          <a href="#details">Details</a>
        </>
      )}
      onRename={() => undefined}
    />,
  );
  const branch = row('Fruit');
  const inside = within(branch);
  await user.click(branch);
  await user.dblClick(inside.getByText('Info'));
  await user.dblClick(inside.getByRole('link'));
  await user.dblClick(inside.getByRole('button', { name: /Expand/ }));
  await user.dblClick(inside.getByRole('checkbox'));
  await user.click(branch);
  await user.keyboard('{F2}');
  await user.dblClick(inside.getByRole('textbox'));
  expect(onAction).not.toHaveBeenCalled();
});

afterEach(() => vi.useRealTimers());

it('UIC-TREE-3.8 keeps native button and link presses out of primary activation', async () => {
  const user = userEvent.setup();
  const onItemActivate = vi.fn();
  render(
    <Tree
      {...base}
      onItemActivate={onItemActivate}
      renderActions={() => (
        <>
          <button type="button">
            <span>More</span>
          </button>
          <a href="#info">Info</a>
        </>
      )}
    />,
  );
  const branch = row('Fruit');
  const inside = within(branch);
  await user.click(inside.getByText('More'));
  await user.keyboard('{Enter}');
  await user.click(inside.getByRole('link'));
  await user.keyboard('{Enter}');
  expect(onItemActivate).not.toHaveBeenCalled();
  await user.click(screen.getByText('Fruit'));
  expect(onItemActivate).toHaveBeenCalledExactlyOnceWith(fruit, branch);
  expect(branch).toHaveAttribute('aria-expanded', 'false');
});

it('UIC-TREE-3.8 activates the selected item and reports a double-click separately', async () => {
  const user = userEvent.setup();
  const onAction = vi.fn();
  const onItemActivate = vi.fn();
  const onItemDoubleClick = vi.fn();
  render(
    <Tree
      {...base}
      selectionMode="multiple"
      selectionBehavior="replace"
      onAction={onAction}
      onItemActivate={onItemActivate}
      onItemDoubleClick={onItemDoubleClick}
    />,
  );
  const branch = row('Fruit');
  await user.click(branch);
  expect(onItemActivate).not.toHaveBeenCalled();
  expect(branch).toHaveAttribute('aria-selected', 'true');
  await user.keyboard('{Enter}');
  expect(onAction).toHaveBeenCalledWith(1);
  expect(onItemActivate).toHaveBeenCalledWith(fruit, branch);
  expect(onItemDoubleClick).not.toHaveBeenCalled();
  await user.dblClick(screen.getByText('Vegetables'));
  expect(onItemDoubleClick).toHaveBeenCalledWith(
    vegetables,
    expect.objectContaining({ type: 'dblclick' }),
  );
  expect(onItemActivate).toHaveBeenCalledTimes(2);
  expect(onItemActivate).toHaveBeenLastCalledWith(vegetables, row('Vegetables'));
  expect(onAction).toHaveBeenLastCalledWith('1');
});

it('UIC-TREE-3.8 gives the owner first refusal of a double-click and ignores disabled rows', async () => {
  const user = userEvent.setup();
  const onItemActivate = vi.fn();
  const onItemDoubleClick = vi.fn();
  render(
    <Tree
      {...base}
      selectionMode="single"
      selectionBehavior="replace"
      disabledKeys={['1']}
      onItemActivate={onItemActivate}
      onItemDoubleClick={(item, event) => {
        event.preventDefault();
        onItemDoubleClick(item);
      }}
    />,
  );
  await user.dblClick(row('Fruit'));
  await user.dblClick(row('Vegetables'));
  expect(onItemDoubleClick).toHaveBeenCalledExactlyOnceWith(fruit);
  expect(onItemActivate).not.toHaveBeenCalled();
});

it('UIC-TREE-3.9 opens the item menu by pointer or keyboard and returns to its row', async () => {
  const user = userEvent.setup();
  const onItemMenuAction = vi.fn();
  const onItemActivate = vi.fn();
  render(
    <Tree
      {...base}
      itemMenu={(item) => [{ id: 'details', label: 'Details for ' + item.name }]}
      selectionMode="multiple"
      selectionBehavior="replace"
      onItemActivate={onItemActivate}
      onItemMenuAction={onItemMenuAction}
    />,
  );
  await user.click(row('Fruit'));
  const target = row('Vegetables');
  await user.pointer({ keys: '[MouseRight]', target: screen.getByText('Vegetables') });
  expect(await screen.findByRole('menuitem', { name: 'Details for Vegetables' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(onItemMenuAction).toHaveBeenCalledWith('details', vegetables, target);
  await waitFor(() => expect(target).toHaveFocus());
  expect(row('Fruit')).toHaveAttribute('aria-selected', 'true');
  expect(onItemActivate).not.toHaveBeenCalled();
  for (const keys of ['{Shift>}{F10}{/Shift}', '{ContextMenu}']) {
    await user.keyboard(keys);
    expect(await screen.findByRole('menuitem', { name: 'Details for Vegetables' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(target).toHaveFocus());
  }
});

it('UIC-TREE-3.9 skips nested controls, disabled rows and items without a menu', async () => {
  const user = userEvent.setup();
  render(
    <Tree
      {...base}
      defaultExpandedKeys={[1]}
      disabledKeys={[2]}
      itemMenu={(item) => (item.id === '1' ? [] : [{ id: 'show', label: 'Show' }])}
      renderActions={() => <button type="button">Info</button>}
    />,
  );
  const branch = within(row('Fruit'));
  for (const target of [
    row('Vegetables'),
    row('Apple'),
    branch.getByRole('button', { name: /Collapse/ }),
    branch.getByText('Info'),
  ]) {
    await user.pointer({ keys: '[MouseRight]', target });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  }
});

it('UIC-TREE-3.9 opens by long touch without activating the row', async () => {
  vi.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const onItemActivate = vi.fn();
  render(
    <Tree
      {...base}
      itemMenu={[{ id: 'open', label: 'Open' }]}
      onItemActivate={onItemActivate}
      selectionMode="multiple"
      selectionBehavior="replace"
    />,
  );
  const target = row('Fruit');
  await user.pointer({ keys: '[TouchA>]', target });
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(screen.getByRole('menuitem', { name: 'Open' })).toHaveFocus();
  await user.pointer('[/TouchA]');
  expect(screen.getByRole('menuitem', { name: 'Open' })).toHaveFocus();
  expect(onItemActivate).not.toHaveBeenCalled();
  expect(target).toHaveAttribute('aria-selected', 'false');
});

it('UIC-TREE-3.9 keeps focus on a row when its menu is enabled and disabled', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Tree {...base} />);
  const target = row('Vegetables');
  await user.click(target);
  expect(target).toHaveFocus();
  rerender(<Tree {...base} itemMenu={[{ id: 'open', label: 'Open' }]} />);
  expect(target).toHaveFocus();
  await user.keyboard('{ContextMenu}');
  expect(await screen.findByRole('menuitem', { name: 'Open' })).toHaveFocus();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(target).toHaveFocus());
  rerender(<Tree {...base} />);
  expect(target).toHaveFocus();
  await user.keyboard('{ContextMenu}');
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});

it('UIC-TREE-3.9 discards a long touch when a virtualized row changes to another typed id', async () => {
  vi.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const { rerender } = render(catalog(fruit));
  await user.pointer({ keys: '[TouchA>]', target: row('Fruit') });
  rerender(catalog(vegetables));
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  expect(row('Vegetables')).toBeInTheDocument();
});

it.each([false, true])(
  'UIC-TREE-3.9 UIC-TREE-4.7 replaces an open menu command in the same array (new handler %s)',
  async (changeHandler) => {
    const user = userEvent.setup();
    const before = vi.fn();
    const after = changeHandler ? vi.fn() : before;
    const itemMenu = [{ id: 'edit', label: 'Edit' }];
    const { rerender } = render(<Tree {...base} itemMenu={itemMenu} onItemMenuAction={before} />);
    const target = row('Fruit');
    await user.pointer({ keys: '[MouseRight]', target });
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toHaveFocus();

    itemMenu.splice(0, 1, { id: 'view', label: 'View' });
    rerender(<Tree {...base} itemMenu={itemMenu} onItemMenuAction={after} />);
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'View' })).toHaveFocus());
    await user.keyboard('{Enter}');
    expect(after).toHaveBeenCalledExactlyOnceWith('view', fruit, target);
    await waitFor(() => expect(target).toHaveFocus());
  },
);

it('UIC-TREE-3.9 closes a replaced menu with no enabled command', async () => {
  const user = userEvent.setup();
  const onItemMenuAction = vi.fn();
  const itemMenu = [{ id: 'edit', label: 'Edit', isDisabled: false }];
  const tree = () => <Tree {...base} itemMenu={itemMenu} onItemMenuAction={onItemMenuAction} />;
  const { rerender } = render(tree());
  const target = row('Fruit');
  await user.pointer({ keys: '[MouseRight]', target });
  expect(await screen.findByRole('menuitem', { name: 'Edit' })).toHaveFocus();
  itemMenu.splice(0, 1, { id: 'view', label: 'View', isDisabled: true });
  rerender(tree());
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  expect(onItemMenuAction).not.toHaveBeenCalled();
  await waitFor(() => expect(target).toHaveFocus());
});
