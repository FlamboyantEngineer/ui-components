import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage, type UiStorage } from '../../core/storage.js';
import { Table, type TableProps } from './table.js';

interface Color {
  id: string;
  name: string;
  hex: string;
}

const colors: Color[] = [
  { id: 'red', name: 'Red', hex: '#f00' },
  { id: 'blue', name: 'Blue', hex: '#00f' },
];

function renderColors(storage: UiStorage, props: Partial<TableProps<Color>> = {}) {
  return render(
    <UiProvider storage={storage}>
      <Table
        aria-label="Colors"
        rows={colors}
        columns={[
          {
            id: 'name',
            header: 'Name',
            width: 120,
            minWidth: 100,
            maxWidth: 150,
            allowsResizing: true,
          },
          { id: 'hex', header: 'Hex' },
        ]}
        selectionMode="multiple"
        {...props}
      />
    </UiProvider>,
  );
}

const nameHeader = () => screen.getByRole('columnheader', { name: /^Name/ });

/** The column tracks a static table draws (UIC-TABLE-4.6): selection, Name, then Hex. */
const tracks = (index = 0) =>
  screen.getAllByRole('grid')[index]?.style.getPropertyValue('--ui-table-columns');

async function resizeName(keys: string) {
  const user = userEvent.setup({ delay: null });
  nameHeader().focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('slider', { name: /^Resize Name/ })).toHaveFocus();
  await user.keyboard(`{Enter}${keys}{Enter}`);
}

// Full React Aria tables driven by userEvent are slow in jsdom on a busy machine.
describe('Table column widths', { timeout: 15_000 }, () => {
  it('UIC-TABLE-4.2 resizes by keyboard and reports the widths once at the end', async () => {
    const onColumnLayoutChange = vi.fn();
    renderColors(createMemoryStorage(), { onColumnLayoutChange });
    await resizeName('{ArrowRight}');
    expect(tracks()).toBe('44px 130px minmax(75px, 1fr)');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenCalledWith({ widths: { name: 130 } });
  });

  it('UIC-TABLE-4.2 keeps a keyboard resize inside the column bounds', async () => {
    renderColors(createMemoryStorage());
    await resizeName('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(tracks()).toBe('44px 150px minmax(75px, 1fr)');
  });

  it('UIC-TABLE-4.2 resizes to a value assistive technology sets on the slider and reports it once', () => {
    const onColumnLayoutChange = vi.fn();
    renderColors(createMemoryStorage(), { onColumnLayoutChange });
    const slider = screen.getByRole('slider', { name: /^Resize Name/ });
    // eslint-disable-next-line testing-library/prefer-user-event -- a touch screen reader sets the value without key events, which user-event cannot do
    fireEvent.change(slider, { target: { value: '140' } });
    expect(tracks()).toBe('44px 140px minmax(75px, 1fr)');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenCalledWith({ widths: { name: 140 } });
    // eslint-disable-next-line testing-library/prefer-user-event -- as above
    fireEvent.change(slider, { target: { value: '400' } });
    expect(tracks()).toBe('44px 150px minmax(75px, 1fr)');
  });

  it('UIC-TABLE-4.3 persists resized widths in the column layout under the key and restores them on mount', async () => {
    const storage = createMemoryStorage();
    const view = renderColors(storage, { persistKey: 'colors.widths' });
    await resizeName('{ArrowLeft}');
    expect(JSON.parse(storage.getItem('colors.widths') ?? '{}')).toEqual({ widths: { name: 110 } });
    view.unmount();
    renderColors(storage, { persistKey: 'colors.widths' });
    expect(tracks()).toBe('44px 110px minmax(75px, 1fr)');
  });

  it('UIC-TABLE-4.3 stores only the widths the reader set, so a later declared width shows', async () => {
    const storage = createMemoryStorage();
    const onColumnLayoutChange = vi.fn();
    const view = renderColors(storage, { persistKey: 'colors.widths', onColumnLayoutChange });
    await resizeName('{ArrowLeft}');
    expect(JSON.parse(storage.getItem('colors.widths') ?? '{}')).toEqual({ widths: { name: 110 } });
    expect(onColumnLayoutChange).toHaveBeenCalledWith({ widths: { name: 110 } });
    view.unmount();
    renderColors(storage, {
      persistKey: 'colors.widths',
      columns: [
        { id: 'name', header: 'Name', width: 120, allowsResizing: true },
        { id: 'hex', header: 'Hex', width: 90 },
      ],
    });
    expect(tracks()).toBe('44px 110px 90px');
  });

  it('UIC-TABLE-4.3 ignores unusable stored widths', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      'colors.widths',
      JSON.stringify({ widths: { name: 'wide', hex: 0, other: 90 } }),
    );
    renderColors(storage, { persistKey: 'colors.widths' });
    expect(tracks()).toBe('44px 120px minmax(75px, 1fr)');
    storage.setItem('broken', '{not json');
    renderColors(storage, { persistKey: 'broken' });
    expect(tracks(1)).toBe('44px 120px minmax(75px, 1fr)');
  });

  it('UIC-TABLE-4.3 UIC-TABLE-8.2 takes widths from a controlled or default column layout', async () => {
    const onColumnLayoutChange = vi.fn();
    const view = renderColors(createMemoryStorage(), {
      columnLayout: { hidden: [], widths: { name: 140 } },
      onColumnLayoutChange,
    });
    expect(tracks()).toBe('44px 140px minmax(75px, 1fr)');
    await resizeName('{ArrowLeft}');
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith({ hidden: [], widths: { name: 130 } });
    expect(tracks()).toBe('44px 140px minmax(75px, 1fr)');
    view.unmount();
    renderColors(createMemoryStorage(), { defaultColumnLayout: { widths: { name: 105 } } });
    expect(tracks()).toBe('44px 105px minmax(75px, 1fr)');
  });
});
