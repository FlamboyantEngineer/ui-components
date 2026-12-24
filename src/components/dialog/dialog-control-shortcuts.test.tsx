import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ToggleButton } from '../../primitives/index.js';
import { ColorField } from '../color-field/color-field.js';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { Disclosure } from '../disclosure/disclosure.js';
import { InlineEdit } from '../inline-edit/inline-edit.js';
import { ListView, ListViewItem } from '../list-row/list-view.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { SelectField } from '../select-field/select-field.js';
import { Table } from '../table/table.js';
import { TimeZoneField } from '../time-zone-field/time-zone-field.js';
import { Dialog } from './dialog.js';

const items = [{ id: 'a', name: 'Alpha' }];
const columns = [
  { id: 'name', header: 'Name', isRowHeader: true, allowsEditing: true, allowsSorting: true },
];
const act = vi.fn();

/** A control for the dialog, and the part of it the reader has focused. */
const controls: [name: string, control: ReactNode, focused: () => HTMLElement][] = [
  [
    'a select',
    <SelectField key="c" label="Size" options={[{ id: 'a', label: 'A' }]} />,
    () => screen.getByRole('button', { name: /Size/ }),
  ],
  [
    'a time zone',
    <TimeZoneField key="c" label="Zone" />,
    () => screen.getByRole('button', { name: /Zone/ }),
  ],
  [
    'a date segment',
    <DateTimeField key="c" label="Date" mode="date" />,
    () => screen.getByRole('spinbutton', { name: /month/ }),
  ],
  [
    'a calendar button',
    <DateTimeField key="c" label="Date" mode="date" />,
    () => screen.getByRole('button', { name: /Calendar/ }),
  ],
  [
    'a color',
    <ColorField key="c" label="Color" defaultValue="#ff0000" />,
    () => screen.getByRole('button', { name: /Color/ }),
  ],
  [
    'a segmented choice',
    <SegmentedChoice
      key="c"
      aria-label="View"
      defaultValue="a"
      options={[
        { id: 'a', label: 'List' },
        { id: 'b', label: 'Grid' },
      ]}
    />,
    () => screen.getByRole('radio', { name: 'List' }),
  ],
  [
    'a disclosure',
    <Disclosure key="c" title="More">
      Details
    </Disclosure>,
    () => screen.getByRole('button', { name: 'More' }),
  ],
  [
    'an inline edit',
    <InlineEdit key="c" label="Name" value="Alpha" onSave={act} />,
    () => screen.getByRole('button', { name: /Name/ }),
  ],
  [
    'an editable table cell',
    <Table
      key="c"
      aria-label="Rows"
      columns={columns}
      rows={items}
      onRowAction={act}
      onCellsChange={act}
    />,
    () => screen.getByRole('rowheader', { name: 'Alpha' }),
  ],
  [
    'a table row',
    <Table key="c" aria-label="Rows" columns={columns} rows={items} onRowAction={act} />,
    () => screen.getByRole('row', { name: 'Alpha' }),
  ],
  [
    'a sortable column header',
    <Table key="c" aria-label="Rows" columns={columns} rows={items} onSortChange={act} />,
    () => screen.getByRole('columnheader', { name: 'Name' }),
  ],
  [
    'a list row',
    <ListView key="c" aria-label="Rows" items={items} onAction={act}>
      {(item) => <ListViewItem id={item.id} title={item.name} />}
    </ListView>,
    () => screen.getByRole('row', { name: 'Alpha' }),
  ],
];

describe('Dialog primary keys from other controls', { timeout: 15_000 }, () => {
  it.each(controls)(
    'UIC-DIALOG-6.1 UIC-PRIMITIVES-3.6 runs only the primary action on Control+Enter from %s',
    async (_name, control, getFocused) => {
      const user = userEvent.setup();
      const primary = vi.fn();
      act.mockClear();
      render(
        <Dialog title="Edit" isOpen primaryAction={{ label: 'Save', onPress: primary }}>
          {control}
        </Dialog>,
      );
      const focused = getFocused();
      focused.focus();
      expect(focused).toHaveFocus();
      const before = screen.getAllByRole('button').length;
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(primary).toHaveBeenCalledTimes(1);
      expect(act).not.toHaveBeenCalled();
      expect(screen.getAllByRole('button')).toHaveLength(before);
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    },
  );

  it('UIC-PRIMITIVES-3.6 lets the caller of a toggle button hear Control+Enter', async () => {
    const user = userEvent.setup();
    const primary = vi.fn();
    const keys = vi.fn<(key: string) => void>();
    render(
      <Dialog title="Edit" isOpen primaryAction={{ label: 'Save', onPress: primary }}>
        <ToggleButton
          onKeyDown={(event) => {
            event.continuePropagation();
            keys(event.key);
          }}
          onChange={act}
        >
          Pin
        </ToggleButton>
      </Dialog>,
    );
    act.mockClear();
    screen.getByRole('button', { name: 'Pin' }).focus();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(keys.mock.calls.filter(([key]) => key === 'Enter')).toHaveLength(1);
    expect(primary).toHaveBeenCalledTimes(1);
    expect(act).not.toHaveBeenCalled();
  });
});
