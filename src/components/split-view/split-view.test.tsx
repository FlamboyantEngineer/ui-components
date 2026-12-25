import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { expectRootProps } from '../../../test/root-props.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { requireDefined } from '../../utils/require-defined.js';
// oxlint-disable-next-line import/no-namespace -- the module's whole shape (typeof the namespace) is the type it checks or fakes
import type * as splitViewApi from './index.js';
import { ResizeHandle } from './resize-handle.js';
import {
  RESIZE_KEYBOARD_FINE_STEP,
  RESIZE_KEYBOARD_STEP,
  resolveResizeKeyboardValue,
} from './resize-keyboard.js';
import { SplitView, type SplitViewHandle, type SplitViewPane } from './split-view.js';

const fruit = ['Apples', 'Bananas', 'Cherries'];

function threePanes(extra: Partial<Parameters<typeof SplitView>[0]> = {}) {
  return (
    <SplitView
      panes={[{ id: 'a' }, { id: 'b' }, { id: 'c' }]}
      defaultSizes={[20, 30, 50]}
      {...extra}
    >
      {fruit.map((name) => (
        <p key={name}>{name}</p>
      ))}
    </SplitView>
  );
}

const panes: [SplitViewPane, SplitViewPane] = [
  { id: 'list', minSize: 10, maxSize: 80 },
  { id: 'detail', minSize: 20 },
];

function resizable(extra: Partial<Parameters<typeof SplitView>[0]> = {}) {
  return (
    <SplitView panes={panes} defaultSizes={[30, 70]} {...extra}>
      {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
    </SplitView>
  );
}

/** Stored sizes as the split writes them: each size beside its pane's ID. */
function stored(ids: readonly string[], sizes: readonly number[]) {
  return JSON.stringify({ ids, sizes });
}

/** Stored sizes of the two sample panes, the list first. */
function storedPair(list: number) {
  return stored(['list', 'detail'], [list, 100 - list]);
}

/** Gives the split a measured size and records pointer capture on the separator. */
function prepareDrag(container: HTMLElement, size = { width: 1000, height: 500 }) {
  const root = requireDefined(container.querySelector<HTMLElement>('.ui-split-view'));
  Object.defineProperties(root, {
    clientWidth: { configurable: true, value: size.width },
    clientHeight: { configurable: true, value: size.height },
  });
  const handle = screen.getByRole('separator');
  const capture = { id: null as number | null };
  Object.assign(handle, {
    setPointerCapture: (id: number) => {
      capture.id = id;
    },
    hasPointerCapture: (id: number) => capture.id === id,
    releasePointerCapture: (id: number) => {
      if (capture.id === id) capture.id = null;
    },
  });
  return { root, handle, capture };
}

function pointer(
  type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
  target: Element,
  init: PointerEventInit,
) {
  fireEvent[type](target, { pointerId: 7, button: 0, isPrimary: true, ...init });
}

describe('SplitView', () => {
  it('UIC-SPLIT-VIEW-1.1 renders a fixed split with its orientation, ratio and gap and no separator', () => {
    const { container, rerender } = render(
      <SplitView>
        <p>Apples</p>
        <p>Bananas</p>
      </SplitView>,
    );
    const root = requireDefined(container.firstElementChild);
    expect(root).toHaveClass('ui-split-view');
    expect(root).toHaveAttribute('data-orientation', 'horizontal');
    expect(root).toHaveAttribute('data-ratio', 'equal');
    expect(root).toHaveAttribute('data-space', 'none');
    expect(Array.from(root.children, (child) => child.tagName)).toEqual(['P', 'P']);
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'SPLIT-VIEW');

    for (const ratio of [
      'equal',
      'main-sidebar',
      'main-rail',
      'content-main',
      'main-content',
    ] as const) {
      rerender(
        <SplitView orientation="vertical" ratio={ratio} space="md">
          <p>Apples</p>
          <p>Bananas</p>
        </SplitView>,
      );
      expect(root).toHaveAttribute('data-orientation', 'vertical');
      expect(root).toHaveAttribute('data-ratio', ratio);
      expect(root).toHaveAttribute('data-space', 'md');
      expectHooksMatchSpec(container, 'SPLIT-VIEW');
    }
  });

  it('UIC-SPLIT-VIEW-1.2 fills and clips by default and takes growth', () => {
    const { container, rerender } = render(<SplitView />);
    const root = requireDefined(container.firstElementChild);
    expect(root).toHaveAttribute('data-fill', 'true');
    expect(root).toHaveAttribute('data-clip', 'true');
    expect(root).not.toHaveAttribute('data-grow');
    rerender(<SplitView fill={false} clip={false} grow />);
    expect(root).not.toHaveAttribute('data-fill');
    expect(root).not.toHaveAttribute('data-clip');
    expect(root).toHaveAttribute('data-grow', 'true');
    rerender(resizable({ fill: false, grow: 'auto' }));
    expect(container.firstElementChild).not.toHaveAttribute('data-fill');
    expect(container.firstElementChild).toHaveAttribute('data-clip', 'true');
    expect(container.firstElementChild).toHaveAttribute('data-grow', 'auto');
    expectHooksMatchSpec(container, 'SPLIT-VIEW');
  });

  it('UIC-SPLIT-VIEW-2.1 renders two panes around a named separator that controls both', () => {
    const { container, rerender } = render(resizable());
    const root = requireDefined(container.firstElementChild);
    expect(root).toHaveAttribute('data-resizable', 'true');
    const [first, handle, second] = Array.from(root.children);
    expect(first).toHaveClass('ui-split-view__pane');
    expect(first).toHaveAttribute('data-pane', 'first');
    expect(first).toHaveAttribute('id', 'list');
    expect(first).toHaveTextContent('Apples');
    expect(handle).toHaveAttribute('role', 'separator');
    expect(second).toHaveAttribute('data-pane', 'second');
    expect(second).toHaveAttribute('id', 'detail');
    const separator = screen.getByRole('separator', { name: 'Resize' });
    expect(separator).toHaveAttribute('aria-controls', 'list detail');
    expectHooksMatchSpec(container, 'SPLIT-VIEW', { slots: ['pane', 'grip'] });

    rerender(
      <UiProvider messages={{ resize: 'Redimensionner' }}>
        <SplitView panes={[{ id: 'apples' }, { id: 'bananas' }]} separatorLabel="Resize fruit list">
          {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
        </SplitView>
      </UiProvider>,
    );
    const named = screen.getByRole('separator', { name: 'Resize fruit list' });
    expect(named).toHaveAttribute('aria-controls', 'apples bananas');
    expect(document.getElementById('apples')).toHaveTextContent('Apples');
    rerender(
      <UiProvider messages={{ resize: 'Redimensionner' }}>
        <SplitView panes={[{ id: 'apples' }, { id: 'bananas' }]}>
          {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
        </SplitView>
      </UiProvider>,
    );
    expect(screen.getByRole('separator', { name: 'Redimensionner' })).toBeInTheDocument();
  });

  it('UIC-SPLIT-VIEW-2.2 applies pane bounds and the initial size directly', () => {
    expectTypeOf<typeof splitViewApi>().not.toHaveProperty('resolveSplitBounds');
    expectTypeOf<typeof splitViewApi>().not.toHaveProperty('resolveInitialSplitSize');
    expectTypeOf<typeof splitViewApi>().not.toHaveProperty('resolveResizeKeyboardValue');
    const { container } = render(resizable());
    const first = requireDefined(container.querySelector<HTMLElement>('[data-pane="first"]'));
    expect(first.style.flexBasis).toBe('30%');
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('aria-valuenow', '30');
    expect(separator).toHaveAttribute('aria-valuemin', '10');
    expect(separator).toHaveAttribute('aria-valuemax', '80');
  });

  it('UIC-SPLIT-VIEW-2.3 reports size changes and follows a controlled size', async () => {
    const user = userEvent.setup();
    const onSizesChange = vi.fn();
    const onSizesChangeEnd = vi.fn();
    function Controlled() {
      const [sizes, setSizes] = useState<readonly number[]>([40, 60]);
      return (
        <>
          <output>{sizes[0]}</output>
          <SplitView
            panes={panes}
            sizes={sizes}
            onSizesChange={(next) => {
              onSizesChange(next);
              setSizes(next);
            }}
            onSizesChangeEnd={onSizesChangeEnd}
          >
            {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
          </SplitView>
        </>
      );
    }
    const { container } = render(<Controlled />);
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('aria-valuenow', '40');
    separator.focus();
    await user.keyboard('{ArrowRight}');
    expect(onSizesChange).toHaveBeenLastCalledWith([45, 55]);
    expect(onSizesChangeEnd).toHaveBeenLastCalledWith([45, 55]);
    expect(screen.getByRole('status')).toHaveTextContent('45');
    expect(separator).toHaveAttribute('aria-valuenow', '45');
    expect(
      requireDefined(container.querySelector<HTMLElement>('[data-pane="first"]')).style.flexBasis,
    ).toBe('45%');
  });

  it('UIC-SPLIT-VIEW-2.3 keeps an uncontrolled size that ignores a later default', async () => {
    const user = userEvent.setup();
    const { rerender } = render(resizable());
    const separator = screen.getByRole('separator');
    separator.focus();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(separator).toHaveAttribute('aria-valuenow', '29');
    rerender(resizable({ defaultSizes: [60, 40] }));
    expect(separator).toHaveAttribute('aria-valuenow', '29');
  });

  it('UIC-SPLIT-VIEW-2.4 restores and saves the size through the provider storage, not during a drag', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ 'fruit.split': storedPair(42) });
    const setItem = vi.spyOn(storage, 'setItem');
    const { container, unmount } = render(
      <UiProvider storage={storage}>{resizable({ persistKey: 'fruit.split' })}</UiProvider>,
    );
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('aria-valuenow', '42');
    separator.focus();
    await user.keyboard('{End}');
    expect(storage.getItem('fruit.split')).toBe(storedPair(80));

    const { handle } = prepareDrag(container);
    setItem.mockClear();
    pointer('pointerDown', handle, { clientX: 800 });
    pointer('pointerMove', handle, { clientX: 500 });
    expect(handle).toHaveAttribute('aria-valuenow', '50');
    expect(setItem).not.toHaveBeenCalled();
    pointer('pointerUp', handle, { clientX: 400 });
    expect(storage.getItem('fruit.split')).toBe(storedPair(40));
    unmount();

    storage.setItem('fruit.split', 'wide');
    render(<UiProvider storage={storage}>{resizable({ persistKey: 'fruit.split' })}</UiProvider>);
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '30');
  });
});

