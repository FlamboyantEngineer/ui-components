import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import type { ControlSize } from '../../core/props.js';
import { SelectField, type SelectFieldOption } from './select-field.js';

const fruit: SelectFieldOption[] = ['Apple', 'Apricot', 'Banana', 'Fig', 'Kiwi'].map((label) => ({
  id: label.toLowerCase(),
  label,
}));
const chosen = ['apple', 'fig'];

const findFruit = () => Promise.resolve(fruit);

/** A multiple select that holds as many values as it may. */
function FullBasket({ size }: { size: ControlSize }) {
  return (
    <SelectField
      label="Basket"
      selectionMode="multiple"
      options={fruit}
      defaultValue={chosen}
      maxValues={2}
      size={size}
    />
  );
}

/** A select whose options come from a search. */
function RemoteFruit({ size }: { size: ControlSize }) {
  return (
    <SelectField label="Fruit" options={[]} loadItems={findFruit} searchDelay={0} size={size} />
  );
}

describe('SelectField render cost', () => {
  it('UIC-SELECT-FIELD-7.3 filters nothing again when the host of an open list renders', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SelectField label="Fruit" options={fruit} isFilterable />);
    await user.click(screen.getByRole('button', { name: /Fruit$/ }));
    const comparisons = vi.spyOn(Intl.Collator.prototype, 'compare', 'get');
    await user.keyboard('ap');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(comparisons).toHaveBeenCalled();
    comparisons.mockClear();
    rerender(<SelectField label="Fruit" options={fruit} isFilterable size="sm" />);
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(comparisons).not.toHaveBeenCalled();
  });

  it('UIC-SELECT-FIELD-7.3 draws no option again when the host of a full closed field renders', async () => {
    const { rerender } = render(<FullBasket size="md" />);
    const hostRender = await countCommits(() => rerender(<FullBasket size="sm" />));
    expect(hostRender.drawn.SelectListField).toBeGreaterThan(0);
    expect(hostRender.drawn.OptionRow).toBeUndefined();
    expect(hostRender.drawn.PickerItemRows).toBeUndefined();
  });

  it('UIC-SELECT-FIELD-7.3 draws no found option again when the host renders', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<RemoteFruit size="md" />);
    await user.click(screen.getByRole('button', { name: /Fruit$/ }));
    await user.keyboard('a');
    expect(await screen.findAllByRole('option')).toHaveLength(5);
    const hostRender = await countCommits(() => rerender(<RemoteFruit size="sm" />));
    expect(hostRender.drawn.SelectListField).toBeGreaterThan(0);
    expect(hostRender.drawn.OptionRow).toBeUndefined();
    expect(hostRender.drawn.PickerItemRows).toBeUndefined();
  });
});
