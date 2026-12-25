import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { isElement } from '../../utils/is-element.js';
import { Table, type TableProps } from './table.js';
import type { TableHandle } from './table-reveal.js';
import type { TableColumn } from './table-rows.js';

interface Place {
  id: string | number;
  name: string;
  people: number;
  places?: Place[];
}

const places: Place[] = [
  {
    id: 'pt',
    name: 'Portugal',
    people: 10,
    places: [
      { id: 'porto', name: 'Porto', people: 2 },
      { id: 'lisbon', name: 'Lisbon', people: 3 },
    ],
  },
  { id: 'no', name: 'Norway', people: 5 },
  { id: 1, name: 'Numeric one', people: 1 },
  { id: '1', name: 'Text one', people: 1 },
];
const columns: TableColumn<Place>[] = [
  { id: 'name', header: 'Name' },
  { id: 'people', header: 'People', align: 'end' },
];

let scrollIntoView: Mock<Element['scrollIntoView']>;

beforeEach(() => {
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
});

function renderPlaces(props: Partial<TableProps<Place>> = {}) {
  const handleRef = createRef<TableHandle>();
  const view = render(
    <>
      <button type="button">Elsewhere</button>
      <Table
        aria-label="Places"
        rows={places}
        columns={columns}
        getChildRows={(place) => place.places}
        handleRef={handleRef}
        {...props}
      />
    </>,
  );
  const handle = () => {
    if (!handleRef.current) throw new Error('The table gave no handle.');
    return handleRef.current;
  };
  return { ...view, handle };
}

/** The element the last reveal scrolled into view. */
const scrolled = () => {
  const element: unknown = scrollIntoView.mock.contexts.at(-1);
  return isElement(element) ? element : undefined;
};

