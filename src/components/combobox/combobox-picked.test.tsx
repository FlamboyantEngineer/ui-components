import { render, screen, waitFor } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { Form } from '../form/form.js';
import { Combobox, type ComboboxLoader, type ComboboxOption } from './combobox.js';

const cities: ComboboxOption[] = ['Paris', 'Lima', 'Oslo', 'Lisbon', 'Cairo'].map((name) => ({
  id: name.toLowerCase(),
  label: name,
}));

const findCities: ComboboxLoader = async (query) => {
  const needle = query.toLowerCase();
  return cities.filter((city) => city.label.toLowerCase().includes(needle));
};

function input() {
  return screen.getByRole('combobox');
}

function submitted(name: string) {
  const form = input().closest('form');
  return form ? new FormData(form).getAll(name) : [];
}

/** Replaces the input's text in one input event, as a paste over a selection does. */
async function setText(user: UserEvent, text: string) {
  const field = elementOf(input(), 'HTMLInputElement');
  field.setSelectionRange(0, field.value.length);
  await user.paste(text);
}

/** Picks Paris from a search, then searches for something that does not list it. */
async function pickThenSearchAgain(user: UserEvent, pickedText = 'Paris') {
  await user.click(input());
  await setText(user, 'par');
  await user.click(await screen.findByRole('option', { name: 'Paris' }));
  expect(input()).toHaveValue(pickedText);
  await setText(user, 'li');
  await waitFor(() =>
    expect(screen.queryAllByRole('option').map((option) => option.textContent)).toEqual([
      'Lima',
      'Lisbon',
    ]),
  );
}

function Filtered() {
  const [text, setTextState] = useState('');
  const items = cities.filter((city) => city.label.toLowerCase().includes(text.toLowerCase()));
  return (
    <Form>
      <Combobox aria-label="City" name="city" items={items} onInputChange={setTextState} />
    </Form>
  );
}

describe('Combobox picked options', () => {
  it.each([['{Tab}'], ['{Escape}'], ['{Enter}']])(
    'UIC-COMBOBOX-3.7 keeps naming its own pick after a later search, left with %s',
    async (leave) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <Form>
          <Combobox
            aria-label="City"
            name="city"
            loadItems={findCities}
            searchDelay={0}
            onChange={onChange}
          />
        </Form>,
      );
      await pickThenSearchAgain(user);
      await user.keyboard(leave);
      expect(input()).toHaveValue('Paris');
      expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
      expect(submitted('city')).toEqual(['paris']);
      expect(onChange).toHaveBeenCalledTimes(1);
    },
  );

  it('UIC-COMBOBOX-3.7 labels the chips of its own picks after a later search', async () => {
    const user = userEvent.setup();
    render(
      <Form>
        <Combobox
          aria-label="Cities"
          name="cities"
          selectionMode="multiple"
          loadItems={findCities}
          searchDelay={0}
        />
      </Form>,
    );
    await pickThenSearchAgain(user, '');
    await user.click(screen.getByRole('option', { name: 'Lima' }));
    await setText(user, 'cai');
    await screen.findByRole('option', { name: 'Cairo' });
    await user.keyboard('{Escape}');
    expect(screen.getByRole('row', { name: 'Paris' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Lima' })).toBeInTheDocument();
    expect(submitted('cities')).toEqual(['paris', 'lima']);
  });

  it('UIC-COMBOBOX-3.7 keeps naming its own pick when caller-filtered items change', async () => {
    const user = userEvent.setup();
    render(<Filtered />);
    await pickThenSearchAgain(user);
    await user.tab();
    expect(input()).toHaveValue('Paris');
    expect(submitted('city')).toEqual(['paris']);
  });

  it.each([
    { name: 'the caller holds', props: { value: 'paris' } },
    { name: 'it starts with', props: { defaultValue: 'paris' } },
  ])('UIC-COMBOBOX-3.7 keeps naming a value $name once the items drop it', async ({ props }) => {
    const user = userEvent.setup();
    const { rerender } = render(<Combobox aria-label="City" {...props} items={cities} />);
    expect(input()).toHaveValue('Paris');
    rerender(<Combobox aria-label="City" {...props} items={cities.slice(1)} />);
    await user.click(input());
    await setText(user, 'z');
    expect(input()).toHaveValue('z');
    await user.tab();
    expect(input()).toHaveValue('Paris');
  });

  it('UIC-COMBOBOX-3.7 names a pick the caller takes later from the list it was picked in', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Combobox aria-label="City" value={null} items={cities} />);
    await user.click(input());
    await user.click(screen.getByRole('button', { name: 'Show suggestions' }));
    await user.click(await screen.findByRole('option', { name: 'Paris' }));
    rerender(<Combobox aria-label="City" value={null} items={[]} />);
    rerender(<Combobox aria-label="City" value="paris" items={[]} />);
    expect(input()).toHaveValue('Paris');
  });

  it('UIC-COMBOBOX-3.7 forgets a pick once cleared and still empties an id nothing names', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <Form>
        <Combobox aria-label="City" name="city" loadItems={findCities} searchDelay={0} />
      </Form>,
    );
    await pickThenSearchAgain(user);
    await user.keyboard('{Escape}{Escape}');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input()).toHaveValue('');
    expect(submitted('city')).toEqual(['']);
    rerender(
      <Form>
        <Combobox aria-label="City" name="city" value="atlantis" loadItems={findCities} />
      </Form>,
    );
    expect(input()).toHaveValue('');
  });

  it('UIC-COMBOBOX-5.1 opens after a pick on the empty search, not the picked label', async () => {
    const user = userEvent.setup();
    const loadItems = vi.fn(findCities);
    render(
      <Combobox aria-label="City" loadItems={loadItems} minSearchLength={0} searchDelay={0} />,
    );
    await user.click(input());
    await setText(user, 'par');
    await user.click(await screen.findByRole('option', { name: 'Paris' }));
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(cities.length));
    expect(loadItems).toHaveBeenLastCalledWith('', expect.any(AbortSignal));
    expect(input()).toHaveValue('Paris');
    await user.keyboard('{Backspace}');
    await waitFor(() =>
      expect(loadItems).toHaveBeenLastCalledWith('Pari', expect.any(AbortSignal)),
    );
  });

  it('UIC-COMBOBOX-5.1 lists the given items after a pick when the empty text is too short', async () => {
    const user = userEvent.setup();
    const loadItems = vi.fn(findCities);
    const recent = cities.slice(3);
    render(<Combobox aria-label="City" loadItems={loadItems} items={recent} searchDelay={0} />);
    await user.click(input());
    await setText(user, 'par');
    await user.click(await screen.findByRole('option', { name: 'Paris' }));
    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(screen.queryAllByRole('option').map((option) => option.textContent)).toEqual([
        'Lisbon',
        'Cairo',
      ]),
    );
    expect(loadItems).toHaveBeenCalledTimes(1);
  });
});