function persisted(storage: ReturnType<typeof createMemoryStorage>, extra = {}) {
  return <UiProvider storage={storage}>{resizable({ persistKey: 'a', ...extra })}</UiProvider>;
}

function pixelSplit(
  storage: ReturnType<typeof createMemoryStorage>,
  key: string | undefined,
  options: { ids: string[] } & Partial<Parameters<typeof SplitView>[0]>,
) {
  const { ids, ...extra } = options;
  return (
    <UiProvider storage={storage}>
      <SplitView
        panes={ids.map((id) => ({ id, unit: 'pixel' }))}
        defaultSizes={[80, 160, 240]}
        persistKey={key}
        {...extra}
      >
        {ids.map((id) => (
          <p key={id}>Pane {id}</p>
        ))}
      </SplitView>
    </UiProvider>
  );
}

function readPixelPanes(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('.ui-split-view__pane'), (pane) => ({
    id: pane.id,
    basis: pane.style.flexBasis,
  }));
}

describe('SplitView owners', () => {
  describe.each(['key', 'storage'] as const)('%s changes', (change) => {
    it.each([
      { operation: 'reordered', from: ['a', 'b'], to: ['b', 'a'] },
      { operation: 'replaced', from: ['a', 'b'], to: ['b', 'c'] },
      { operation: 'inserted', from: ['a', 'b'], to: ['c', 'b', 'a'] },
      { operation: 'removed', from: ['a', 'b', 'c'], to: ['b', 'a'] },
    ])(
      'UIC-SPLIT-VIEW-2.4 UIC-SPLIT-VIEW-2.1 loads $operation panes like a fresh mount',
      async ({ from, to }) => {
        const user = userEvent.setup();
        const initial = from.map((_, index) => (index + 1) * 100);
        const destination = to.map((_, index) => (index + 3) * 100);
        const first = createMemoryStorage({ first: stored(from, initial) });
        const nextKey = change === 'key' ? 'second' : 'first';
        const second = change === 'key' ? first : createMemoryStorage();
        second.setItem(nextKey, stored(to, destination));
        const { container: freshContainer, unmount: unmountFresh } = render(
          pixelSplit(second, nextKey, { ids: to }),
        );
        const expected = readPixelPanes(freshContainer);
        expect(expected).toEqual(to.map((id, index) => ({ id, basis: `${destination[index]}px` })));
        unmountFresh();

        const setFirst = vi.spyOn(first, 'setItem');
        const setSecond = second === first ? setFirst : vi.spyOn(second, 'setItem');
        const onSizesChange = vi.fn();
        const onSizesChangeEnd = vi.fn();
        const callbacks = { onSizesChange, onSizesChangeEnd };
        const { container, rerender } = render(
          pixelSplit(first, 'first', { ids: from, ...callbacks }),
        );
        const destinationView = () => pixelSplit(second, nextKey, { ids: to, ...callbacks });
        rerender(destinationView());
        expect(readPixelPanes(container)).toEqual(expected);
        expect(screen.getAllByRole('separator')[0]).toHaveAttribute('aria-valuenow', '300');
        rerender(destinationView());
        expect(readPixelPanes(container)).toEqual(expected);
        rerender(pixelSplit(second, nextKey, { ids: [...to].reverse(), ...callbacks }));
        expect(readPixelPanes(container)).toEqual([...expected].reverse());
        rerender(pixelSplit(first, 'first', { ids: from, ...callbacks }));
        expect(readPixelPanes(container)).toEqual(
          from.map((id, index) => ({ id, basis: `${initial[index]}px` })),
        );
        rerender(destinationView());
        expect(readPixelPanes(container)).toEqual(expected);
        expect(setFirst).not.toHaveBeenCalled();
        expect(setSecond).not.toHaveBeenCalled();
        expect(onSizesChange).not.toHaveBeenCalled();
        expect(onSizesChangeEnd).not.toHaveBeenCalled();

        requireDefined(screen.getAllByRole('separator')[0]).focus();
        await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
        expect(second.getItem(nextKey)).toBe(stored(to, [301, ...destination.slice(1)]));
        expect(first.getItem('first')).toBe(stored(from, initial));
        expect(onSizesChangeEnd).toHaveBeenLastCalledWith([301, ...destination.slice(1)]);
      },
    );

    it.each([
      { data: storedPair(30), expected: '70' },
      { data: undefined, expected: '30' },
      { data: 'wide', expected: '30' },
      { data: '70', expected: '30' },
      { data: '[70,30]', expected: '30' },
      { data: '{"ids":["list"],"sizes":[70,30]}', expected: '30' },
    ])(
      'UIC-SPLIT-VIEW-2.4 reads stored sizes $data by pane ID in the new pane order',
      ({ data, expected }) => {
        const first = createMemoryStorage({ a: storedPair(40) });
        const second = change === 'key' ? first : createMemoryStorage();
        const nextKey = change === 'key' ? 'b' : 'a';
        if (data !== undefined) second.setItem(nextKey, data);
        const options = { panes: [...panes].reverse(), persistKey: nextKey };
        const { unmount: unmountFresh } = render(persisted(second, options));
        expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', expected);
        unmountFresh();
        const { rerender } = render(persisted(first));
        rerender(persisted(second, options));
        expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', expected);
        rerender(persisted(second, options));
        expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', expected);
        rerender(persisted(second, { persistKey: nextKey }));
        expect(screen.getByRole('separator')).toHaveAttribute(
          'aria-valuenow',
          String(100 - Number(expected)),
        );
      },
    );
  });

  it.each([
    { operation: 'reordered', ids: ['b', 'a'], sizes: [220, 120] },
    { operation: 'replaced', ids: ['b', 'c'], sizes: [220, 160] },
    { operation: 'inserted', ids: ['c', 'a', 'b'], sizes: [80, 120, 220] },
  ])(
    'UIC-SPLIT-VIEW-2.1 preserves committed sizes with $operation panes under the same owner',
    ({ ids, sizes }) => {
      const storage = createMemoryStorage();
      const handle = createRef<SplitViewHandle>();
      const { container, rerender } = render(
        pixelSplit(storage, 'first', { ids: ['a', 'b'], handleRef: handle }),
      );
      act(() => handle.current?.resize([120, 220]));
      rerender(pixelSplit(storage, 'first', { ids, handleRef: handle }));
      expect(readPixelPanes(container)).toEqual(
        ids.map((id, index) => ({ id, basis: `${sizes[index]}px` })),
      );
    },
  );

  it('UIC-SPLIT-VIEW-2.1 UIC-SPLIT-VIEW-2.4 preserves unpersisted committed sizes across an adapter change and reorder', () => {
    const first = createMemoryStorage();
    const second = createMemoryStorage();
    const handle = createRef<SplitViewHandle>();
    const { container, rerender } = render(
      pixelSplit(first, undefined, { ids: ['a', 'b'], handleRef: handle }),
    );
    act(() => handle.current?.resize([120, 220]));
    rerender(pixelSplit(second, undefined, { ids: ['b', 'a'], handleRef: handle }));
    expect(readPixelPanes(container)).toEqual([
      { id: 'b', basis: '220px' },
      { id: 'a', basis: '120px' },
    ]);
  });

  it("UIC-SPLIT-VIEW-2.4 abandons a drag when the key changes and keeps the new key's size", () => {
    const storage = createMemoryStorage({ a: storedPair(30), b: storedPair(70) });
    const onSizesChangeEnd = vi.fn();
    const { container, rerender } = render(persisted(storage, { onSizesChangeEnd }));
    const { root, handle, capture } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 300 });
    pointer('pointerMove', handle, { clientX: 400 });
    expect(handle).toHaveAttribute('aria-valuenow', '40');
    rerender(persisted(storage, { onSizesChangeEnd, persistKey: 'b' }));
    expect(handle).toHaveAttribute('aria-valuenow', '70');
    expect(capture.id).toBeNull();
    expect(root).not.toHaveAttribute('data-resizing');
    expect(handle).not.toHaveAttribute('data-resizing');
    expect(document.querySelector('.ui-resize-handle__shield')).toBeNull();
    pointer('pointerMove', handle, { clientX: 500 });
    pointer('pointerUp', handle, { clientX: 500 });
    expect(handle).toHaveAttribute('aria-valuenow', '70');
    expect(storage.getItem('a')).toBe(storedPair(30));
    expect(storage.getItem('b')).toBe(storedPair(70));
    expect(onSizesChangeEnd).not.toHaveBeenCalled();

    pointer('pointerDown', handle, { clientX: 700 });
    pointer('pointerUp', handle, { clientX: 600 });
    expect(storage.getItem('b')).toBe(storedPair(60));
    expect(storage.getItem('a')).toBe(storedPair(30));
  });

  it('UIC-SPLIT-VIEW-2.4 abandons a drag when the storage changes', () => {
    const first = createMemoryStorage({ a: storedPair(30) });
    const second = createMemoryStorage({ a: storedPair(60) });
    const { container, rerender } = render(persisted(first));
    const { handle, capture } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 300 });
    pointer('pointerMove', handle, { clientX: 200 });
    rerender(persisted(second));
    expect(handle).toHaveAttribute('aria-valuenow', '60');
    expect(capture.id).toBeNull();
    pointer('pointerCancel', handle, { clientX: 200 });
    expect(first.getItem('a')).toBe(storedPair(30));
    expect(second.getItem('a')).toBe(storedPair(60));
  });

  it("UIC-SPLIT-VIEW-2.4 abandons a drag when the panes' bounds or units change", () => {
    const onSizesChange = vi.fn();
    const onSizesChangeEnd = vi.fn();
    const props = { onSizesChange, onSizesChangeEnd };
    const { container, rerender } = render(resizable(props));
    const { handle, capture } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 300 });
    pointer('pointerMove', handle, { clientX: 450 });
    expect(handle).toHaveAttribute('aria-valuenow', '45');
    const narrower = [{ ...panes[0], maxSize: 60 }, panes[1]];
    rerender(resizable({ ...props, panes: narrower }));
    expect(handle).toHaveAttribute('aria-valuenow', '30');
    expect(capture.id).toBeNull();
    onSizesChange.mockClear();
    pointer('pointerMove', handle, { clientX: 500 });
    pointer('pointerUp', handle, { clientX: 500 });
    expect(onSizesChange).not.toHaveBeenCalled();
    expect(onSizesChangeEnd).not.toHaveBeenCalled();

    // The same panes in a new array keep a drag going.
    pointer('pointerDown', handle, { clientX: 300 });
    rerender(resizable({ ...props, panes: [...narrower] }));
    pointer('pointerUp', handle, { clientX: 400 });
    expect(onSizesChangeEnd).toHaveBeenCalledExactlyOnceWith([40, 60]);
  });

  it('UIC-SPLIT-VIEW-3.4 keeps a caller tabIndex, so a pointer-only handle leaves the tab order', () => {
    const onChange = vi.fn();
    const props = {
      orientation: 'vertical' as const,
      value: 300,
      minValue: 120,
      maxValue: 640,
      'aria-label': 'Resize details',
      onChange,
    };
    const { rerender } = render(<ResizeHandle {...props} tabIndex={-1} />);
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    expect(handle).toHaveAttribute('tabindex', '-1');
    Object.assign(handle, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    pointer('pointerDown', handle, { clientX: 100 });
    pointer('pointerMove', handle, { clientX: 130 });
    expect(onChange).toHaveBeenLastCalledWith(330);
    pointer('pointerUp', handle, { clientX: 130 });
    rerender(<ResizeHandle {...props} />);
    expect(handle).toHaveAttribute('tabindex', '0');
  });

  it('UIC-SPLIT-VIEW-3.4 takes a disabled handle out of the tab order with an explicit tab stop', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <>
        <ResizeHandle
          orientation="vertical"
          value={300}
          minValue={120}
          maxValue={640}
          tabIndex={0}
          isDisabled
        />
        <button type="button">After handle</button>
      </>,
    );
    const handle = screen.getByRole('separator');
    expect(handle).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(screen.getByRole('button', { name: 'After handle' })).toHaveFocus();
    rerender(
      <>
        <ResizeHandle
          orientation="vertical"
          value={300}
          minValue={120}
          maxValue={640}
          tabIndex={0}
        />
        <button type="button">After handle</button>
      </>,
    );
    await user.tab({ shift: true });
    expect(handle).toHaveFocus();
  });

  it('UIC-SPLIT-VIEW-3.4 abandons a standalone drag when its reset key changes and takes a new press', () => {
    const onChangeEnd = vi.fn();
    const onResizingChange = vi.fn();
    const props = {
      orientation: 'horizontal' as const,
      value: 300,
      minValue: 120,
      maxValue: 640,
      'aria-label': 'Resize details',
      onChangeEnd,
      onResizingChange,
    };
    const { rerender } = render(<ResizeHandle {...props} resetKey="first" />);
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    Object.assign(handle, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    pointer('pointerDown', handle, { clientY: 100 });
    rerender(<ResizeHandle {...props} resetKey="second" />);
    expect(onResizingChange.mock.calls).toEqual([[true], [false]]);
    pointer('pointerUp', handle, { clientY: 140 });
    expect(onChangeEnd).not.toHaveBeenCalled();
    pointer('pointerDown', handle, { clientY: 100 });
    pointer('pointerUp', handle, { clientY: 140 });
    expect(onChangeEnd).toHaveBeenCalledExactlyOnceWith(340);
  });

  it('UIC-SPLIT-VIEW-2.6 collapses once while Enter is held', async () => {
    const user = userEvent.setup();
    const onCollapse = vi.fn();
    const onExpand = vi.fn();
    render(
      <SplitView
        panes={[{ id: 'list', minSize: 20, isCollapsible: true }, { id: 'detail' }]}
        onCollapse={onCollapse}
        onExpand={onExpand}
      >
        <div>List</div>
        <div>Detail</div>
      </SplitView>,
    );
    const handle = screen.getByRole('separator');
    handle.focus();
    await user.keyboard('{Enter>}');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event sets no repeat flag
    expect(fireEvent.keyDown(handle, { key: 'Enter', repeat: true })).toBe(false);
    expect(onCollapse).toHaveBeenCalledOnce();
    expect(onExpand).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-2.6 reopens a pane at its earlier size only under the key it collapsed in', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ a: storedPair(40), b: storedPair(0) });
    const foldable: SplitViewPane[] = [
      { id: 'list', minSize: 20, isCollapsible: true },
      { id: 'detail' },
    ];
    const { rerender } = render(persisted(storage, { panes: foldable }));
    const handle = screen.getByRole('separator');
    handle.focus();
    await user.keyboard('{Enter}');
    expect(storage.getItem('a')).toBe(storedPair(0));
    rerender(persisted(storage, { panes: foldable, persistKey: 'b' }));
    await user.keyboard('{Enter}');
    expect(storage.getItem('b')).toBe(storedPair(20));
    expect(storage.getItem('a')).toBe(storedPair(0));
  });
});

