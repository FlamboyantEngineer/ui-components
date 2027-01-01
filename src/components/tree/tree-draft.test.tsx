import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FOOD, type Food } from '../../../test/tree-fixtures.js';
import { Button } from '../button/button.js';
import { Tree } from './tree.js';
import type { TreeDraft, TreeDraftAction, TreeProps } from './tree-props.js';

const name = (item: Food) => item.name;

/** A tree whose owner starts a draft from a button and adds the item it creates. */
function FoodTree(
  props: Partial<TreeProps<Food>> & {
    start?: TreeDraft;
    refuse?: string;
    onReport?: (action: TreeDraftAction) => void;
  },
) {
  const { start, refuse, onReport, ...rest } = props;
  const [items, setItems] = useState(FOOD);
  const [draft, setDraft] = useState<TreeDraft | null>(null);
  const onDraftAction = (action: TreeDraftAction) => {
    onReport?.(action);
    if (action.type === 'cancel') setDraft(null);
    else if (refuse && action.name === refuse)
      setDraft((current) => current && { ...current, error: `${refuse} is taken` });
    else {
      setItems((current) => [...current, { id: action.name, name: action.name }]);
      setDraft(null);
    }
  };
  return (
    <>
      <Button onPress={() => setDraft(start ?? { label: 'Food name' })}>New food</Button>
      <Tree
        aria-label="Food"
        items={items}
        getTextValue={name}
        draft={draft}
        onDraftAction={onDraftAction}
        {...rest}
      />
    </>
  );
}

const field = (label = 'Food name') =>
  screen.getByRole<HTMLInputElement>('textbox', { name: label });

describe('Tree new items', () => {
  it('UIC-TREE-10.1 draws the draft first under its parent', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FoodTree start={{ label: 'Fruit name', parentId: 'fruit', placeholder: 'plum' }} />,
    );
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Fruit name')).toHaveFocus());
    const rows = screen.getAllByRole('row');
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Fruit',
      'Fruit name',
      'Apple',
      'Pear',
      'Vegetables',
      'Nuts',
    ]);
    const draftRow = screen.getByRole('row', { name: 'Fruit name' });
    expect(draftRow).toHaveAttribute('data-draft', 'true');
    expect(draftRow).not.toHaveAttribute('aria-disabled');
    expect(draftRow).toHaveAttribute('aria-level', '2');
    expect(field('Fruit name')).toHaveAttribute('placeholder', 'plum');
    expectHooksMatchSpec(container, 'TREE', {
      slots: ['item', 'expand', 'expand-spacer', 'label', 'rename-input'],
    });
  });

  it('UIC-TREE-10.1 leaves the draft out of the keys that move between rows', async () => {
    const user = userEvent.setup();
    render(<FoodTree />);
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field()).toHaveFocus());
    expect(screen.getAllByRole('row')[0]).toHaveAttribute('data-draft', 'true');
    screen.getByRole('row', { name: 'Vegetables' }).focus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('row', { name: 'Fruit' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('row', { name: 'Fruit' })).toHaveFocus();
    expect(field()).toBeInTheDocument();
  });

  it('UIC-TREE-10.1 draws a draft at the top of an empty tree', async () => {
    const user = userEvent.setup();
    render(<FoodTree items={[]} emptyState="Nothing yet" />);
    expect(screen.getByText('Nothing yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field()).toHaveFocus());
    expect(screen.queryByText('Nothing yet')).not.toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(1);
  });

  it('UIC-TREE-10.2 opens the rows above the draft and selects its text', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(
      <FoodTree
        start={{ label: 'Kale name', parentId: 'kale', defaultText: 'kale copy' }}
        onExpandedChange={onExpandedChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Kale name')).toHaveFocus());
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['vegetables', 'kale']));
    expect(screen.getByRole('row', { name: 'Vegetables' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const input = field('Kale name');
    expect(input).toHaveValue('kale copy');
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'kale copy'.length]);
  });

  it('UIC-TREE-10.2 keeps the way to the draft under a filter that matches nothing there', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <FoodTree start={{ label: 'Fruit name', parentId: 'fruit' }} filterText="kale" />,
    );
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Fruit name')).toHaveFocus());
    expect(screen.getByRole('row', { name: 'Fruit' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('row', { name: 'Apple' })).not.toBeInTheDocument();
    rerender(<FoodTree start={{ label: 'Fruit name', parentId: 'fruit' }} />);
    expect(field('Fruit name')).toBeInTheDocument();
  });

  it('UIC-TREE-10.3 creates on Enter with the trimmed name, and a blank name reports nothing', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(<FoodTree onReport={onReport} />);
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field()).toHaveFocus());
    await user.keyboard('   {Enter}');
    expect(onReport).not.toHaveBeenCalled();
    await user.clear(field());
    await user.keyboard('  Plums {Enter}');
    expect(onReport).toHaveBeenCalledWith({ type: 'create', name: 'Plums' });
    expect(screen.getByRole('row', { name: 'Plums' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TREE-10.3 cancels on Escape and gives the focus to the parent row', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(<FoodTree start={{ label: 'Fruit name', parentId: 'fruit' }} onReport={onReport} />);
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Fruit name')).toHaveFocus());
    await user.keyboard('Plum{Escape}');
    expect(onReport).toHaveBeenCalledWith({ type: 'cancel' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('row', { name: 'Fruit' })).toHaveFocus());
  });

  it('UIC-TREE-10.3 cancels when the parent closes, and the buttons create and cancel', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(
      <FoodTree
        start={{
          label: 'Fruit name',
          parentId: 'fruit',
          buttons: { create: 'Add', cancel: 'Drop' },
        }}
        onReport={onReport}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Fruit name')).toHaveFocus());
    const draftRow = screen.getByRole('row', { name: 'Fruit name' });
    expect(within(draftRow).getByRole('button', { name: 'Add' })).toBeDisabled();
    await user.keyboard('Plum');
    await user.click(within(draftRow).getByRole('button', { name: 'Add' }));
    expect(onReport).toHaveBeenLastCalledWith({ type: 'create', name: 'Plum' });
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Fruit name')).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Drop' }));
    expect(onReport).toHaveBeenLastCalledWith({ type: 'cancel' });
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field('Fruit name')).toHaveFocus());
    const fruit = screen.getByRole('row', { name: 'Fruit' });
    await user.click(within(fruit).getByRole('button', { name: /^Collapse/ }));
    expect(onReport).toHaveBeenLastCalledWith({ type: 'cancel' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TREE-10.4 shows a refused name as an alert until the reader types, and Enter tries again', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(<FoodTree refuse="Nuts" onReport={onReport} />);
    await user.click(screen.getByRole('button', { name: 'New food' }));
    await waitFor(() => expect(field()).toHaveFocus());
    await user.keyboard('Nuts{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Nuts is taken');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAccessibleDescription('Nuts is taken');
    expect(field()).toHaveFocus();
    await user.keyboard('x');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(field()).not.toHaveAttribute('aria-invalid');
    await user.keyboard('{Backspace}{Enter}');
    expect(onReport).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert')).toHaveTextContent('Nuts is taken');
  });
});
