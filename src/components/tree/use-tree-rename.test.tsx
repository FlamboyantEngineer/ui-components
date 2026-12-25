import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pressComposingKeys } from '../../../test/composition.js';
import { deferred } from '../../../test/deferred.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { renderBesideSuspending } from '../../../test/suspense.js';
import { Tree } from './tree.js';
import type { TreeProps } from './tree-props.js';

interface Food {
  id: string;
  name: string;
  children?: Food[];
}

const FOOD: Food[] = [
  { id: 'fruit', name: 'Fruit', children: [{ id: 'apple', name: 'Apple' }] },
  { id: 'nuts', name: 'Nuts' },
  { id: 'oats', name: 'Oats' },
];

function FoodTree(props: Partial<TreeProps<Food>>) {
  return <Tree aria-label="Food" items={FOOD} getTextValue={(item) => item.name} {...props} />;
}

const row = (label: string) => screen.getByRole('row', { name: label });

describe('Tree renaming', () => {
  it('UIC-TREE-7.1 renames a row from the field F2 opens and returns focus to it', async () => {
    const onRename = vi.fn();
    const { container } = render(<FoodTree onRename={onRename} />);
    await userEvent.tab();
    expect(row('Fruit')).toHaveFocus();
    // A chord is the system's or a screen reader's.
    await userEvent.keyboard('{Control>}{F2}{/Control}{Alt>}{F2}{/Alt}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.keyboard('{F2}');
    const field = screen.getByRole('textbox', { name: 'Rename Fruit' });
    expect(field).toHaveFocus();
    expect(field).toHaveValue('Fruit');
    expect(field).toHaveClass('ui-tree__rename-input');
    expect(field.closest('.ui-tree__label')).not.toBeNull();
    expectHooksMatchSpec(container, 'TREE', { slots: ['rename-input'] });

    // Typed keys edit the name: no typeahead, no expansion.
    await userEvent.keyboard('{Control>}a{/Control}Berries{ArrowRight} {Enter}');
    expect(onRename).toHaveBeenCalledWith(FOOD[0], 'Berries');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(row('Fruit')).toHaveFocus();
    expect(row('Fruit')).toHaveAttribute('aria-expanded', 'false');

    await userEvent.keyboard('{F2}Grains{Escape}');
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(row('Fruit')).toHaveFocus();
  });

  it('UIC-TREE-7.1 renames on blur, ignores unchanged or blank names and refused rows', async () => {
    const onRename = vi.fn();
    render(<FoodTree onRename={onRename} canRename={(item) => item.id !== 'oats'} />);
    await userEvent.click(row('Nuts'));
    await userEvent.keyboard('{F2}');
    await userEvent.keyboard('{Control>}a{/Control}Seeds');
    await userEvent.click(row('Fruit'));
    expect(onRename).toHaveBeenLastCalledWith(FOOD[1], 'Seeds');

    await userEvent.click(row('Nuts'));
    await userEvent.keyboard('{F2}{Enter}');
    await userEvent.keyboard('{F2}{Control>}a{/Control}   {Enter}');
    expect(onRename).toHaveBeenCalledTimes(1);

    await userEvent.click(row('Oats'));
    await userEvent.keyboard('{F2}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TREE-7.1 leaves F2 alone without onRename', async () => {
    render(<FoodTree />);
    await userEvent.tab();
    await userEvent.keyboard('{F2}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TREE-7.1 leaves Enter and Escape to an input method while it composes', async () => {
    const onRename = vi.fn();
    render(<FoodTree onRename={onRename} />);
    await userEvent.tab();
    await userEvent.keyboard('{F2}{Control>}a{/Control}Nuts and seeds');
    const field = screen.getByRole('textbox', { name: 'Rename Fruit' });
    pressComposingKeys(field);
    expect(onRename).not.toHaveBeenCalled();
    expect(field).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onRename).toHaveBeenCalledWith(FOOD[0], 'Nuts and seeds');
  });
});

describe('Tree async renaming', () => {
  it('UIC-TREE-7.3 retains a rejected draft and lets Enter retry it', async () => {
    const user = userEvent.setup();
    const rename = vi
      .fn()
      .mockRejectedValueOnce(new Error('Name is reserved'))
      .mockResolvedValueOnce(undefined);
    const { container } = render(<FoodTree onRename={rename} />);
    await user.tab();
    await user.keyboard('{F2}Berries{Enter}');
    expect(await screen.findByText('Name is reserved')).toBeVisible();
    expectHooksMatchSpec(container, 'TREE', { slots: ['rename-input', 'rename-error'] });
    const input = screen.getByRole('textbox', { name: 'Rename Fruit' });
    expect(input).toHaveValue('Berries');
    expect(input).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(row('Fruit')).toHaveFocus();
    expect(rename).toHaveBeenLastCalledWith(FOOD[0], 'Berries');
  });

  it('UIC-TREE-7.3 does not resubmit a rejected draft when focus leaves it unchanged', async () => {
    const user = userEvent.setup();
    const rename = vi.fn(() => Promise.reject(new Error('Name is reserved')));
    render(<FoodTree onRename={rename} />);
    await user.tab();
    await user.keyboard('{F2}Berries{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Name is reserved');
    await user.click(row('Nuts'));
    const input = screen.getByRole('textbox', { name: 'Rename Fruit' });
    expect(input).toHaveValue('Berries');
    await user.click(input);
    await user.click(row('Oats'));
    expect(rename).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Name is reserved');

    await user.click(input);
    await user.keyboard('{Enter}');
    expect(rename).toHaveBeenCalledTimes(2);
    await screen.findByRole('alert');
    await user.keyboard('{Control>}a{/Control}Grapes');
    await user.click(row('Nuts'));
    expect(rename).toHaveBeenCalledTimes(3);
    expect(rename).toHaveBeenLastCalledWith(FOOD[0], 'Grapes');
  });

  it('UIC-TREE-7.3 keeps a failed blur rename open without taking focus back', async () => {
    const user = userEvent.setup();
    const rename = vi.fn(() => Promise.reject(new Error('Name is reserved')));
    render(<FoodTree onRename={rename} />);
    await user.tab();
    await user.keyboard('{F2}Berries');
    await user.click(row('Nuts'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name is reserved');
    expect(screen.getByRole('textbox', { name: 'Rename Fruit' })).toHaveValue('Berries');
    expect(row('Nuts')).toHaveFocus();
  });

  it('UIC-TREE-7.3 keeps a pending draft read-only and ignores duplicate submits', async () => {
    const user = userEvent.setup();
    const rename = vi.fn(() => new Promise<void>(() => {}));
    const { container } = render(<FoodTree onRename={rename} />);
    await user.tab();
    await user.keyboard('{F2}Berries{Enter}{Enter}');
    expectHooksMatchSpec(container, 'TREE', { slots: ['rename-input'] });
    expect(screen.getByRole('textbox', { name: 'Rename Fruit' })).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox', { name: 'Rename Fruit' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(rename).toHaveBeenCalledTimes(1);
  });
});

it('UIC-TREE-7.3 ignores a pending rename after its row was revoked and edited again', async () => {
  const user = userEvent.setup();
  const pending = deferred();
  const { rerender } = render(<FoodTree onRename={() => pending.promise} />);
  await user.tab();
  await user.keyboard('{F2}Berries{Enter}');
  rerender(<FoodTree onRename={() => pending.promise} disabledKeys={['fruit']} />);
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  rerender(<FoodTree onRename={() => pending.promise} />);
  await user.click(row('Fruit'));
  await user.keyboard('{F2}Fresh fruit');
  await act(async () => {
    pending.resolve();
    await pending.promise;
  });
  expect(screen.getByRole('textbox', { name: 'Rename Fruit' })).toHaveValue('Fresh fruit');
});

it.each(['while hidden', 'during the next edit'])(
  'UIC-TREE-7.3 retires a pending rename that settles %s after Activity hides it',
  async (when) => {
    const user = userEvent.setup();
    const pending = deferred();
    const rename = vi.fn().mockReturnValueOnce(pending.promise);
    const tree = (mode: 'hidden' | 'visible', name: string) => (
      <Activity mode={mode}>
        <FoodTree items={[{ id: 'fruit', name }]} onRename={rename} />
      </Activity>
    );
    const { rerender } = render(tree('visible', 'Fruit'));
    await user.tab();
    await user.keyboard('{F2}Berries{Enter}');
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-busy', 'true');
    rerender(tree('hidden', 'Fruit'));
    if (when === 'while hidden') await act(async () => pending.resolve());
    rerender(tree('visible', 'Fresh fruit'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await user.click(row('Fresh fruit'));
    await user.keyboard('{F2}Grapes');
    if (when === 'during the next edit') {
      await act(async () => pending.reject(new Error('Obsolete')));
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Grapes');
    await user.keyboard('{Enter}');
    expect(rename).toHaveBeenCalledTimes(2);
    expect(rename).toHaveBeenLastCalledWith({ id: 'fruit', name: 'Fresh fruit' }, 'Grapes');
  },
);

it('UIC-TREE-7.3 keeps a pending rename through a Suspense fallback and shows its failure', async () => {
  const user = userEvent.setup();
  const pending = deferred();
  const { suspend, resume } = renderBesideSuspending(<FoodTree onRename={() => pending.promise} />);
  await user.tab();
  await user.keyboard('{F2}Berries{Enter}');
  await suspend();
  await resume();
  expect(screen.getByRole('textbox')).toHaveAttribute('aria-busy', 'true');
  await act(async () => pending.reject(new Error('Name in use')));
  expect(screen.getByRole('alert')).toHaveTextContent('Name in use');
  expect(screen.getByRole('textbox')).toHaveValue('Berries');
});