describe('Table handle', { timeout: 15_000 }, () => {
  it('UIC-TABLE-19.1 reveals a shown row by id without moving focus', async () => {
    const user = userEvent.setup();
    const { handle } = renderPlaces();
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    await user.click(elsewhere);
    expect(await handle().revealKey('no')).toEqual({ found: true });
    expect(scrolled()).toHaveTextContent('Norway');
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest', inline: 'nearest' });
    expect(elsewhere).toHaveFocus();
  });

  it('UIC-TABLE-19.1 focuses a row, or one cell of it by column id', async () => {
    const { handle } = renderPlaces();
    expect(await handle().focusKey('no')).toEqual({ found: true });
    expect(screen.getByRole('row', { name: /Norway/ })).toHaveFocus();
    expect(await handle().focusKey('no', { columnId: 'people' })).toEqual({ found: true });
    const cell = within(screen.getByRole('row', { name: /Norway/ })).getByText('5');
    expect(cell.closest('[data-column]')).toHaveFocus();
    expect(cell.closest('[data-column]')).toHaveAttribute('data-column', 'people');
  });

  it('UIC-TABLE-18.2 UIC-TABLE-19.1 reveals and focuses pins outside the paged rows', async () => {
    const user = userEvent.setup();
    const getChildRows = vi.fn((place: Place) => place.places);
    const { handle } = renderPlaces({
      getChildRows,
      pagination: { pageSize: 1 },
      pinnedRows: { top: [1], bottom: ['1'] },
    });
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    await user.click(elsewhere);
    getChildRows.mockClear();

    expect(await handle().revealKey('1')).toEqual({ found: true });
    expect(scrolled()).toHaveTextContent('Text one');
    expect(elsewhere).toHaveFocus();
    expect(await handle().focusKey(1, { columnId: 'people' })).toEqual({ found: true });
    const top = screen.getByRole('row', { name: /Numeric one/ });
    expect(within(top).getByRole('gridcell', { name: '1' })).toHaveFocus();
    expect(await handle().revealKey('pt')).toEqual({ found: true });
    expect(getChildRows).not.toHaveBeenCalled();
    expect(await handle().revealKey('no')).toEqual({ found: false, reason: 'paged' });
  });

  it('UIC-TABLE-19.1 keeps numeric and text ids apart', async () => {
    const { handle } = renderPlaces();
    await handle().revealKey(1);
    expect(scrolled()).toHaveTextContent('Numeric one');
    await handle().revealKey('1');
    expect(scrolled()).toHaveTextContent('Text one');
  });

  it('UIC-TABLE-19.2 UIC-COLLECTIONS-1.6 reports rows it does not show and why, without expanding, filtering or paging', async () => {
    const onExpandedChange = vi.fn();
    const { handle } = renderPlaces({ onExpandedChange });
    expect(await handle().revealKey('lisbon')).toEqual({ found: false, reason: 'collapsed' });
    expect(await handle().revealKey('nowhere')).toEqual({ found: false, reason: 'missing' });
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
    const { handle: filtered } = renderPlaces({
      isFilterable: true,
      defaultFilter: { query: 'Nor' },
    });
    expect(await filtered().revealKey('pt')).toEqual({ found: false, reason: 'filtered' });
    const { handle: paged } = renderPlaces({ pagination: { pageSize: 1 } });
    expect(await paged().revealKey('no')).toEqual({ found: false, reason: 'paged' });
  });

  it('UIC-TABLE-19.2 reports a row nested in a pinned row as collapsed', async () => {
    const { handle } = renderPlaces({ pinnedRows: { top: ['pt'] }, defaultExpandedKeys: ['pt'] });
    expect(await handle().revealKey('lisbon')).toEqual({ found: false, reason: 'collapsed' });
  });

  it('UIC-TABLE-19.2 reveals a nested row under an expanded parent', async () => {
    const { handle } = renderPlaces({ defaultExpandedKeys: ['pt'] });
    expect(await handle().revealKey('lisbon')).toEqual({ found: true });
    expect(scrolled()).toHaveTextContent('Lisbon');
  });

  it('UIC-TABLE-19.1 UIC-COLLECTIONS-1.6 skips matching keys in another table inside a detail row', async () => {
    const { handle } = renderPlaces({
      defaultExpandedKeys: ['pt'],
      renderRowDetail: (place) =>
        place.id === 'pt' ? (
          <Table
            aria-label="Related places"
            rows={[{ id: 'no', name: 'Nested match', people: 0 }]}
            columns={columns}
          />
        ) : null,
    });
    const wanted = screen.getByRole('row', { name: /Norway/ });
    expect(screen.getByRole('row', { name: /Nested match/ })).toBeInTheDocument();
    expect(await handle().focusKey('no')).toEqual({ found: true });
    expect(wanted).toHaveFocus();
    expect(scrolled()).toBe(wanted);
  });

  it('UIC-TABLE-19.1 focuses the row’s own cell when an earlier cell contains the same column in a nested table', async () => {
    const { handle } = renderPlaces({
      columns: [
        {
          id: 'name',
          header: 'Name',
          renderCell: (place) => (
            <>
              {place.name}
              {place.id === 'no' ? (
                <Table
                  aria-label="Related places"
                  rows={[{ id: 'nearby', name: 'Nearby', people: 0 }]}
                  columns={columns}
                />
              ) : null}
            </>
          ),
        },
        { id: 'people', header: 'People' },
      ],
    });
    expect(await handle().focusKey('no', { columnId: 'people' })).toEqual({ found: true });
    expect(screen.getByRole('gridcell', { name: '5' })).toHaveFocus();
  });

  it('UIC-TABLE-19.3 draws an offscreen row of a virtualized table, and settles when rows are replaced or it unmounts', async () => {
    // React Aria's virtualizer treats an unmocked test DOM as infinitely large.
    const sizes = { clientWidth: 600, clientHeight: 200 };
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
    const many: Place[] = Array.from({ length: 500 }, (_, index) => ({
      id: `row-${index}`,
      name: `Place ${index + 1}`,
      people: index,
    }));
    const renderMany = (rows: Place[], handleRef = createRef<TableHandle>()) => (
      <Table
        aria-label="Many"
        rows={rows}
        columns={columns}
        virtualized
        rowHeight={28}
        pinnedRows={{ bottom: ['row-499'] }}
        handleRef={handleRef}
      />
    );
    try {
      const handleRef = createRef<TableHandle>();
      const view = render(renderMany(many, handleRef));
      expect(screen.queryByRole('row', { name: /Place 401/ })).not.toBeInTheDocument();
      const revealed = await act(() => handleRef.current?.revealKey('row-400'));
      expect(revealed).toEqual({ found: true });
      expect(scrolled()).toHaveTextContent('Place 401');
      expect(view.container.querySelector('.ui-table__scroll')?.scrollTop).toBeGreaterThan(0);
      expect(screen.queryByRole('row', { name: /Place 500/ })).not.toBeInTheDocument();
      expect(await act(() => handleRef.current?.revealKey('row-499'))).toEqual({ found: true });
      expect(scrolled()).toHaveTextContent('Place 500');

      // A hidden page draws no frames; each wait ends after a short timeout instead.
      const noFrames = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
      const hiddenRef = createRef<TableHandle>();
      const { unmount: unmountHidden } = render(renderMany(many, hiddenRef));
      try {
        const settled = await act(() => hiddenRef.current?.revealKey('row-300'));
        expect(settled).toEqual({ found: true });
        expect(noFrames).toHaveBeenCalled();
      } finally {
        noFrames.mockRestore();
        unmountHidden();
      }

      const replacedRef = createRef<TableHandle>();
      const { rerender } = render(renderMany(many, replacedRef));
      const replaced = replacedRef.current?.revealKey('row-450');
      rerender(renderMany(many.slice(0, 100), replacedRef));
      expect(await act(() => replaced)).toEqual({ found: false, reason: 'missing' });

      const unmountedRef = createRef<TableHandle>();
      const { unmount } = render(renderMany(many, unmountedRef));
      const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1001);
      const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame');
      try {
        const pending = unmountedRef.current?.revealKey('row-450');
        unmount();
        expect(cancelFrame).toHaveBeenCalledWith(1001);
        expect(await pending).toEqual({ found: false, reason: 'unmounted' });
      } finally {
        frame.mockRestore();
        cancelFrame.mockRestore();
      }
    } finally {
      for (const name of Object.keys(sizes)) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
      }
    }
  });

  it('UIC-TABLE-19.3 says a row it shows but cannot draw is not drawn, never missing', async () => {
    // A hidden panel gives the table no height, so its virtualizer draws nothing.
    const sizes = { clientWidth: 600, clientHeight: 0 };
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
    const many: Place[] = Array.from({ length: 400 }, (_, index) => ({
      id: `row-${index}`,
      name: `Place ${index + 1}`,
      people: index,
    }));
    const handleRef = createRef<TableHandle>();
    try {
      render(<Table aria-label="Many" rows={many} columns={columns} handleRef={handleRef} />);
      const shown = await act(() => handleRef.current?.revealKey('row-300'));
      expect(shown).toEqual({ found: false, reason: 'not-drawn' });
    } finally {
      for (const name of Object.keys(sizes)) Reflect.deleteProperty(HTMLElement.prototype, name);
    }
  });
});
