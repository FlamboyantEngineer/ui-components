import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { recordIntersections } from '../../../test/observers.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { Combobox, type ComboboxLoader } from './combobox.js';

const fruit = [
  { id: 'apple', label: 'Apple' },
  { id: 'banana', label: 'Banana' },
];
const input = () => screen.getByRole('combobox', { name: 'Fruit' });

it('UIC-COMBOBOX-5.9 goes through the list header with Tab, then leaves with the highlighted option', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <>
      <Combobox
        aria-label="Fruit"
        defaultItems={fruit}
        onChange={onChange}
        listHeader={
          <>
            <input aria-label="Starts with" />
            <SegmentedChoice
              aria-label="Season"
              selectionMode="multiple"
              options={[
                { id: 'summer', label: 'Summer' },
                { id: 'winter', label: 'Winter' },
              ]}
            />
          </>
        }
      />
      <button type="button">After</button>
    </>,
  );
  await user.click(input());
  await user.keyboard('{ArrowDown}');
  await screen.findByRole('listbox');
  expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('data-focused', 'true');
  await user.tab();
  expect(screen.getByRole('textbox', { name: 'Starts with' })).toHaveFocus();
  await user.tab({ shift: true });
  expect(input()).toHaveFocus();
  await user.tab();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Summer' })).toHaveFocus();
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  await user.tab();
  expect(input()).toHaveFocus();
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
  await user.tab();
  expect(onChange).toHaveBeenCalledExactlyOnceWith('apple', { reason: 'select' });
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(input()).toHaveValue('Apple');
  expect(input()).not.toHaveFocus();
});

it('UIC-COMBOBOX-5.9 treats a radio group in the header as one stop', async () => {
  const user = userEvent.setup();
  render(
    <Combobox
      aria-label="Fruit"
      defaultItems={fruit}
      listHeader={
        <>
          <input type="radio" name="season" aria-label="Summer" defaultChecked />
          <input type="radio" name="season" aria-label="Winter" />
        </>
      }
    />,
  );
  await user.click(input());
  await user.keyboard('{ArrowDown}');
  await screen.findByRole('listbox');
  await user.tab();
  expect(screen.getByRole('radio', { name: 'Summer' })).toHaveFocus();
  await user.tab();
  expect(input()).toHaveFocus();
});

it('UIC-COMBOBOX-5.9 reaches the retry of a failed next page with Tab', async () => {
  const user = userEvent.setup();
  const intersections = recordIntersections();
  const loadItems = vi.fn<ComboboxLoader>(async (_query, _signal, cursor) => {
    if (cursor !== undefined) throw new Error('offline');
    return { items: fruit, cursor: 'next' };
  });
  render(<Combobox aria-label="Fruit" loadItems={loadItems} searchDelay={0} />);
  await user.type(input(), 'a');
  await screen.findByRole('option', { name: 'Apple' });
  act(() => intersections.reachEnd());
  const retry = await screen.findByRole('button', { name: 'Retry' });
  await user.tab();
  expect(retry).toHaveFocus();
  await user.tab();
  expect(input()).toHaveFocus();
  expect(screen.getByRole('listbox')).toBeInTheDocument();
});
