import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { pressComposingKeys } from '../../../test/composition.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Table, type TableProps } from './table.js';
import type { TableCellEditor, TableCellValue, TableColumn } from './table-rows.js';
import type { TableCellEdit } from './use-cell-editing.js';

interface Fruit {
  id: string;
  name: string;
  weight: number;
  color: string;
}

const fruit: Fruit[] = [
  { id: 'apple', name: 'Apple', weight: 30, color: 'Red' },
  { id: 'pear', name: 'Pear', weight: 60, color: 'Green' },
];

const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name' },
  { id: 'weight', header: 'Weight', allowsEditing: true },
  {
    id: 'color',
    header: 'Color',
    allowsEditing: true,
    renderEditor: (row, editor) => (
      <span>
        <button
          type="button"
          onClick={() => editor.commit('Blue')}
        >{`Blue for ${editor.label}`}</button>
        <button type="button" onClick={editor.cancel}>{`Keep ${String(editor.value)}`}</button>
        <input
          aria-label={`${row.name} color`}
          autoFocus
          onKeyDown={(event) => {
            // The editor's own Escape clears its draft first.
            if (event.key !== 'Escape' || event.currentTarget.value === '') return;
            event.currentTarget.value = '';
            event.preventDefault();
          }}
        />
      </span>
    ),
  },
];

interface FruitsProps extends Pick<TableProps<Fruit>, 'disabledKeys'> {
  onCellsChange: (edits: readonly TableCellEdit<Fruit>[]) => void;
}

function Fruits({ onCellsChange, disabledKeys }: FruitsProps) {
  const [rows, setRows] = useState(fruit);
  return (
    <Table
      aria-label="Fruit"
      rows={rows}
      columns={columns}
      disabledKeys={disabledKeys}
      onCellsChange={(edits) => {
        onCellsChange(edits);
        setRows((current) =>
          current.map((row) => {
            const edit = edits.find((candidate) => candidate.row === row);
            return edit ? { ...row, [edit.columnId]: edit.value } : row;
          }),
        );
      }}
    />
  );
}

const cell = (text: string) => screen.getByRole('gridcell', { name: text });
const rowHeader = (text: string) => screen.getByRole('rowheader', { name: text });

const valueCell = (name: string) =>
  requireDefined(
    screen.getByRole('row', { name }).querySelector<HTMLElement>('[data-column="value"]'),
  );

