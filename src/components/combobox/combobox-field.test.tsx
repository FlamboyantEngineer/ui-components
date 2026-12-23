import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { startTransition, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Form } from '../form/form.js';
import { TextField } from '../text-field/text-field.js';
import { ComboboxField, type ComboboxItem } from './combobox.js';

const cities: ComboboxItem[] = [
  { id: 'oslo', label: 'Oslo' },
  { id: 'rome', label: 'Rome' },
  { id: 'lima', label: 'Lima' },
];

function chipTexts() {
  return within(screen.getByRole('grid', { name: 'Cities selected values' }))
    .getAllByRole('row')
    .map((row) => row.textContent);
}

function prevent(event: { preventDefault: () => void }) {
  event.preventDefault();
}

describe('ComboboxField', () => {
  it('UIC-COMBOBOX-8.1 is named and described by the field, and commits each pick', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(
      <ComboboxField
        label="City"
        description="Where the trip starts"
        defaultItems={cities}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    expect(input).toHaveAccessibleDescription('Where the trip starts');
    await user.click(screen.getByText('City'));
    expect(input).toHaveFocus();
    await user.type(input, 'ro');
    await user.click(await screen.findByRole('option', { name: 'Rome' }));
    expect(onChange).toHaveBeenCalledWith('rome');
    expect(onCommit).toHaveBeenCalledWith('rome');
    expect(input).toHaveValue('Rome');
  });

  it("UIC-COMBOBOX-8.2 shows its form's error for its name beside a text field's", () => {
    render(
      <Form validationErrors={{ city: 'Bad city', name: 'Bad name' }}>
        <TextField label="Name" name="name" />
        <ComboboxField label="City" name="city" defaultItems={cities} />
      </Form>,
    );
    expect(screen.getByText('Bad name')).toBeInTheDocument();
    expect(screen.getByText('Bad city')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'City' })).toHaveAttribute('aria-invalid', 'true');
  });

  it('UIC-COMBOBOX-8.2 blocks an aria form while required and empty, and submits its pick', async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();
    render(
      <Form
        aria-label="Trip"
        validationBehavior="aria"
        onSubmit={(event) => {
          prevent(event);
          submitted(new FormData(event.currentTarget).get('city'));
        }}
      >
        <ComboboxField label="City" name="city" isRequired defaultItems={cities} />
        <button type="submit">Save</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(submitted).not.toHaveBeenCalled();
    const input = screen.getByRole('combobox', { name: /City/ });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await user.type(input, 'li');
    await user.click(await screen.findByRole('option', { name: 'Lima' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(submitted).toHaveBeenCalledWith('lima');
  });

  it('UIC-COMBOBOX-8.1 names a multiple field’s chips by its label and restores the committed value', async () => {
    const user = userEvent.setup();
    render(
      <ComboboxField
        label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        committedValue={['oslo']}
        showRestoreButton
      />,
    );
    expect(chipTexts()).toEqual(['Oslo']);
    await user.type(screen.getByRole('combobox', { name: 'Cities' }), 'ro');
    await user.click(await screen.findByRole('option', { name: 'Rome' }));
    await user.keyboard('{Escape}');
    expect(chipTexts()).toEqual(['Oslo', 'Rome']);
    await user.click(screen.getByRole('button', { name: 'Restore Cities' }));
    expect(chipTexts()).toEqual(['Oslo']);
  });

  it('UIC-COMBOBOX-8.3 fills a required aria form with typed text and submits it', async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();
    const onCommit = vi.fn();
    render(
      <Form
        aria-label="Trip"
        validationBehavior="aria"
        onSubmit={(event) => {
          prevent(event);
          submitted(new FormData(event.currentTarget).get('city'));
        }}
      >
        <ComboboxField
          label="City"
          name="city"
          isRequired
          allowsCustomValue
          defaultItems={cities}
          onCommit={onCommit}
        />
        <button type="submit">Save</button>
      </Form>,
    );
    const input = screen.getByRole('combobox', { name: /City/ });
    await user.type(input, 'Paris');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onCommit).toHaveBeenCalledWith({ text: 'Paris' });
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(submitted).toHaveBeenCalledWith('Paris');
  });

  it('UIC-COMBOBOX-8.3 reports typed text as it changes and commits it on Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(
      <ComboboxField
        label="City"
        allowsCustomValue
        defaultItems={cities}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    await user.type(input, 'Bergen');
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Bergen' });
    expect(onCommit).not.toHaveBeenCalled();
    await user.keyboard('{Escape}{Enter}');
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith({ text: 'Bergen' });
    expect(input).toHaveValue('Bergen');
  });

  it('UIC-COMBOBOX-8.3 commits a pick as its id and typed text over it as text', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <>
        <ComboboxField label="City" allowsCustomValue defaultItems={cities} onCommit={onCommit} />
        <button type="button">Elsewhere</button>
      </>,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    await user.type(input, 'ro');
    await user.click(await screen.findByRole('option', { name: 'Rome' }));
    expect(onCommit).toHaveBeenLastCalledWith({ id: 'rome' });
    expect(input).toHaveValue('Rome');
    await user.type(input, 'x');
    await user.keyboard('{Escape}');
    expect(onCommit).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onCommit).toHaveBeenLastCalledWith({ text: 'Romex' });
    expect(input).toHaveValue('Romex');
  });

  it('UIC-COMBOBOX-8.3 empties typed text with the clear button', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(
      <ComboboxField
        label="City"
        allowsCustomValue
        defaultItems={cities}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    await user.type(input, 'Paris{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith({ text: 'Paris' });
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input).toHaveValue('');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onCommit).toHaveBeenLastCalledWith(null);
    expect(input).toHaveFocus();
  });

  it('UIC-COMBOBOX-8.3 restores committed typed text and is dirty while it differs', async () => {
    const user = userEvent.setup();
    render(
      <ComboboxField
        label="City"
        allowsCustomValue
        defaultItems={cities}
        committedValue={{ text: 'Paris' }}
        defaultValue={{ text: 'Paris' }}
        showRestoreButton
      />,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    expect(input).toHaveValue('Paris');
    await user.clear(input);
    await user.type(input, 'li');
    await user.click(await screen.findByRole('option', { name: 'Lima' }));
    expect(input).toHaveValue('Lima');
    await user.click(screen.getByRole('button', { name: 'Restore City' }));
    expect(input).toHaveValue('Paris');
    expect(screen.queryByRole('button', { name: 'Restore City' })).not.toBeInTheDocument();
  });

  it('UIC-COMBOBOX-8.3 counts blank typed text as empty', async () => {
    const user = userEvent.setup();
    render(
      <Form aria-label="Trip" validationBehavior="aria" onSubmit={prevent}>
        <ComboboxField
          label="City"
          name="city"
          isRequired
          allowsCustomValue
          defaultItems={cities}
        />
        <button type="submit">Save</button>
      </Form>,
    );
    const input = screen.getByRole('combobox', { name: /City/ });
    await user.type(input, '   ');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('UIC-COMBOBOX-8.1 keeps loading suggestions apart from a pending check', () => {
    const { container, rerender } = render(
      <ComboboxField label="City" defaultItems={cities} loadingState="loading" />,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    expect(input).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('.ui-combobox__spinner')).toBeInTheDocument();
    expect(screen.queryByText('Validating')).not.toBeInTheDocument();
    rerender(<ComboboxField label="City" defaultItems={cities} isPending />);
    expect(screen.getByText('Validating')).toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-busy');
    expect(container.querySelector('.ui-combobox__spinner')).not.toBeInTheDocument();
  });

  it('UIC-FIELD-2.2 commits the option picked when the caller applies changes in a transition', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    function LateCity() {
      const [city, setCity] = useState<Key | null>(cities[0]?.id ?? null);
      return (
        <ComboboxField
          label="City"
          defaultItems={cities}
          value={city}
          onChange={(next) => startTransition(() => setCity(next))}
          onCommit={onCommit}
        />
      );
    }
    render(<LateCity />);
    const input = screen.getByRole('combobox', { name: 'City' });
    await user.clear(input);
    await user.type(input, 'o');
    const option = requireDefined(screen.getAllByRole('option').at(-1));
    const picked = cities.find(
      ({ label }) => typeof label === 'string' && option.textContent?.includes(label),
    );
    await user.click(option);
    expect(onCommit).toHaveBeenLastCalledWith(picked?.id);
  });
});