function reopenable(ids: string[], extra: Partial<Parameters<typeof SplitView>[0]> = {}) {
  return (
    <SplitView
      panes={ids.map((id) => ({ id, minSize: 10, isCollapsible: true }))}
      defaultSizes={[20, 30, 50]}
      separatorLabel={(index) => `Resize ${ids[index]}`}
      {...extra}
    >
      {ids.map((id) => (
        <button type="button" key={id}>
          Pane {id}
        </button>
      ))}
    </SplitView>
  );
}

describe('SplitView reopening', () => {
  it('UIC-SPLIT-VIEW-2.6 UIC-SPLIT-VIEW-2.7 skips a collapsed neighbour and ignores equivalent resizes', () => {
    const storage = createMemoryStorage();
    const write = vi.spyOn(storage, 'setItem');
    const handleRef = createRef<SplitViewHandle>();
    const onSizesChange = vi.fn();
    const onSizesChangeEnd = vi.fn();
    const ids = ['a', 'b', 'c'];
    render(
      <UiProvider storage={storage}>
        {reopenable(ids, {
          defaultSizes: [30, 30, 40],
          persistKey: 'split',
          handleRef,
          onSizesChange,
          onSizesChangeEnd,
        })}
      </UiProvider>,
    );
    const handle = requireDefined(handleRef.current);
    act(() => {
      handle.resize([30, 30, 40]);
      handle.collapse('a');
      handle.collapse('b');
      handle.expand('a');
      handle.resize([30, 0, 70]);
      handle.resize([30, 0, 75]);
    });
    expect(document.getElementById('a')).not.toHaveAttribute('inert');
    expect(document.getElementById('b')).toHaveAttribute('inert');
    expect(onSizesChange.mock.calls).toEqual([[[0, 60, 40]], [[0, 0, 100]], [[30, 0, 70]]]);
    expect(onSizesChangeEnd.mock.calls).toEqual(onSizesChange.mock.calls);
    expect(write).toHaveBeenCalledTimes(3);
    expect(storage.getItem('split')).toBe(stored(ids, [30, 0, 70]));
  });

  it.each([
    { ids: ['x', 'b'], first: '30' },
    { ids: ['a', 'x'], first: '30' },
    { ids: ['b', 'a'], first: '70' },
  ])('UIC-SPLIT-VIEW-2.4 cancels the old drag when pane IDs become $ids', ({ ids, first }) => {
    const storage = createMemoryStorage();
    const onSizesChangeCancel = vi.fn();
    const onSizesChangeEnd = vi.fn();
    const onCollapse = vi.fn();
    const onExpand = vi.fn();
    const view = (keys: string[]) => (
      <UiProvider storage={storage}>
        {reopenable(keys, {
          defaultSizes: [30, 70],
          persistKey: 'split',
          onSizesChangeCancel,
          onSizesChangeEnd,
          onCollapse,
          onExpand,
        })}
      </UiProvider>
    );
    const { container, rerender } = render(view(['a', 'b']));
    const { root, handle, capture } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 300 });
    pointer('pointerMove', handle, { clientX: 0 });
    expect(onCollapse).toHaveBeenCalledExactlyOnceWith('a');
    rerender(view(ids));
    expect(capture.id).toBeNull();
    expect(root).not.toHaveAttribute('data-resizing');
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', first);
    pointer('pointerUp', handle, { clientX: 0 });
    expect(onExpand.mock.calls).toEqual(ids.includes('a') ? [['a']] : []);
    expect(onSizesChangeCancel).toHaveBeenCalledTimes(1);
    expect(onSizesChangeEnd).not.toHaveBeenCalled();
    expect(storage.getItem('split')).toBeNull();
  });

  for (const unit of ['pixel', 'percent'] as const) {
    it(`UIC-SPLIT-VIEW-2.1 UIC-SPLIT-VIEW-2.6 UIC-SPLIT-VIEW-2.7 restores a reordered ${unit} pane by ID`, async () => {
      const user = userEvent.setup();
      const handleRef = createRef<SplitViewHandle>();
      const onSizesChangeEnd = vi.fn();
      const onExpand = vi.fn();
      const view = (ids: string[]) =>
        reopenable(ids, {
          panes: ids.map((id) => ({
            id,
            unit,
            minSize: unit === 'pixel' ? 50 : 10,
            isCollapsible: true,
          })),
          defaultSizes: unit === 'pixel' ? [100, 200, 300] : [20, 30, 50],
          handleRef,
          onSizesChangeEnd,
          onExpand,
        });
      const { rerender } = render(view(['a', 'b', 'c']));
      screen.getByRole('separator', { name: 'Resize a' }).focus();
      await user.keyboard('{Enter}');
      const pane = requireDefined(document.getElementById('a'));
      expect(pane).toHaveAttribute('data-collapsed', 'true');
      expect(pane).toHaveAttribute('inert');
      onSizesChangeEnd.mockClear();
      act(() => {
        requireDefined(handleRef.current).expand('missing');
        requireDefined(handleRef.current).expand('');
      });
      expect(onSizesChangeEnd).not.toHaveBeenCalled();
      expect(onExpand).not.toHaveBeenCalled();
      rerender(view(['b', 'a', 'c']));
      expect(pane).toHaveAttribute('data-collapsed', 'true');
      act(() => requireDefined(handleRef.current).expand('a'));
      expect(onSizesChangeEnd).toHaveBeenLastCalledWith(
        unit === 'pixel' ? [200, 100, 300] : [50, 20, 30],
      );
      expect(onExpand).toHaveBeenLastCalledWith('a');
      expect(pane).not.toHaveAttribute('data-collapsed');
      expect(pane).not.toHaveAttribute('inert');
      expect(screen.getByRole('button', { name: 'Pane a' })).toBeVisible();
      expect(screen.getByRole('separator', { name: 'Resize a' })).toHaveAttribute(
        'aria-controls',
        'a c',
      );
    });

    it(`UIC-SPLIT-VIEW-2.1 UIC-SPLIT-VIEW-2.6 restores distinct ${unit} histories after reordering`, () => {
      const handleRef = createRef<SplitViewHandle>();
      const onSizesChangeEnd = vi.fn();
      const view = (ids: string[]) =>
        reopenable(ids, {
          panes: ids.map((id) => ({
            id,
            unit,
            minSize: unit === 'pixel' ? 50 : 5,
            isCollapsible: true,
          })),
          defaultSizes: unit === 'pixel' ? [100, 200, 300, 400] : [20, 30, 10, 40],
          handleRef,
          onSizesChangeEnd,
        });
      const { rerender } = render(view(['a', 'x', 'b', 'y']));
      act(() => requireDefined(handleRef.current).collapse('a'));
      act(() => requireDefined(handleRef.current).collapse('b'));
      rerender(view(['b', 'x', 'a', 'y']));
      act(() => requireDefined(handleRef.current).expand('b'));
      expect(onSizesChangeEnd).toHaveBeenLastCalledWith(
        unit === 'pixel' ? [300, 200, 0, 400] : [10, 40, 0, 50],
      );
      act(() => requireDefined(handleRef.current).expand('a'));
      expect(onSizesChangeEnd).toHaveBeenLastCalledWith(
        unit === 'pixel' ? [300, 200, 100, 400] : [10, 40, 20, 30],
      );
    });
  }

  it('UIC-SPLIT-VIEW-2.4 UIC-SPLIT-VIEW-2.6 discards reopening history when the storage adapter changes', () => {
    const handleRef = createRef<SplitViewHandle>();
    const onSizesChangeEnd = vi.fn();
    const first = createMemoryStorage({ split: stored(['a', 'b'], [40, 60]) });
    const second = createMemoryStorage({ split: stored(['a', 'b'], [0, 100]) });
    const view = (storage: typeof first) => (
      <UiProvider storage={storage}>
        {reopenable(['a', 'b'], { persistKey: 'split', handleRef, onSizesChangeEnd })}
      </UiProvider>
    );
    const { rerender } = render(view(first));
    act(() => requireDefined(handleRef.current).collapse('a'));
    rerender(view(second));
    expect(document.getElementById('a')).toHaveAttribute('data-collapsed', 'true');
    act(() => requireDefined(handleRef.current).expand('a'));
    expect(onSizesChangeEnd).toHaveBeenLastCalledWith([10, 90]);
    expect(second.getItem('split')).toBe(stored(['a', 'b'], [10, 90]));
    expect(first.getItem('split')).toBe(stored(['a', 'b'], [0, 100]));
  });

  for (const change of ['bounds', 'units'] as const) {
    it(`UIC-SPLIT-VIEW-2.4 UIC-SPLIT-VIEW-2.6 discards reopening history when ${change} change`, () => {
      const handleRef = createRef<SplitViewHandle>();
      const onSizesChangeEnd = vi.fn();
      const view = (changed: boolean) =>
        reopenable(['a', 'b'], {
          panes: ['a', 'b'].map((id) => ({
            id,
            isCollapsible: true,
            maxSize: 100,
            minSize: changed && change === 'bounds' ? 25 : 10,
            unit: changed && change === 'units' ? 'pixel' : 'percent',
          })),
          defaultSizes: [40, 60],
          handleRef,
          onSizesChangeEnd,
        });
      const { rerender } = render(view(false));
      act(() => requireDefined(handleRef.current).collapse('a'));
      rerender(view(true));
      expect(document.getElementById('a')).toHaveAttribute('data-collapsed', 'true');
      act(() => requireDefined(handleRef.current).expand('a'));
      expect(onSizesChangeEnd).toHaveBeenLastCalledWith(change === 'bounds' ? [25, 75] : [10, 100]);
    });
  }
});