// Full React Aria tables driven by userEvent are slow in jsdom on a busy machine.
describe('Table cell editing', { timeout: 15_000 }, () => {
  it('UIC-TABLE-11.1 UIC-TABLE-11.2 edits and refocuses the row with the correct key type', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(
      <Table
        aria-label="Typed rows"
        rows={[
          { id: 1, name: 'Numeric row', weight: 10 },
          { id: '1', name: 'Text row', weight: 20 },
        ]}
        columns={[
          { id: 'name', header: 'Name' },
          { id: 'weight', header: 'Weight', allowsEditing: true },
        ]}
        onCellsChange={onCellsChange}
      />,
    );
    const numeric = screen.getByRole('row', { name: 'Numeric row' });
    const text = screen.getByRole('row', { name: 'Text row' });
    const textCell = within(text).getByRole('gridcell', { name: '20' });
    textCell.focus();
    await user.keyboard('{F2}');
    expect(within(text).getByRole('textbox', { name: 'Weight' })).toHaveValue('20');
    expect(within(numeric).queryByRole('textbox')).not.toBeInTheDocument();
    await user.keyboard('{Control>}a{/Control}25{Enter}');
    expect(requireDefined(onCellsChange.mock.lastCall)[0][0]).toMatchObject({
      row: { id: '1' },
      columnId: 'weight',
      value: 25,
    });
    expect(textCell).toHaveFocus();
  });

  it('UIC-TABLE-11.1 UIC-TABLE-11.2 opens with F2 and commits a number with Enter', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const { container } = render(<Fruits onCellsChange={onCellsChange} />);
    cell('30').focus();
    await user.keyboard('{F2}');
    const input = screen.getByRole('textbox', { name: 'Weight' });
    expect(input).toHaveClass('ui-table__editor');
    expect(input).toHaveFocus();
    expect(input).toHaveValue('30');
    expect(input.closest('[role="gridcell"]')).toHaveAttribute('data-editing', 'true');
    expectHooksMatchSpec(container, 'TABLE', { slots: ['editor'] });
    await user.keyboard('{Control>}a{/Control}45{Enter}');
    expect(onCellsChange).toHaveBeenCalledWith([{ row: fruit[0], columnId: 'weight', value: 45 }]);
    expect(cell('45')).toHaveFocus();
    expect(cell('45')).not.toHaveAttribute('data-editing');
  });

  it('UIC-TABLE-11.2 edits a number with the decimal sign of the locale', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(
      <UiProvider locale="de-DE">
        <Fruits onCellsChange={onCellsChange} />
      </UiProvider>,
    );
    await user.dblClick(cell('30'));
    await user.clear(screen.getByRole('textbox', { name: 'Weight' }));
    await user.keyboard('1,5{Enter}');
    expect(onCellsChange).toHaveBeenCalledExactlyOnceWith([
      { row: fruit[0], columnId: 'weight', value: 1.5 },
    ]);
    await user.keyboard('{F2}');
    expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveValue('1,5');
    await user.keyboard('{Enter}');
    expect(onCellsChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-TABLE-11.1 UIC-TABLE-11.2 opens on Enter and a double click, cancels on Escape', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(<Fruits onCellsChange={onCellsChange} />);
    cell('60').focus();
    await user.keyboard('{Enter}');
    await user.keyboard('x{Escape}');
    expect(onCellsChange).not.toHaveBeenCalled();
    expect(cell('60')).toHaveFocus();
    await user.dblClick(cell('30'));
    expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveValue('30');
    await user.keyboard('{Control>}a{/Control}heavy');
    await user.click(rowHeader('Apple'));
    expect(onCellsChange).toHaveBeenCalledWith([
      { row: fruit[0], columnId: 'weight', value: 'heavy' },
    ]);
    expect(rowHeader('Apple')).toHaveFocus();
  });

  it('UIC-TABLE-11.1 stays closed while Enter is held past a save, and on a key with a modifier', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(<Fruits onCellsChange={onCellsChange} />);
    cell('30').focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{Control>}a{/Control}45');
    // Four keydowns without a keyup between them, as a held key sends.
    await user.keyboard('{Enter>4/}');
    expect(onCellsChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(cell('45')).toHaveFocus();
    for (const modifier of ['Control', 'Shift', 'Alt', 'Meta'])
      await user.keyboard(`{${modifier}>}{Enter}{/${modifier}}`);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveFocus();
  });

  it('UIC-TABLE-11.1 leaves a double click on a control inside an editable cell to the control', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={[
          { id: 'name', header: 'Name' },
          {
            id: 'color',
            header: 'Color',
            allowsEditing: true,
            renderCell: (row) => (
              <button type="button" onClick={onOpen}>{`Open ${row.color}`}</button>
            ),
          },
        ]}
        onCellsChange={vi.fn()}
      />,
    );
    await user.dblClick(screen.getByRole('button', { name: 'Open Red' }));
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TABLE-11.1 ignores cells of columns that do not allow editing', async () => {
    const user = userEvent.setup();
    render(<Fruits onCellsChange={() => {}} />);
    rowHeader('Pear').focus();
    await user.keyboard('{F2}');
    await user.dblClick(rowHeader('Pear'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TABLE-11.3 draws a custom editor that commits, cancels and keys Escape', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(<Fruits onCellsChange={onCellsChange} />);
    cell('Red').focus();
    await user.keyboard('{F2}');
    const row = screen.getByRole('row', { name: 'Apple' });
    const draft = within(row).getByRole('textbox', { name: 'Apple color' });
    expect(draft).toHaveFocus();
    await user.keyboard('Teal{Escape}');
    expect(draft).toHaveFocus();
    expect(draft).toHaveValue('');
    await user.keyboard('{Escape}');
    expect(cell('Red')).toHaveFocus();
    await user.keyboard('{F2}');
    await user.click(screen.getByRole('button', { name: 'Keep Red' }));
    expect(onCellsChange).not.toHaveBeenCalled();
    await user.dblClick(cell('Red'));
    await user.click(screen.getByRole('button', { name: 'Blue for Color' }));
    expect(onCellsChange).toHaveBeenCalledWith([
      { row: fruit[0], columnId: 'color', value: 'Blue' },
    ]);
    expect(cell('Blue')).toBeInTheDocument();
  });

  it('UIC-TABLE-11.3 returns focus to the cell after a commit from a popup outside it', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const popupColumns: TableColumn<Fruit>[] = [
      { id: 'name', header: 'Name' },
      {
        id: 'color',
        header: 'Color',
        allowsEditing: true,
        renderEditor: (_row, editor) =>
          createPortal(
            <div role="listbox" aria-label="Colors">
              <button type="button" autoFocus onClick={() => editor.commit('Gold')}>
                Gold
              </button>
            </div>,
            document.body,
          ),
      },
    ];
    render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={popupColumns}
        onCellsChange={onCellsChange}
      />,
    );
    cell('Red').focus();
    await user.keyboard('{F2}');
    const gold = await screen.findByRole('button', { name: 'Gold' });
    expect(gold).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onCellsChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox', { name: 'Colors' })).not.toBeInTheDocument();
    expect(cell('Red')).toHaveFocus();
  });

  it('UIC-TABLE-11.4 opens no editor on a disabled row by pointer, keyboard or typing', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(<Fruits onCellsChange={onCellsChange} disabledKeys={['apple'].values()} />);
    await user.dblClick(cell('30'));
    await user.dblClick(cell('Red'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    for (const key of ['{F2}', '{Enter}', '7']) {
      cell('30').focus();
      await user.keyboard(key);
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    }
    expect(onCellsChange).not.toHaveBeenCalled();
    cell('60').focus();
    await user.keyboard('{F2}');
    const input = screen.getByRole('textbox', { name: 'Weight' });
    await user.clear(input);
    await user.type(input, '7{Enter}');
    expect(onCellsChange).toHaveBeenCalledWith([{ row: fruit[1], columnId: 'weight', value: 7 }]);
  });

  it('UIC-TABLE-11.4 closes an open editor without an edit when its row becomes disabled', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const { rerender } = render(<Fruits onCellsChange={onCellsChange} />);
    await user.dblClick(cell('30'));
    await user.keyboard('{Control>}a{/Control}45');
    rerender(<Fruits onCellsChange={onCellsChange} disabledKeys={['apple']} />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(cell('30')).toHaveFocus();
    await user.dblClick(cell('Red'));
    expect(screen.queryByRole('textbox', { name: 'Apple color' })).not.toBeInTheDocument();
    rerender(<Fruits onCellsChange={onCellsChange} />);
    await user.dblClick(cell('Red'));
    rerender(<Fruits onCellsChange={onCellsChange} disabledKeys={['apple']} />);
    expect(screen.queryByRole('button', { name: 'Blue for Color' })).not.toBeInTheDocument();
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-11.2 reports nothing for an untouched boolean, date or empty cell', async () => {
    interface Kept {
      id: string;
      name: string;
      value: TableCellValue;
    }
    const picked = new Date('2026-10-01T12:00:00Z');
    const kept: Kept[] = [
      { id: 'yes', name: 'Yes', value: true },
      { id: 'no', name: 'No', value: false },
      { id: 'day', name: 'Day', value: picked },
      { id: 'none', name: 'None', value: null },
    ];
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(
      <Table
        aria-label="Kept"
        rows={kept}
        columns={[
          { id: 'name', header: 'Name' },
          {
            id: 'value',
            header: 'Value',
            allowsEditing: true,
            renderCell: (row) => String(row.value),
          },
        ]}
        onCellsChange={onCellsChange}
      />,
    );
    await user.dblClick(valueCell('Yes'));
    expect(screen.getByRole('textbox', { name: 'Value' })).toHaveValue('true');
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('textbox', { name: 'Value' })).not.toBeInTheDocument();
    expect(valueCell('Yes')).toHaveFocus();
    await user.dblClick(valueCell('No'));
    await user.click(document.body);
    await user.dblClick(valueCell('Day'));
    expect(screen.getByRole('textbox', { name: 'Value' })).toHaveValue(picked.toISOString());
    await user.keyboard('{Enter}');
    await user.dblClick(valueCell('None'));
    await user.keyboard('{Enter}');
    expect(onCellsChange).not.toHaveBeenCalled();
    await user.dblClick(valueCell('Day'));
    await user.keyboard('{Control>}a{/Control}2026-10-01T12:00:00.000Z{Enter}');
    expect(onCellsChange).not.toHaveBeenCalled();
    await user.dblClick(valueCell('Yes'));
    await user.keyboard('{Control>}a{/Control}maybe{Enter}');
    expect(onCellsChange).toHaveBeenLastCalledWith([expect.objectContaining({ value: 'maybe' })]);
    await user.dblClick(valueCell('No'));
    await user.keyboard('x{Escape}');
    expect(onCellsChange).toHaveBeenCalledTimes(1);
  });

  it("UIC-TABLE-11.3 checks a custom editor's value with validateValue and keeps the editor open", async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const messages: (string | null)[] = [];
    render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={[
          { id: 'name', header: 'Name' },
          {
            id: 'color',
            header: 'Color',
            allowsEditing: true,
            validateValue: (value) => (value === 'Blue' ? 'No blue fruit' : null),
            renderEditor: (_row, editor) => (
              <span>
                <button type="button" onClick={() => messages.push(editor.commit('Blue'))}>
                  Blue
                </button>
                <button type="button" onClick={() => messages.push(editor.commit('Gold'))}>
                  Gold
                </button>
              </span>
            ),
          },
        ]}
        onCellsChange={onCellsChange}
      />,
    );
    await user.dblClick(cell('Red'));
    await user.click(screen.getByRole('button', { name: 'Blue' }));
    expect(messages).toEqual(['No blue fruit']);
    expect(onCellsChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Gold' }));
    expect(messages).toEqual(['No blue fruit', null]);
    expect(onCellsChange).toHaveBeenCalledWith([
      { row: fruit[0], columnId: 'color', value: 'Gold' },
    ]);
    expect(screen.queryByRole('button', { name: 'Gold' })).not.toBeInTheDocument();
  });

  it('UIC-TABLE-11.5 closes an editor whose row leaves the table, focusing the grid', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const { rerender } = render(
      <Table aria-label="Fruit" rows={fruit} columns={columns} onCellsChange={onCellsChange} />,
    );
    await user.dblClick(cell('30'));
    await user.keyboard('{Control>}a{/Control}45');
    const pears = fruit.filter((row) => row.id !== 'apple');
    rerender(
      <Table aria-label="Fruit" rows={pears} columns={columns} onCellsChange={onCellsChange} />,
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('grid', { name: 'Fruit' }).contains(document.activeElement)).toBe(true);
    await user.dblClick(cell('60'));
    expect(screen.getByRole('textbox')).toHaveValue('60');
    await user.keyboard('{Escape}');
    rerender(
      <Table aria-label="Fruit" rows={fruit} columns={columns} onCellsChange={onCellsChange} />,
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-11.5 closes an editor whose column stops allowing edits, focusing the cell', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const locked = columns.map((column) =>
      column.id === 'weight' ? { ...column, allowsEditing: false } : column,
    );
    const { rerender } = render(
      <Table aria-label="Fruit" rows={fruit} columns={columns} onCellsChange={onCellsChange} />,
    );
    await user.dblClick(cell('30'));
    await user.keyboard('{Control>}a{/Control}45');
    rerender(
      <Table aria-label="Fruit" rows={fruit} columns={locked} onCellsChange={onCellsChange} />,
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(cell('30')).toHaveFocus();
    rerender(
      <Table aria-label="Fruit" rows={fruit} columns={columns} onCellsChange={onCellsChange} />,
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('textbox')).toHaveValue('30');
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-11.2 UIC-TABLE-11.3 leaves Enter and Escape to an input method while it composes', async () => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    render(<Fruits onCellsChange={onCellsChange} />);
    await user.dblClick(cell('30'));
    const input = screen.getByRole('textbox', { name: 'Weight' });
    await user.keyboard('{Control>}a{/Control}45');
    pressComposingKeys(input);
    expect(onCellsChange).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onCellsChange).toHaveBeenCalledWith([{ row: fruit[0], columnId: 'weight', value: 45 }]);
    await user.dblClick(cell('Red'));
    pressComposingKeys(screen.getByRole('textbox', { name: 'Apple color' }));
    expect(screen.getByRole('textbox', { name: 'Apple color' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

it.each(['{Enter}', '{Tab}'])(
  'UIC-TABLE-11.2 follows a refreshed value until typing and leaves it untouched on %s',
  async (key) => {
    const user = userEvent.setup();
    const onCellsChange = vi.fn();
    const show = (weight: number) => (
      <Table
        aria-label="Fruit"
        rows={fruit.map((row) => ({ ...row, weight: row.id === 'apple' ? weight : row.weight }))}
        columns={columns}
        onCellsChange={onCellsChange}
      />
    );
    const { rerender } = render(show(30));
    await user.dblClick(cell('30'));
    rerender(show(42));
    const input = screen.getByRole('textbox', { name: 'Weight' });
    expect(input).toHaveFocus();
    expect(input).toHaveValue('42');
    await user.keyboard(key);
    expect(cell('42')).toBeInTheDocument();
    expect(onCellsChange).not.toHaveBeenCalled();
    await user.dblClick(cell('42'));
    await user.keyboard('{Control>}a{/Control}55');
    rerender(show(45));
    expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveValue('55');
    await user.keyboard(key);
    expect(onCellsChange).toHaveBeenCalledWith([
      { row: expect.objectContaining({ id: 'apple', weight: 45 }), columnId: 'weight', value: 55 },
    ]);
  },
);

it.each(['Red', 'Green'])(
  'UIC-TABLE-11.3 ignores late callbacks after reopening an editor for %s',
  async (target) => {
    const user = userEvent.setup();
    const validateValue = vi.fn(() => null);
    const onCellsChange = vi.fn();
    const renderEditor = vi.fn((_row: Fruit, editor: TableCellEditor) => (
      <button type="button" autoFocus onClick={() => editor.commit('Gold')}>
        Gold
      </button>
    ));
    const { unmount } = render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        onCellsChange={onCellsChange}
        columns={[
          { id: 'name', header: 'Name' },
          { id: 'color', header: 'Color', allowsEditing: true, validateValue, renderEditor },
        ]}
      />,
    );
    await user.dblClick(cell('Red'));
    const first = requireDefined(renderEditor.mock.lastCall)[1];
    await user.keyboard('{Escape}');
    await user.dblClick(cell(target));
    const second = requireDefined(renderEditor.mock.lastCall)[1];
    const gold = screen.getByRole('button', { name: 'Gold' });
    act(() => {
      first.commit('Obsolete');
      first.cancel();
    });
    expect(validateValue).not.toHaveBeenCalled();
    expect(onCellsChange).not.toHaveBeenCalled();
    expect(gold).toHaveFocus();
    await user.click(gold);
    expect(onCellsChange).toHaveBeenCalledWith([
      { row: expect.objectContaining({ color: target }), columnId: 'color', value: 'Gold' },
    ]);
    await user.dblClick(cell(target));
    const third = requireDefined(renderEditor.mock.lastCall)[1];
    second.commit('Too late');
    expect(screen.getByRole('button', { name: 'Gold' })).toHaveFocus();
    unmount();
    third.commit('After unmount');
    expect(validateValue).toHaveBeenCalledTimes(1);
    expect(onCellsChange).toHaveBeenCalledTimes(1);
  },
);
