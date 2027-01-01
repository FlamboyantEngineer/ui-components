import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FOOD, type Food } from '../../../test/tree-fixtures.js';
import { Button } from '../button/button.js';
import { Tree } from './tree.js';
import type { TreeProps } from './tree-props.js';

const name = (item: Food) => item.name;

function FoodTree(props: Partial<TreeProps<Food>>) {
  return (
    <Tree
      aria-label="Food"
      items={FOOD}
      getTextValue={name}
      defaultExpandedKeys={['fruit']}
      {...props}
    />
  );
}

const row = (label: string) => screen.getByRole('row', { name: label });

describe('Tree status dots and leading actions', () => {
  it('UIC-TREE-3.11 draws a status dot at the end of a row and reads it in its description', () => {
    const { container } = render(
      <FoodTree
        isItemNew={(item) => item.id === 'pear'}
        getStatus={(item) =>
          item.id === 'apple' || item.id === 'pear'
            ? { tone: 'warning', description: 'Unsaved changes' }
            : null
        }
      />,
    );
    const dot = row('Apple').querySelector('.ui-tree__status');
    expect(dot).toHaveClass('ui-status-dot');
    expect(dot).toHaveAttribute('data-tone', 'warning');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    expect(row('Apple')).toHaveAttribute('aria-description', 'Unsaved changes');
    // A new row reads that it is new first.
    expect(row('Pear')).toHaveAttribute('aria-description', 'New, Unsaved changes');
    expect(row('Fruit')).not.toHaveAttribute('aria-description');
    expect(row('Fruit').querySelector('.ui-tree__status')).toBeNull();
    expectHooksMatchSpec(container, 'TREE', {
      slots: ['item', 'expand', 'expand-spacer', 'label', 'new-mark', 'status'],
    });
  });

  it('UIC-TREE-1.4 draws leading controls after the expand button, before the label', async () => {
    const user = userEvent.setup();
    const onHide = vi.fn();
    const { container } = render(
      <FoodTree
        renderLeadingActions={(item) =>
          item.id === 'nuts' ? null : (
            <Button size="sm" variant="ghost" onPress={() => onHide(item.id)}>
              Hide {item.name}
            </Button>
          )
        }
      />,
    );
    const apple = row('Apple');
    const leading = apple.querySelector('.ui-tree__leading-actions');
    expect(leading).not.toBeNull();
    const parts = [
      ...apple.querySelectorAll(
        '.ui-tree__expand-spacer, .ui-tree__leading-actions, .ui-tree__label',
      ),
    ];
    expect(parts.map((part) => part.className.split(' ')[0])).toEqual([
      'ui-tree__expand-spacer',
      'ui-tree__leading-actions',
      'ui-tree__label',
    ]);
    expect(row('Nuts').querySelector('.ui-tree__leading-actions')).toBeNull();
    await user.click(within(apple).getByRole('button', { name: 'Hide Apple' }));
    expect(onHide).toHaveBeenCalledWith('apple');
    expectHooksMatchSpec(container, 'TREE', {
      slots: ['item', 'expand', 'expand-spacer', 'label', 'leading-actions'],
    });
  });
});