const pane = () => requireDefined(document.getElementById('right'));

const view = (withSide: boolean) => (
  <SplitView
    panes={[
      ...(withSide ? [{ id: 'side', unit: 'pixel' as const, minSize: 120 }] : []),
      { id: 'list', minSize: 20 },
      { id: 'detail' },
    ]}
  >
    {[
      ...(withSide ? [<p key="side">Filters</p>] : []),
      <input key="list" aria-label="List filter" />,
      <p key="detail">Details</p>,
    ]}
  </SplitView>
);

describe('SplitView panes', () => {
  it("UIC-SPLIT-VIEW-2.1 keeps a pane's content, focus and size when a pane is inserted before it", async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(view(false));
    screen.getByRole('separator').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    const listPane = () =>
      requireDefined(container.querySelector<HTMLElement>('.ui-split-view__pane#list'));
    const size = listPane().style.flexBasis;
    expect(size).toBe('51%');
    const input = screen.getByRole('textbox', { name: 'List filter' });
    input.focus();
    rerender(view(true));
    expect(screen.getByRole('textbox', { name: 'List filter' })).toBe(input);
    expect(input).toHaveFocus();
    // The same share, now of the space the pixel pane leaves.
    expect(listPane().style.flexBasis).toBe('calc(0.51 * (100% - 120px))');
    rerender(view(false));
    expect(screen.getByRole('textbox', { name: 'List filter' })).toBe(input);
    expect(listPane().style.flexBasis).toBe(size);
  });

  it('UIC-SPLIT-VIEW-2.1 UIC-SPLIT-VIEW-2.2 lays out three panes with a separator between each pair', async () => {
    const user = userEvent.setup();
    const { container } = render(
      threePanes({ separatorLabel: (index: number) => `Resize ${fruit[index]}` }),
    );
    const root = requireDefined(container.firstElementChild);
    expect(Array.from(root.children, (child) => child.getAttribute('role') ?? child.id)).toEqual([
      'a',
      'separator',
      'b',
      'separator',
      'c',
    ]);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => requireDefined(document.getElementById(id)));
    expect(a).toHaveAttribute('data-pane', 'first');
    expect(b).toHaveAttribute('data-pane', 'second');
    expect(c).not.toHaveAttribute('data-pane');
    expect(c).toHaveAttribute('data-flexible', 'true');
    expect(a).not.toHaveAttribute('data-flexible');
    expect(requireDefined(a).style.flexBasis).toBe('20%');
    expect(requireDefined(b).style.flexBasis).toBe('30%');
    expect(requireDefined(c).style.flexBasis).toBe('');
    const first = screen.getByRole('separator', { name: 'Resize Apples' });
    const second = screen.getByRole('separator', { name: 'Resize Bananas' });
    expect(first).toHaveAttribute('aria-controls', 'a b');
    expect(second).toHaveAttribute('aria-controls', 'b c');
    expect(second).toHaveAttribute('aria-valuenow', '30');
    expect(second).toHaveAttribute('aria-valuemax', '70');
    expectHooksMatchSpec(container, 'SPLIT-VIEW', { slots: ['pane', 'grip'] });

    second.focus();
    await user.keyboard('{End}');
    expect(requireDefined(b).style.flexBasis).toBe('70%');
    expect(requireDefined(a).style.flexBasis).toBe('20%');
    expect(first).toHaveAttribute('aria-valuemax', '80');
  });

  it('UIC-SPLIT-VIEW-2.3 controls every pane size and reports the sizes', async () => {
    const user = userEvent.setup();
    const onSizesChangeEnd = vi.fn();
    function Controlled() {
      const [sizes, setSizes] = useState<readonly number[]>([20, 30, 50]);
      return threePanes({ sizes, onSizesChange: setSizes, onSizesChangeEnd });
    }
    render(<Controlled />);
    const separator = requireDefined(screen.getAllByRole('separator')[0]);
    separator.focus();
    await user.keyboard('{ArrowRight}');
    expect(onSizesChangeEnd).toHaveBeenLastCalledWith([25, 25, 50]);
    expect(separator).toHaveAttribute('aria-valuenow', '25');
    expect(requireDefined(document.getElementById('b')).style.flexBasis).toBe('25%');
  });

  it('UIC-SPLIT-VIEW-2.4 saves the sizes of three panes by ID and ignores ones that do not fit', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ trio: stored(['a', 'b', 'c'], [40, 20, 40]) });
    const { unmount } = render(
      <UiProvider storage={storage}>{threePanes({ persistKey: 'trio' })}</UiProvider>,
    );
    expect(screen.getAllByRole('separator')[0]).toHaveAttribute('aria-valuenow', '40');
    requireDefined(screen.getAllByRole('separator')[1]).focus();
    await user.keyboard('{ArrowRight}');
    expect(storage.getItem('trio')).toBe(stored(['a', 'b', 'c'], [40, 25, 35]));
    unmount();
    storage.setItem('trio', '[40,20,40]');
    render(<UiProvider storage={storage}>{threePanes({ persistKey: 'trio' })}</UiProvider>);
    expect(screen.getAllByRole('separator')[0]).toHaveAttribute('aria-valuenow', '20');
  });

  it('UIC-SPLIT-VIEW-2.5 keeps a pixel pane in pixels and drags it pixel for pixel', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <SplitView
        panes={[{ id: 'rail', unit: 'pixel', minSize: 100, maxSize: 400 }, { id: 'main' }]}
        defaultSizes={[240]}
      >
        {[<p key="a">Tools</p>, <p key="b">Canvas</p>]}
      </SplitView>,
    );
    const rail = requireDefined(document.getElementById('rail'));
    const main = requireDefined(document.getElementById('main'));
    expect(rail.style.flexBasis).toBe('240px');
    expect(main).toHaveAttribute('data-flexible', 'true');
    const { handle } = prepareDrag(container);
    expect(handle).toHaveAttribute('aria-valuenow', '240');
    expect(handle).toHaveAttribute('aria-valuemin', '100');
    pointer('pointerDown', handle, { clientX: 240 });
    pointer('pointerMove', handle, { clientX: 300 });
    pointer('pointerUp', handle, { clientX: 300 });
    expect(rail.style.flexBasis).toBe('300px');
    handle.focus();
    await user.keyboard('{ArrowLeft}');
    expect(handle).toHaveAttribute('aria-valuenow', '295');

    render(
      <SplitView
        panes={[{ id: 'list' }, { id: 'aside', unit: 'pixel', minSize: 120 }]}
        defaultSizes={[100, 200]}
      >
        {[<p key="a">List</p>, <p key="b">Aside</p>]}
      </SplitView>,
    );
    const list = requireDefined(document.getElementById('list'));
    expect(list).toHaveAttribute('data-flexible', 'true');
    expect(requireDefined(document.getElementById('aside')).style.flexBasis).toBe('200px');
    const trailing = requireDefined(screen.getAllByRole('separator')[1]);
    expect(trailing).toHaveAttribute('aria-valuenow', '200');
    trailing.focus();
    await user.keyboard('{ArrowRight}');
    expect(trailing).toHaveAttribute('aria-valuenow', '195');
  });

  it('UIC-SPLIT-VIEW-2.5 UIC-SPLIT-VIEW-2.7 keeps every pane of an all-pixel split at its size', async () => {
    const user = userEvent.setup();
    const handle = createRef<SplitViewHandle>();
    const tools: SplitViewPane[] = [
      { id: 'left', unit: 'pixel', minSize: 50, maxSize: 250 },
      { id: 'right', unit: 'pixel', minSize: 50, maxSize: 250, isCollapsible: true },
    ];
    const { rerender } = render(
      <SplitView panes={tools} sizes={[100, 400]} handleRef={handle}>
        {[<p key="a">Tools</p>, <p key="b">Layers</p>]}
      </SplitView>,
    );
    const left = requireDefined(document.getElementById('left'));
    const right = requireDefined(document.getElementById('right'));
    expect(left.style.flexBasis).toBe('100px');
    expect(right.style.flexBasis).toBe('250px');
    expect(left).not.toHaveAttribute('data-flexible');
    expect(right).not.toHaveAttribute('data-flexible');

    const onSizesChangeEnd = vi.fn();
    rerender(
      <SplitView
        panes={tools}
        defaultSizes={[100, 200]}
        handleRef={handle}
        onSizesChangeEnd={onSizesChangeEnd}
        key="uncontrolled"
      >
        {[<p key="a">Tools</p>, <p key="b">Layers</p>]}
      </SplitView>,
    );
    expect(pane().style.flexBasis).toBe('200px');
    screen.getByRole('separator').focus();
    await user.keyboard('{Enter}');
    expect(pane().style.flexBasis).toBe('0px');
    expect(pane()).toHaveAttribute('data-collapsed', 'true');
    act(() => handle.current?.expand('right'));
    expect(pane().style.flexBasis).toBe('200px');
    expect(onSizesChangeEnd.mock.calls).toEqual([[[100, 0]], [[100, 200]]]);
  });

  it('UIC-SPLIT-VIEW-2.6 collapses a pane by drag, Enter and Home and reports it', async () => {
    const user = userEvent.setup();
    const onCollapse = vi.fn();
    const onExpand = vi.fn();
    const { container } = render(
      <SplitView
        panes={[{ id: 'list' }, { id: 'detail', isCollapsible: true, minSize: 20 }]}
        defaultSizes={[60, 40]}
        onCollapse={onCollapse}
        onExpand={onExpand}
      >
        {[
          <p key="a">List</p>,
          <button type="button" key="b">
            Detail
          </button>,
        ]}
      </SplitView>,
    );
    const detail = requireDefined(document.getElementById('detail'));
    const { handle } = prepareDrag(container);
    expect(handle).toHaveAttribute('aria-valuemax', '100');
    pointer('pointerDown', handle, { clientX: 600 });
    pointer('pointerMove', handle, { clientX: 880 });
    expect(handle).toHaveAttribute('aria-valuenow', '80');
    expect(detail).not.toHaveAttribute('data-collapsed');
    pointer('pointerMove', handle, { clientX: 920 });
    expect(handle).toHaveAttribute('aria-valuenow', '100');
    expect(detail).toHaveAttribute('data-collapsed', 'true');
    expect(detail).toHaveAttribute('inert');
    expect(onCollapse).toHaveBeenLastCalledWith('detail');
    pointer('pointerUp', handle, { clientX: 920 });
    expectHooksMatchSpec(container, 'SPLIT-VIEW', { slots: ['pane', 'grip'] });

    handle.focus();
    await user.keyboard('{Enter}');
    expect(onExpand).toHaveBeenLastCalledWith('detail');
    expect(detail).not.toHaveAttribute('data-collapsed');
    expect(detail).not.toHaveAttribute('inert');
    expect(handle).toHaveAttribute('aria-valuenow', '80');
    await user.keyboard('{Enter}');
    expect(detail).toHaveAttribute('data-collapsed', 'true');
    expect(onCollapse).toHaveBeenCalledTimes(2);
    await user.keyboard('{Enter}');
    await user.keyboard('{End}');
    expect(detail).toHaveAttribute('data-collapsed', 'true');
    expect(onCollapse).toHaveBeenCalledTimes(3);
    await user.keyboard('{Home}');
    expect(handle).toHaveAttribute('aria-valuenow', '10');
    expect(onExpand).toHaveBeenCalledTimes(3);
  });

  it('UIC-SPLIT-VIEW-2.6 UIC-DIALOG-6.1 leaves Ctrl+Enter to the surface around', async () => {
    const user = userEvent.setup();
    const onCollapse = vi.fn();
    render(
      <SplitView
        panes={[{ id: 'list' }, { id: 'more', isCollapsible: true }]}
        onCollapse={onCollapse}
      >
        {[<p key="a">List</p>, <p key="b">More</p>]}
      </SplitView>,
    );
    act(() => screen.getByRole('separator').focus());
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onCollapse).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onCollapse).toHaveBeenCalledWith('more');
  });

  it('UIC-SPLIT-VIEW-2.6 pairs a collapse reported during an abandoned drag with an opening', () => {
    const onCollapse = vi.fn();
    const onExpand = vi.fn();
    const onSizesChangeCancel = vi.fn();
    const { container } = render(
      <SplitView
        panes={[{ id: 'list' }, { id: 'detail', isCollapsible: true, minSize: 20 }]}
        defaultSizes={[60, 40]}
        onCollapse={onCollapse}
        onExpand={onExpand}
        onSizesChangeCancel={onSizesChangeCancel}
      >
        {[<p key="a">List</p>, <p key="b">Detail</p>]}
      </SplitView>,
    );
    const detail = requireDefined(document.getElementById('detail'));
    const { handle } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 600 });
    pointer('pointerMove', handle, { clientX: 920 });
    expect(detail).toHaveAttribute('data-collapsed', 'true');
    expect(onCollapse).toHaveBeenCalledExactlyOnceWith('detail');
    pointer('pointerCancel', handle, { clientX: 920 });
    expect(detail).not.toHaveAttribute('data-collapsed');
    expect(handle).toHaveAttribute('aria-valuenow', '60');
    expect(onExpand).toHaveBeenCalledExactlyOnceWith('detail');
    expect(onSizesChangeCancel).toHaveBeenCalledOnce();
  });

  it('UIC-SPLIT-VIEW-2.3 reports nothing for a press that never moved', () => {
    const onSizesChange = vi.fn();
    const onSizesChangeEnd = vi.fn();
    const onSizesChangeCancel = vi.fn();
    const { container } = render(
      <SplitView
        panes={panes}
        defaultSizes={[60, 40]}
        onSizesChange={onSizesChange}
        onSizesChangeEnd={onSizesChangeEnd}
        onSizesChangeCancel={onSizesChangeCancel}
      >
        {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
      </SplitView>,
    );
    const { handle } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 600 });
    pointer('pointerUp', handle, { clientX: 600 });
    expect(handle).toHaveAttribute('aria-valuenow', '60');
    expect(onSizesChange).not.toHaveBeenCalled();
    expect(onSizesChangeEnd).not.toHaveBeenCalled();
    expect(onSizesChangeCancel).not.toHaveBeenCalled();
    pointer('pointerDown', handle, { clientX: 600 });
    pointer('pointerMove', handle, { clientX: 700 });
    pointer('pointerUp', handle, { clientX: 600 });
    expect(onSizesChange).toHaveBeenCalled();
    expect(onSizesChangeEnd).not.toHaveBeenCalled();
    expect(onSizesChangeCancel).toHaveBeenCalledOnce();
  });

  it('UIC-SPLIT-VIEW-2.3 reports an abandoned drag to a controlled split, which restores its sizes', () => {
    const onSizesChangeEnd = vi.fn();
    function Controlled() {
      const [sizes, setSizes] = useState<readonly number[]>([60, 40]);
      const [start] = useState(sizes);
      return (
        <SplitView
          panes={panes}
          sizes={sizes}
          onSizesChange={setSizes}
          onSizesChangeEnd={onSizesChangeEnd}
          onSizesChangeCancel={() => setSizes(start)}
        >
          {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
        </SplitView>
      );
    }
    const { container } = render(<Controlled />);
    const { handle } = prepareDrag(container);
    pointer('pointerDown', handle, { clientX: 600 });
    pointer('pointerMove', handle, { clientX: 700 });
    expect(handle).toHaveAttribute('aria-valuenow', '70');
    pointer('pointerCancel', handle, { clientX: 700 });
    expect(handle).toHaveAttribute('aria-valuenow', '60');
    expect(onSizesChangeEnd).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-2.6 keeps a collapsed pane with a size usable', async () => {
    const user = userEvent.setup();
    render(
      <SplitView
        panes={[{ id: 'rail', isCollapsible: true, collapsedSize: 5, minSize: 20 }, { id: 'main' }]}
        defaultSizes={[30, 70]}
      >
        {[<p key="a">Rail</p>, <p key="b">Main</p>]}
      </SplitView>,
    );
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('aria-valuemin', '5');
    separator.focus();
    await user.keyboard('{Home}');
    const rail = requireDefined(document.getElementById('rail'));
    expect(rail).toHaveAttribute('data-collapsed', 'true');
    expect(rail).not.toHaveAttribute('inert');
    expect(rail.style.flexBasis).toBe('5%');
  });

  it('UIC-SPLIT-VIEW-2.7 collapses, opens and resizes through the handle', () => {
    const handleRef = createRef<SplitViewHandle>();
    const onSizesChangeEnd = vi.fn();
    render(
      threePanes({
        panes: [{ id: 'a' }, { id: 'b', isCollapsible: true }, { id: 'c' }],
        handleRef,
        onSizesChangeEnd,
      }),
    );
    const [first, second] = screen.getAllByRole('separator');
    act(() => requireDefined(handleRef.current).collapse('b'));
    expect(document.getElementById('b')).toHaveAttribute('data-collapsed', 'true');
    expect(onSizesChangeEnd).toHaveBeenLastCalledWith([20, 0, 80]);
    act(() => requireDefined(handleRef.current).collapse('a'));
    act(() => requireDefined(handleRef.current).collapse('missing'));
    expect(onSizesChangeEnd).toHaveBeenCalledTimes(1);
    act(() => requireDefined(handleRef.current).expand('b'));
    expect(onSizesChangeEnd).toHaveBeenLastCalledWith([20, 30, 50]);
    act(() => requireDefined(handleRef.current).resize([50, 25, 25]));
    expect(first).toHaveAttribute('aria-valuenow', '50');
    expect(second).toHaveAttribute('aria-valuenow', '25');
  });
});

