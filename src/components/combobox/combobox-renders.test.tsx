import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { PeoplePicker } from '../people-picker/people-picker.js';
import { Combobox, type ComboboxItem } from './combobox.js';

const many: ComboboxItem[] = Array.from({ length: 300 }, (_, index) => ({
  id: `item-${index}`,
  label: `Item ${String(index).padStart(3, '0')}`,
}));

/** jsdom lays nothing out: a 160 pixel high list of 32 pixel rows, as the reference sheet draws. */
function stubListSize() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(160);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(32);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(200);
}

describe('Combobox render cost', () => {
  it('UIC-COMBOBOX-4.1 keeps its options across opening and closing the list', async () => {
    stubListSize();
    const user = userEvent.setup();
    render(<Combobox aria-label="Item" defaultItems={many} defaultValue="item-2" />);
    const input = screen.getByRole('combobox', { name: 'Item' });
    await user.click(input);
    await user.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    const reopening = await countCommits(async () => {
      await user.keyboard('{ArrowDown}');
      await screen.findByRole('listbox');
    });
    const closing = await countCommits(() => user.keyboard('{Escape}'));
    // Only the options in view mount; no option of the 300 draws again (it drew all 300 before).
    expect(reopening.drawn.OptionRow).toBeUndefined();
    expect(closing.drawn.OptionRow).toBeUndefined();
  });

  it('UIC-COMBOBOX-4.1 draws no option row again because another row mounts', async () => {
    stubListSize();
    const user = userEvent.setup();
    render(<Combobox aria-label="Item" defaultItems={many} />);
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    const opening = await countCommits(async () => {
      await user.keyboard('{ArrowDown}');
      await screen.findByRole('listbox');
    });
    expect(screen.getAllByRole('option').length).toBeGreaterThan(1);
    // Each mounted row had set state in the tree the collection is read from, and so drew again.
    expect(opening.drawn.PickerOptionRow).toBeUndefined();
  });

  it('UIC-COMBOBOX-4.1 draws no option again when the host of a closed combobox renders', async () => {
    const { rerender } = render(<Combobox aria-label="Item" defaultItems={many} />);
    const hostRender = await countCommits(() =>
      rerender(<Combobox aria-label="Item" defaultItems={many} size="sm" />),
    );
    expect(hostRender.drawn.Combobox).toBe(1);
    expect(hostRender.drawn.OptionRow).toBeUndefined();
    // Nor does it build the collection of the 300 options again.
    expect(hostRender.drawn.Collection).toBeUndefined();
  });

  it('UIC-COMBOBOX-4.1 opens a people picker of many known people without drawing them', async () => {
    stubListSize();
    const user = userEvent.setup();
    const people = Array.from({ length: 2000 }, (_, index) => ({
      id: `p${index}`,
      name: `Person ${index}`,
    }));
    const loadItems = async (query: string) =>
      people.filter((person) => person.name.includes(query)).slice(0, 20);
    render(
      <PeoplePicker label="Owner" knownPeople={people} loadItems={loadItems} searchDelay={0} />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Owner' }));
    const typing = await countCommits(async () => {
      await user.keyboard('P');
      expect(await screen.findAllByRole('option')).not.toHaveLength(0);
    });
    // The 2,000 known people were drawn on the first key before (6,829 components in all).
    expect(typing.drawn.OptionRow).toBeUndefined();
    expect(typing.drawn.ListBoxItem ?? 0).toBeLessThanOrEqual(20);
  });
});
