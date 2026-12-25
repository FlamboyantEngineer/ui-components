import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { resizeEntry, ResizeObserverStub } from '../../../test/observers.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage, type UiStorage } from '../../core/storage.js';
import { Table, type TableProps } from './table.js';

interface Letter {
  id: string;
  a: string;
  b: string;
}

const letters: Letter[] = [
  { id: 'alpha', a: 'Alpha', b: 'Blue' },
  { id: 'gamma', a: 'Gamma', b: 'Delta' },
];

function Letters({
  storage,
  allowsResizing = true,
  ...props
}: Partial<TableProps<Letter>> & { storage: UiStorage; allowsResizing?: boolean }) {
  return (
    <UiProvider storage={storage}>
      <Table
        aria-label="Letters"
        rows={letters}
        columns={[
          { id: 'a', header: 'A', width: 140, allowsResizing },
          { id: 'b', header: 'B' },
        ]}
        {...props}
      />
    </UiProvider>
  );
}

const tracks = () => screen.getByRole('grid').style.getPropertyValue('--ui-table-columns');
const resizer = () => document.querySelector<HTMLElement>('.ui-table__resizer');

function seeded() {
  const storage = createMemoryStorage();
  storage.setItem('first', '{"widths":{"a":140}}');
  storage.setItem('second', '{"widths":{"a":220}}');
  return storage;
}

/** Records pointer capture on the resizer, which jsdom does not implement. */
function capturing(element: HTMLElement) {
  const capture = { id: null as number | null };
  Object.assign(element, {
    setPointerCapture: (id: number) => {
      capture.id = id;
    },
    hasPointerCapture: (id: number) => capture.id === id,
    releasePointerCapture: (id: number) => {
      if (capture.id === id) capture.id = null;
    },
  });
  return capture;
}

const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientX: number) => {
  const target = resizer();
  if (!target) throw new Error('The column must have a resizer');
  fireEvent[type](target, { pointerId: 3, button: 0, isPrimary: true, clientX });
};

/** Reaches the resizer from its header, as a keyboard reader does, and starts a resize. */
async function startKeyboardResize(user: ReturnType<typeof userEvent.setup>) {
  screen.getByRole('columnheader', { name: /^A/ }).focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('slider', { name: /^Resize A/ })).toHaveFocus();
  await user.keyboard('{Enter}{ArrowRight}');
}