describe('ResizeHandle', () => {
  const handleProps = {
    value: 300,
    minValue: 120,
    maxValue: 640,
    'aria-label': 'Resize details',
  };

  it('UIC-SPLIT-VIEW-3.4 publishes the handle size, md by default, and the split passes its size on', () => {
    const { rerender } = render(<ResizeHandle orientation="vertical" {...handleProps} />);
    expect(screen.getByRole('separator')).toHaveAttribute('data-size', 'md');
    rerender(<ResizeHandle orientation="vertical" size="xs" {...handleProps} />);
    expect(screen.getByRole('separator')).toHaveAttribute('data-size', 'xs');
    rerender(resizable({ size: 'lg' }));
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('data-size', 'lg');
    expect(separator).toHaveAttribute('aria-valuenow', '30');
  });

  it('UIC-SPLIT-VIEW-3.4 reports no end for a press that never moves or a key at the limit', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const onChangeCancel = vi.fn();
    render(
      <ResizeHandle
        {...handleProps}
        orientation="vertical"
        value={handleProps.minValue}
        onChange={onChange}
        onChangeEnd={onChangeEnd}
        onChangeCancel={onChangeCancel}
      />,
    );
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    Object.assign(handle, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    pointer('pointerDown', handle, { clientX: 100 });
    pointer('pointerUp', handle, { clientX: 100 });
    expect(onChangeEnd).not.toHaveBeenCalled();
    expect(onChangeCancel).toHaveBeenCalledOnce();
    expect(handle).not.toHaveAttribute('data-resizing');
    handle.focus();
    await user.keyboard('{Home}{ArrowLeft}');
    expect(onChange).not.toHaveBeenCalled();
    expect(onChangeEnd).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-3.4 abandons a drag when the handle unmounts and reports the cancel', () => {
    const onChangeCancel = vi.fn();
    const onResizingChange = vi.fn();
    const onChangeEnd = vi.fn();
    const { unmount } = render(
      <ResizeHandle
        {...handleProps}
        orientation="vertical"
        onChangeCancel={onChangeCancel}
        onResizingChange={onResizingChange}
        onChangeEnd={onChangeEnd}
      />,
    );
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    Object.assign(handle, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    pointer('pointerDown', handle, { clientX: 100 });
    unmount();
    expect(onResizingChange.mock.calls).toEqual([[true], [false]]);
    expect(onChangeCancel).toHaveBeenCalledOnce();
    expect(onChangeEnd).not.toHaveBeenCalled();
  });

  it.each([
    ['orientation', { orientation: 'horizontal' as const }],
    ['sized pane', { sizedPane: 'after' as const }],
  ])('UIC-SPLIT-VIEW-3.4 abandons a drag when its %s changes', (_, change) => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const onChangeCancel = vi.fn();
    const props = { ...handleProps, onChange, onChangeEnd, onChangeCancel };
    const { rerender } = render(<ResizeHandle {...props} orientation="vertical" />);
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    Object.assign(handle, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    pointer('pointerDown', handle, { clientX: 100, clientY: 400 });
    rerender(<ResizeHandle {...props} orientation="vertical" {...change} />);
    expect(onChangeCancel).toHaveBeenCalledOnce();
    expect(handle).not.toHaveAttribute('data-resizing');
    pointer('pointerMove', handle, { clientX: 140, clientY: 300 });
    pointer('pointerUp', handle, { clientX: 140, clientY: 300 });
    expect(onChange).not.toHaveBeenCalled();
    expect(onChangeEnd).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-3.4 abandons a drag when the writing direction changes', () => {
    const onChangeEnd = vi.fn();
    const onChangeCancel = vi.fn();
    const handle = (locale: string) => (
      <UiProvider locale={locale}>
        <ResizeHandle
          {...handleProps}
          orientation="vertical"
          onChangeEnd={onChangeEnd}
          onChangeCancel={onChangeCancel}
        />
      </UiProvider>
    );
    const { rerender } = render(handle('en-US'));
    const separator = screen.getByRole('separator', { name: 'Resize details' });
    Object.assign(separator, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    pointer('pointerDown', separator, { clientX: 100 });
    rerender(handle('he-IL'));
    expect(onChangeCancel).toHaveBeenCalledOnce();
    pointer('pointerUp', separator, { clientX: 140 });
    expect(onChangeEnd).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-3.1 is a focusable separator across the split reporting its rounded value and bounds', () => {
    const { container, rerender } = render(resizable({ defaultSizes: [33.4, 66.6] }));
    const separator = screen.getByRole('separator');
    expect(separator).toHaveAttribute('tabindex', '0');
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    expect(separator).toHaveAttribute('data-orientation', 'vertical');
    expect(separator).toHaveAttribute('aria-valuenow', '33');
    expect(separator.querySelector('.ui-resize-handle__grip')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    rerender(resizable({ orientation: 'vertical' }));
    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'horizontal');
    expect(container.firstElementChild).toHaveAttribute('data-orientation', 'vertical');
    expectHooksMatchSpec(container, 'SPLIT-VIEW');
  });

  it('UIC-SPLIT-VIEW-3.2 steps 5 % with arrows, 1 % with Shift and jumps with Home and End', async () => {
    const user = userEvent.setup();
    const onSizesChange = vi.fn();
    render(resizable({ onSizesChange }));
    const separator = screen.getByRole('separator');
    separator.focus();
    await user.keyboard('{ArrowRight}');
    expect(separator).toHaveAttribute('aria-valuenow', '35');
    expect(onSizesChange).toHaveBeenLastCalledWith([35, 65]);
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(separator).toHaveAttribute('aria-valuenow', '34');
    await user.keyboard('{ArrowUp}{ArrowDown}{Enter}');
    expect(separator).toHaveAttribute('aria-valuenow', '34');
    await user.keyboard('{Home}');
    expect(separator).toHaveAttribute('aria-valuenow', '10');
    await user.keyboard('{ArrowLeft}');
    expect(separator).toHaveAttribute('aria-valuenow', '10');
    await user.keyboard('{End}');
    expect(separator).toHaveAttribute('aria-valuenow', '80');
    // Alt, Control and Meta chords are the browser's and the system's.
    await user.keyboard(
      '{Alt>}{ArrowLeft}{/Alt}{Control>}{Home}{/Control}{Meta>}{ArrowLeft}{/Meta}',
    );
    expect(separator).toHaveAttribute('aria-valuenow', '80');
  });

  it('UIC-SPLIT-VIEW-3.2 reverses horizontal arrows right to left and for a pane after the separator', async () => {
    const user = userEvent.setup();
    render(<UiProvider locale="he-IL">{resizable()}</UiProvider>);
    const separator = screen.getByRole('separator');
    separator.focus();
    await user.keyboard('{ArrowLeft}');
    expect(separator).toHaveAttribute('aria-valuenow', '35');

    const pixels = {
      orientation: 'horizontal' as const,
      value: 300,
      minValue: 120,
      maxValue: 640,
      extent: 800,
    };
    expect([RESIZE_KEYBOARD_STEP, RESIZE_KEYBOARD_FINE_STEP]).toEqual([5, 1]);
    expect(resolveResizeKeyboardValue({ key: 'ArrowDown', shiftKey: false }, pixels)).toBe(340);
    expect(resolveResizeKeyboardValue({ key: 'ArrowUp', shiftKey: true }, pixels)).toBe(292);
    expect(resolveResizeKeyboardValue({ key: 'Home', shiftKey: false }, pixels)).toBe(120);
    expect(resolveResizeKeyboardValue({ key: 'End', shiftKey: false }, pixels)).toBe(640);
    expect(
      resolveResizeKeyboardValue({ key: 'ArrowDown', shiftKey: false }, { ...pixels, value: 630 }),
    ).toBe(640);
    expect(resolveResizeKeyboardValue({ key: 'ArrowRight', shiftKey: false }, pixels)).toBeNull();
    expect(resolveResizeKeyboardValue({ key: 'Enter', shiftKey: false }, pixels)).toBeNull();
    expect(
      resolveResizeKeyboardValue(
        { key: 'ArrowDown', shiftKey: false },
        { ...pixels, sizedPane: 'after' },
      ),
    ).toBe(260);
    const percent = {
      orientation: 'vertical' as const,
      value: 30,
      minValue: 10,
      maxValue: 80,
      extent: 100,
    };
    expect(resolveResizeKeyboardValue({ key: 'ArrowRight', shiftKey: false }, percent)).toBe(35);
    expect(
      resolveResizeKeyboardValue(
        { key: 'ArrowRight', shiftKey: false },
        { ...percent, direction: 'rtl' },
      ),
    ).toBe(25);
    expect(resolveResizeKeyboardValue({ key: 'ArrowDown', shiftKey: false }, percent)).toBeNull();
  });

  it('UIC-SPLIT-VIEW-3.3 drags with pointer capture, shields the viewport, ends on release and abandons on cancel', async () => {
    const user = userEvent.setup();
    const onSizesChange = vi.fn();
    const onSizesChangeEnd = vi.fn();
    const { container } = render(resizable({ onSizesChange, onSizesChangeEnd }));
    const { root, handle, capture } = prepareDrag(container);

    pointer('pointerDown', handle, { clientX: 100, button: 2 });
    expect(capture.id).toBeNull();
    pointer('pointerDown', handle, { clientX: 100 });
    expect(capture.id).toBe(7);
    expect(handle).toHaveAttribute('data-resizing', 'true');
    expect(root).toHaveAttribute('data-resizing', 'true');
    const shield = requireDefined(document.querySelector<HTMLElement>('.ui-resize-handle__shield'));
    // Portaled on the top layer, outside any ancestor that could confine a fixed cover.
    expect(container.contains(shield)).toBe(false);
    expect(shield.closest('.ui-portal')).toHaveAttribute('data-layer', 'toast');
    expect(shield).toHaveAttribute('data-orientation', 'vertical');
    expect(shield).toHaveAttribute('aria-hidden', 'true');
    expect(shield.style.position).toBe('fixed');
    expectHooksMatchSpec(document.body, 'SPLIT-VIEW', { slots: 'all' });

    pointer('pointerMove', handle, { clientX: 300, pointerId: 8 });
    expect(handle).toHaveAttribute('aria-valuenow', '30');
    pointer('pointerMove', handle, { clientX: 300 });
    expect(handle).toHaveAttribute('aria-valuenow', '50');
    expect(onSizesChange).toHaveBeenLastCalledWith([50, 50]);
    expect(
      requireDefined(container.querySelector<HTMLElement>('[data-pane="first"]')).style.flexBasis,
    ).toBe('50%');
    pointer('pointerMove', handle, { clientX: 900 });
    expect(handle).toHaveAttribute('aria-valuenow', '80');

    pointer('pointerCancel', handle, { clientX: 900 });
    expect(capture.id).toBeNull();
    expect(handle).not.toHaveAttribute('data-resizing');
    expect(root).not.toHaveAttribute('data-resizing');
    expect(document.querySelector('.ui-resize-handle__shield')).toBeNull();
    // A cancelled gesture is abandoned: no end, and the split returns to its committed size.
    expect(onSizesChangeEnd).not.toHaveBeenCalled();
    expect(handle).toHaveAttribute('aria-valuenow', '30');

    pointer('pointerDown', handle, { clientX: 800 });
    pointer('pointerUp', handle, { clientX: 700 });
    expect(handle).toHaveAttribute('aria-valuenow', '20');
    expect(onSizesChangeEnd).toHaveBeenLastCalledWith([20, 80]);
    expect(document.querySelector('.ui-resize-handle__shield')).toBeNull();

    pointer('pointerDown', handle, { clientX: 700 });
    fireEvent.lostPointerCapture(handle, { pointerId: 7 });
    expect(handle).not.toHaveAttribute('data-resizing');

    handle.focus();
    await user.keyboard('{ArrowLeft}');
    expect(handle).not.toHaveAttribute('data-resizing');
    expect(document.querySelector('.ui-resize-handle__shield')).toBeNull();
  });

  it('UIC-SPLIT-VIEW-3.3 resizes a stacked split along the vertical axis', () => {
    const { container } = render(resizable({ orientation: 'vertical' }));
    const { handle } = prepareDrag(container, { width: 1000, height: 400 });
    pointer('pointerDown', handle, { clientX: 0, clientY: 120 });
    pointer('pointerMove', handle, { clientX: 500, clientY: 160 });
    expect(handle).toHaveAttribute('aria-valuenow', '40');
  });

  it('UIC-SPLIT-VIEW-3.3 UIC-SPLIT-VIEW-3.4 clears capture and the resize shield when disabled during a drag', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const onResizingChange = vi.fn();
    const props = {
      orientation: 'horizontal' as const,
      value: 300,
      minValue: 120,
      maxValue: 640,
      'aria-label': 'Resize details',
      onChange,
      onChangeEnd,
      onResizingChange,
    };
    const { rerender } = render(<ResizeHandle {...props} />);
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    const release = vi.fn();
    Object.assign(handle, {
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => true,
      releasePointerCapture: release,
    });
    await user.pointer([
      { keys: '[MouseLeft>]', target: handle, coords: { clientY: 100 } },
      { coords: { clientY: 130 } },
    ]);
    expect(onChange).toHaveBeenLastCalledWith(330);
    expect(document.querySelector('.ui-resize-handle__shield')).not.toBeNull();
    rerender(<ResizeHandle {...props} isDisabled />);
    expect(release).toHaveBeenCalledTimes(1);
    expect(handle).not.toHaveAttribute('data-resizing');
    expect(document.querySelector('.ui-resize-handle__shield')).toBeNull();
    expect(onResizingChange.mock.calls).toEqual([[true], [false]]);
    onChange.mockClear();
    rerender(<ResizeHandle {...props} />);
    await user.pointer([{ coords: { clientY: 160 } }, { keys: '[/MouseLeft]' }]);
    expect(onChange).not.toHaveBeenCalled();
    expect(onChangeEnd).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-3.5 passes pointer and key events to the caller while disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onKeyDown = vi.fn();
    const onPointerDown = vi.fn();
    render(
      <ResizeHandle
        orientation="vertical"
        value={50}
        minValue={10}
        maxValue={90}
        isDisabled
        aria-label="Resize list"
        tabIndex={-1}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
      />,
    );
    const handle = screen.getByRole('separator', { name: 'Resize list' });
    act(() => handle.focus());
    expect(handle).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    pointer('pointerDown', handle, { clientX: 100 });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-SPLIT-VIEW-3.4 works alone in pixels and ignores input while disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const onResizingChange = vi.fn();
    function Standalone({ isDisabled = false }: { isDisabled?: boolean }) {
      const [height, setHeight] = useState(300);
      return (
        <ResizeHandle
          orientation="horizontal"
          value={height}
          minValue={120}
          maxValue={640}
          extent={800}
          sizedPane="after"
          isDisabled={isDisabled}
          aria-label="Resize details"
          onChange={(next) => {
            onChange(next);
            setHeight(next);
          }}
          onChangeEnd={onChangeEnd}
          onResizingChange={onResizingChange}
        />
      );
    }
    const { container, rerender } = render(<Standalone />);
    const handle = screen.getByRole('separator', { name: 'Resize details' });
    handle.focus();
    await user.keyboard('{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith(340);
    expect(onChangeEnd).toHaveBeenLastCalledWith(340);
    pointer('pointerDown', handle, { clientY: 500 });
    expect(onResizingChange).toHaveBeenLastCalledWith(true);
    pointer('pointerMove', handle, { clientY: 450 });
    expect(handle).toHaveAttribute('aria-valuenow', '390');
    pointer('pointerUp', handle, { clientY: 450 });
    expect(onResizingChange).toHaveBeenLastCalledWith(false);
    expect(onChangeEnd).toHaveBeenLastCalledWith(390);

    rerender(<Standalone isDisabled />);
    expect(handle).not.toHaveAttribute('tabindex');
    expect(handle).toHaveAttribute('aria-disabled', 'true');
    expect(handle).toHaveAttribute('data-disabled', 'true');
    onChange.mockClear();
    act(() => handle.focus());
    expect(handle).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    pointer('pointerDown', handle, { clientY: 500 });
    pointer('pointerMove', handle, { clientY: 100 });
    expect(onChange).not.toHaveBeenCalled();
    expect(handle).not.toHaveAttribute('data-resizing');
    expectHooksMatchSpec(container, 'SPLIT-VIEW');
  });

  it('UIC-SPLIT-VIEW-3.5 appends caller classes and forwards refs and data attributes', () => {
    const handleRef = createRef<HTMLDivElement>();
    const root = expectRootProps(
      (props) => (
        <>
          <SplitView {...props} panes={panes} data-orientation="sideways">
            {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
          </SplitView>
          <ResizeHandle
            ref={handleRef}
            orientation="vertical"
            value={5}
            minValue={0}
            maxValue={10}
            className="handle"
            data-testid="handle"
            aria-label="Resize"
          />
        </>
      ),
      'ui-split-view',
      'SPLIT-VIEW',
    );
    expect(root).toHaveAttribute('data-orientation', 'horizontal');
    expect(handleRef.current).toHaveClass('ui-resize-handle', 'handle');
    expect(handleRef.current).toHaveAttribute('data-testid', 'handle');
  });
});

it('UIC-SPLIT-VIEW-2.5 UIC-SPLIT-VIEW-3.1 UIC-SPLIT-VIEW-3.2 leaves a pixel pane alone on End until the split is measured', async () => {
  const user = userEvent.setup();
  const storage = createMemoryStorage();
  const onSizesChange = vi.fn();
  const onSizesChangeEnd = vi.fn();
  render(
    <UiProvider storage={storage}>
      {resizable({
        panes: [{ id: 'list', unit: 'pixel' }, { id: 'detail' }],
        defaultSizes: [140, 100],
        persistKey: 'pair',
        onSizesChange,
        onSizesChangeEnd,
      })}
    </UiProvider>,
  );
  const handle = screen.getByRole('separator');
  handle.focus();
  expect(handle).not.toHaveAttribute('aria-valuemax');
  await user.keyboard('{End}');
  expect(handle).toHaveAttribute('aria-valuenow', '140');
  expect(onSizesChange).not.toHaveBeenCalled();
  expect(onSizesChangeEnd).not.toHaveBeenCalled();
  expect(storage.getItem('pair')).toBeNull();
});

it('UIC-SPLIT-VIEW-2.5 keeps an explicit pixel maximum until the split is measured', async () => {
  const user = userEvent.setup();
  render(
    resizable({
      panes: [{ id: 'list', unit: 'pixel', maxSize: 240 }, { id: 'detail' }],
      defaultSizes: [140, 100],
    }),
  );
  const handle = screen.getByRole('separator');
  handle.focus();
  expect(handle).toHaveAttribute('aria-valuemax', '240');
  await user.keyboard('{End}');
  expect(handle).toHaveAttribute('aria-valuenow', '240');
});
