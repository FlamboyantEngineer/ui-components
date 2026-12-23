// What select all costs in a collection with sections: a count of the steps, never a time.

import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ComponentProps, useContext } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  GridList,
  GridListItem,
  GridListSection,
  type ListState,
  ListStateContext,
} from '../src/primitives/index.js';

const sectionIds = Array.from({ length: 12 }, (_, index) => `section-${String(index)}`);

/** A row's element, which hands on the state of the list around it. */
function ProbeRow({
  onState,
  ...props
}: ComponentProps<'div'> & { onState: (state: ListState<unknown> | null) => void }) {
  onState(useContext(ListStateContext));
  return <div {...props} />;
}

describe('select all', () => {
  it('UIC-PRIMITIVES-3.9 reads each item of a sectioned collection once, and the keys once per render', async () => {
    const user = userEvent.setup();
    let state: ListState<unknown> | null = null;
    render(
      <GridList aria-label="Items" selectionMode="multiple" disabledKeys={['item-section-3']}>
        {sectionIds.map((id) => (
          <GridListSection key={id} id={id} aria-label={id}>
            <GridListItem
              id={`item-${id}`}
              textValue={id}
              render={(props) => (
                <ProbeRow
                  {...props}
                  onState={(next) => {
                    state = next;
                  }}
                />
              )}
            >
              {id}
            </GridListItem>
          </GridListSection>
        ))}
      </GridList>,
    );
    await user.click(screen.getByRole('row', { name: 'section-0' }));
    await user.keyboard('{Control>}a{/Control}');
    const { collection, selectionManager } = readState(state);
    const steps = vi.spyOn(collection, 'getKeyAfter');
    const keys = selectionManager.selectedKeys;
    expect([...keys]).toEqual(
      sectionIds.filter((id) => id !== 'section-3').map((id) => `item-${id}`),
    );
    expect(steps.mock.calls.length).toBeLessThanOrEqual(3 * sectionIds.length);
    expect(selectionManager.selectedKeys).toBe(keys);
  });
});

function readState(state: ListState<unknown> | null) {
  if (!state) throw new Error('The collection drew no item.');
  expect(state.selectionManager.rawSelection).toBe('all');
  return state;
}
