import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { resizeEntry, ResizeObserverStub } from '../../../test/observers.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type ResizableSplitViewProps, SplitView } from './index.js';

function observeParent() {
  const targets = new Map<Element, ResizeObserverStub>();
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserverStub {
      override observe(element: Element) {
        targets.set(element, this);
      }
    },
  );
  return async (parent: Element, width: number, height = 400) => {
    const observer = requireDefined(targets.get(parent));
    await act(async () => {
      observer.callback([resizeEntry(parent, { width, height })], observer);
      await new Promise(requestAnimationFrame);
    });
  };
}

function responsive(options: Partial<ResizableSplitViewProps> = {}) {
  return (
    <SplitView
      getOrientation={({ width, height }) => (width < height ? 'vertical' : 'horizontal')}
      panes={[{ id: 'list', minSize: 20, maxSize: 60, isCollapsible: true }, { id: 'detail' }]}
      defaultSizes={[30, 70]}
      {...options}
    >
      {[<p key="a">Apples</p>, <input key="b" aria-label="Note" />]}
    </SplitView>
  );
}

it('UIC-SPLIT-VIEW-1.3 swaps the track axis and keeps the focused child and caller ref', async () => {
  const resize = observeParent();
  const ref = createRef<HTMLDivElement>();
  const fixed = (pane: 'first' | 'second') => (
    <SplitView
      ref={ref}
      orientation="vertical"
      getOrientation={({ width }) => (width >= 500 ? 'horizontal' : 'vertical')}
      fixedPane={{ pane, size: 140 }}
    >
      <input aria-label="Name" />
      <p>Preview</p>
    </SplitView>
  );
  const { container, rerender } = render(fixed('first'));
  const root = requireDefined(ref.current);
  expect(root).toHaveAttribute('data-orientation', 'vertical');
  expect(root).toHaveAttribute('data-ratio', 'fixed-first');
  expect(root.style.gridTemplateRows).toBe('minmax(0, 140px) minmax(0, 1fr)');
  const field = screen.getByRole('textbox');
  field.focus();
  await resize(container, 500);
  expect(root.style.gridTemplateRows).toBe('');
  expect(root.style.gridTemplateColumns).toBe('minmax(0, 140px) minmax(0, 1fr)');
  rerender(fixed('second'));
  expect(root).toHaveAttribute('data-ratio', 'fixed-second');
  expect(root.style.gridTemplateColumns).toBe('minmax(0, 1fr) minmax(0, 140px)');
  expect(ref.current).toBe(root);
  expect(field).toHaveFocus();
  expectHooksMatchSpec(container, 'SPLIT-VIEW');
});

it('UIC-SPLIT-VIEW-2.8 restores bounded sizes independently by axis, including after remount', async () => {
  const resize = observeParent();
  const user = userEvent.setup();
  const storage = createMemoryStorage();
  const split = <UiProvider storage={storage}>{responsive({ persistKey: 'fruit' })}</UiProvider>;
  const { container, unmount } = render(split);
  const bar = screen.getByRole('separator');
  bar.focus();
  await user.keyboard('{End}');
  expect(bar).toHaveAttribute('aria-valuenow', '60');
  await resize(container, 300);
  expect(bar).toHaveAttribute('aria-orientation', 'horizontal');
  expect(bar).toHaveAttribute('aria-valuenow', '30');
  expect(bar).toHaveFocus();
  await user.keyboard('{ArrowRight}{ArrowDown}');
  expect(bar).toHaveAttribute('aria-valuenow', '35');
  expect(storage.getItem('fruit')).toBeNull();
  unmount();
  const { container: remounted } = render(split);
  const restored = screen.getByRole('separator');
  expect(restored).toHaveAttribute('aria-valuenow', '60');
  await resize(remounted, 300);
  expect(restored).toHaveAttribute('aria-valuenow', '35');
});

it('UIC-SPLIT-VIEW-2.8 remembers each collapsed pane’s reopening size without persistence', async () => {
  const user = userEvent.setup();
  const resize = observeParent();
  const { container } = render(responsive());
  const bar = screen.getByRole('separator');
  bar.focus();
  await user.keyboard('{ArrowRight}{Enter}');
  expect(bar).toHaveAttribute('aria-valuenow', '0');
  await resize(container, 300);
  await user.keyboard('{ArrowUp}{Enter}');
  await resize(container, 600);
  await user.keyboard('{Enter}');
  expect(bar).toHaveAttribute('aria-valuenow', '35');
  await resize(container, 300);
  await user.keyboard('{Enter}');
  expect(bar).toHaveAttribute('aria-valuenow', '25');
});

it('UIC-SPLIT-VIEW-2.8 leaves controlled sizes in charge when the parent changes height', async () => {
  const user = userEvent.setup();
  const resize = observeParent();
  const storage = createMemoryStorage();
  const onSizesChange = vi.fn();
  const { container } = render(
    <UiProvider storage={storage}>
      {responsive({ sizes: [50, 50], persistKey: 'fruit', onSizesChange })}
    </UiProvider>,
  );
  const bar = screen.getByRole('separator');
  bar.focus();
  await resize(container, 600, 720);
  expect(onSizesChange).not.toHaveBeenCalled();
  await user.keyboard('{ArrowUp}');
  expect(onSizesChange).toHaveBeenCalledExactlyOnceWith([45, 55]);
  expect(bar).toHaveAttribute('aria-valuenow', '50');
  expect(storage.getItem('fruit:vertical')).toBeNull();
});

it.each([true, false])(
  'UIC-SPLIT-VIEW-2.8 reconciles an interrupted collapse with the new axis (collapsed: %s)',
  async (collapsed) => {
    const user = userEvent.setup();
    const resize = observeParent();
    const vertical = JSON.stringify({
      ids: ['list', 'detail'],
      sizes: collapsed ? [0, 100] : [40, 60],
    });
    const storage = createMemoryStorage({ 'pair:vertical': vertical });
    const onCollapse = vi.fn();
    const onExpand = vi.fn();
    const onSizesChangeCancel = vi.fn();
    const onSizesChangeEnd = vi.fn();
    const { container } = render(
      <UiProvider storage={storage}>
        {responsive({
          persistKey: 'pair',
          onCollapse,
          onExpand,
          onSizesChangeCancel,
          onSizesChangeEnd,
        })}
      </UiProvider>,
    );
    const bar = screen.getByRole('separator');
    const root = requireDefined(bar.parentElement);
    Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1000 });
    await user.pointer({ keys: '[MouseLeft>]', target: bar, coords: { clientX: 300 } });
    await user.pointer({ target: bar, coords: { clientX: 0 } });
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    await resize(container, 300);
    expect(bar).toHaveAttribute('aria-valuenow', collapsed ? '0' : '40');
    await user.pointer({ keys: '[/MouseLeft]', target: bar, coords: { clientX: 0 } });
    await resize(container, 600);
    expect(bar).toHaveAttribute('aria-valuenow', '30');
    expect(onCollapse).toHaveBeenCalledExactlyOnceWith('list');
    expect(onExpand.mock.calls).toEqual(collapsed ? [] : [['list']]);
    expect(onSizesChangeCancel).toHaveBeenCalledTimes(1);
    expect(onSizesChangeEnd).not.toHaveBeenCalled();
    expect(storage.getItem('pair:horizontal')).toBeNull();
    expect(storage.getItem('pair:vertical')).toBe(vertical);
  },
);