// Full React Aria tables are slow in jsdom on a busy machine.
describe('Table resize sessions', { timeout: 15_000 }, () => {
  it('UIC-TABLE-4.2 cancels a drag when the widths change owner, keeping neither store', () => {
    const storage = seeded();
    const onColumnLayoutChange = vi.fn();
    const view = render(
      <Letters storage={storage} persistKey="first" onColumnLayoutChange={onColumnLayoutChange} />,
    );
    const capture = capturing(htmlElement(resizer()));
    pointer('pointerDown', 100);
    pointer('pointerMove', 150);
    expect(tracks()).toBe('190px minmax(75px, 1fr)');
    expect(capture.id).toBe(3);
    view.rerender(
      <Letters storage={storage} persistKey="second" onColumnLayoutChange={onColumnLayoutChange} />,
    );
    expect(tracks()).toBe('220px minmax(75px, 1fr)');
    expect(capture.id).toBeNull();
    pointer('pointerMove', 180);
    pointer('pointerUp', 180);
    expect(tracks()).toBe('220px minmax(75px, 1fr)');
    expect(storage.getItem('first')).toBe('{"widths":{"a":140}}');
    expect(storage.getItem('second')).toBe('{"widths":{"a":220}}');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-4.2 starts one keyboard resize while Enter is held', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(<Letters storage={createMemoryStorage()} onColumnLayoutChange={onColumnLayoutChange} />);
    screen.getByRole('columnheader', { name: /^A/ }).focus();
    await user.keyboard('{ArrowRight}{Enter>}');
    const slider = screen.getByRole('slider', { name: /^Resize A/ });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event sets no repeat flag
    expect(fireEvent.keyDown(slider, { key: 'Enter', repeat: true })).toBe(false);
    // Still resizing: the arrow keys change the width and a new Enter keeps it.
    await user.keyboard('{/Enter}{ArrowRight}');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onColumnLayoutChange).toHaveBeenCalledOnce();
  });

  it('UIC-TABLE-4.2 cancels a keyboard resize when the storage adapter changes', async () => {
    const user = userEvent.setup();
    const storage = seeded();
    const other = createMemoryStorage();
    const view = render(<Letters storage={storage} persistKey="first" />);
    await startKeyboardResize(user);
    expect(tracks()).toBe('150px minmax(75px, 1fr)');
    view.rerender(<Letters storage={other} persistKey="first" />);
    expect(tracks()).toBe('140px minmax(75px, 1fr)');
    await user.keyboard('{ArrowRight}{Enter}');
    expect(storage.getItem('first')).toBe('{"widths":{"a":140}}');
  });

  it('UIC-TABLE-4.2 gives the grid its arrow keys back when a resizing column stops resizing', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const onColumnLayoutChange = vi.fn();
    const view = render(<Letters storage={storage} onColumnLayoutChange={onColumnLayoutChange} />);
    await startKeyboardResize(user);
    expect(tracks()).toBe('150px minmax(75px, 1fr)');
    view.rerender(
      <Letters
        storage={storage}
        allowsResizing={false}
        onColumnLayoutChange={onColumnLayoutChange}
      />,
    );
    expect(tracks()).toBe('140px minmax(75px, 1fr)');
    screen.getByRole('rowheader', { name: 'Alpha' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('rowheader', { name: 'Gamma' })).toHaveFocus();
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-4.2 drops a drag when the table becomes virtualized', () => {
    const storage = seeded();
    const view = render(<Letters storage={storage} persistKey="first" />);
    capturing(htmlElement(resizer()));
    pointer('pointerDown', 100);
    pointer('pointerMove', 150);
    view.rerender(<Letters storage={storage} persistKey="first" virtualized />);
    view.rerender(<Letters storage={storage} persistKey="first" />);
    expect(tracks()).toBe('140px minmax(75px, 1fr)');
    expect(storage.getItem('first')).toBe('{"widths":{"a":140}}');
  });

  it('UIC-TABLE-4.2 keeps one report for a completed drag', () => {
    const storage = seeded();
    const onColumnLayoutChange = vi.fn();
    render(
      <Letters storage={storage} persistKey="first" onColumnLayoutChange={onColumnLayoutChange} />,
    );
    capturing(htmlElement(resizer()));
    pointer('pointerDown', 100);
    pointer('pointerMove', 150);
    pointer('pointerUp', 150);
    expect(tracks()).toBe('190px minmax(75px, 1fr)');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenCalledWith({ widths: { a: 190 } });
    // Only the width the reader set is stored; the other column keeps following its declared width.
    expect(JSON.parse(storage.getItem('first') ?? '{}')).toEqual({ widths: { a: 190 } });
  });

  it('UIC-TABLE-4.2 keeps and reports nothing when a drag is cancelled', () => {
    const storage = seeded();
    const onColumnLayoutChange = vi.fn();
    render(
      <Letters storage={storage} persistKey="first" onColumnLayoutChange={onColumnLayoutChange} />,
    );
    capturing(htmlElement(resizer()));
    pointer('pointerDown', 100);
    pointer('pointerMove', 150);
    fireEvent.pointerCancel(htmlElement(resizer()), { pointerId: 3, isPrimary: true });
    expect(tracks()).toBe('140px minmax(75px, 1fr)');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    expect(storage.getItem('first')).toBe('{"widths":{"a":140}}');
  });

  it.each(['{Enter}', '{Escape}', ' ', '{Tab}'])(
    'UIC-TABLE-4.2 keeps and reports nothing when a keyboard resize ends with %s and no arrow key',
    async (key) => {
      const user = userEvent.setup();
      const onColumnLayoutChange = vi.fn();
      const storage = createMemoryStorage();
      render(
        <UiProvider storage={storage}>
          <Table
            aria-label="Letters"
            rows={letters}
            columns={[
              { id: 'a', header: 'A', width: '1fr', allowsResizing: true },
              { id: 'b', header: 'B', width: '2fr' },
            ]}
            persistKey="letters"
            onColumnLayoutChange={onColumnLayoutChange}
          />
        </UiProvider>,
      );
      const before = tracks();
      screen.getByRole('columnheader', { name: /^A/ }).focus();
      await user.keyboard('{ArrowRight}{Enter}');
      await user.keyboard(key);
      expect(onColumnLayoutChange).not.toHaveBeenCalled();
      expect(storage.getItem('letters')).toBeNull();
      expect(tracks()).toBe(before);
    },
  );

  it('UIC-TABLE-4.2 returns to the starting width when Escape ends a keyboard resize', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(<Letters storage={createMemoryStorage()} onColumnLayoutChange={onColumnLayoutChange} />);
    await startKeyboardResize(user);
    expect(tracks()).toBe('150px minmax(75px, 1fr)');
    await user.keyboard('{Escape}');
    expect(tracks()).toBe('140px minmax(75px, 1fr)');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });
});

it('UIC-TABLE-4.2 gives the resize slider of a flexible column its drawn width, and steps from it', () => {
  let width = 447;
  let report: (() => void) | undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserverStub {
      override observe(target: Element) {
        report = () => this.callback([resizeEntry(target, { width })], this);
        report();
      }
    },
  );
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 1;
  });
  const onColumnLayoutChange = vi.fn();
  render(
    <Table
      aria-label="Letters"
      rows={letters}
      columns={[{ id: 'a', header: 'A', allowsResizing: true }]}
      onColumnLayoutChange={onColumnLayoutChange}
    />,
  );
  const slider = screen.getByRole('slider', { name: 'Resize A' });
  expect(slider).toHaveValue('447');
  width = 520;
  act(() => report?.());
  expect(slider).toHaveValue('520');
  // eslint-disable-next-line testing-library/prefer-user-event -- a touch screen reader steps the slider without keys
  fireEvent.change(slider, { target: { value: '521' } });
  expect(onColumnLayoutChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ widths: { a: 521 } }),
  );
  vi.unstubAllGlobals();
});
