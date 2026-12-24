import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { listSplitTabsGroups, SplitTabs, type SplitTabsNode } from './split-tabs.js';

const twoViews: SplitTabsNode = {
  type: 'split',
  id: 'root',
  orientation: 'horizontal',
  children: [
    { type: 'group', id: 'a', tabs: ['north', 'south'], selectedKey: 'south' },
    { type: 'group', id: 'b', tabs: ['east'] },
  ],
};

const title = (key: Key) => String(key)[0]?.toUpperCase() + String(key).slice(1);

/** A controlled surface that applies every layout, also reporting it to `onChange`. */
function Surface({
  initial = twoViews,
  onChange,
  onRemove,
}: {
  initial?: SplitTabsNode;
  onChange?: (layout: SplitTabsNode) => void;
  onRemove?: (keys: readonly Key[]) => void;
}) {
  const [layout, setLayout] = useState(initial);
  return (
    <SplitTabs
      aria-label="Places"
      layout={layout}
      onLayoutChange={(next) => {
        onChange?.(next);
        setLayout(next);
      }}
      renderTab={title}
      renderPanel={(key) => <p>About {title(key)}</p>}
      onRemove={onRemove}
      emptyState="Nothing open"
    />
  );
}

const tabsOf = (layout: SplitTabsNode | undefined) =>
  layout ? listSplitTabsGroups(layout).map((group) => group.tabs.join(' ')) : [];

/** A data transfer that keeps what a drag writes, as jsdom has none. */
function createDataTransfer() {
  const data = new Map<string, string>();
  return {
    items: {
      add: (value: string, type: string) => data.set(type, value),
      *[Symbol.iterator]() {
        for (const type of data.keys()) yield { kind: 'string', type };
      },
    },
    get types() {
      return [...data.keys()];
    },
    getData: (type: string) => data.get(type) ?? '',
    clearData: () => data.clear(),
    effectAllowed: 'all',
    dropEffect: 'none',
  };
}

type DragType = 'dragStart' | 'dragEnter' | 'dragOver' | 'drop' | 'dragEnd';

function drag(type: DragType, target: Element, at: { transfer: object; x?: number; y?: number }) {
  const event = createEvent[type](target);
  Object.defineProperty(event, 'dataTransfer', { value: at.transfer });
  Object.defineProperty(event, 'clientX', { value: at.x ?? 0 });
  Object.defineProperty(event, 'clientY', { value: at.y ?? 10 });
  fireEvent(target, event);
}

/** Lays the element out at `left`, `top`, `width` by `height` pixels. */
function place(
  element: Element,
  box: { left: number; top?: number; width: number; height: number },
) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(box.left, box.top ?? 0, box.width, box.height),
  );
}

/** Starts dragging `source` and lets the drag begin. */
async function startDrag(source: Element) {
  const transfer = createDataTransfer();
  drag('dragStart', source, { transfer });
  await act(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      }),
  );
  return transfer;
}

const tab = (list: string, name: string) =>
  within(screen.getByRole('tablist', { name: list })).getByRole('tab', { name });

const bodies = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('.ui-split-tabs__body'),
];

beforeAll(() => {
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Tabs and menus driven by userEvent are slow in jsdom on a busy machine.
describe('SplitTabs', { timeout: 15_000 }, () => {
  it('UIC-SPLIT-TABS-1.1 UIC-SPLIT-TABS-1.3 UIC-SPLIT-TABS-2.5 draws each view with its tabs and selected panel', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <SplitTabs
        ref={ref}
        id="places"
        className="host"
        data-area="main"
        aria-label="Places"
        size="sm"
        defaultLayout={twoViews}
        renderTab={title}
        renderPanel={(key) => <p>About {title(key)}</p>}
      />,
    );
    expectHooksMatchSpec(container, 'SPLIT-TABS', {
      slots: ['split', 'group', 'body'],
      callerAttributes: ['data-area'],
    });
    const root = container.querySelector('.ui-split-tabs');
    expect(ref.current).toBe(root);
    expect(root).toHaveAttribute('id', 'places');
    expect(root).toHaveClass('host');
    expect(root).toHaveAttribute('data-area', 'main');
    expect(container.querySelector('.ui-split-tabs__split')).toHaveAttribute(
      'data-orientation',
      'horizontal',
    );
    expect(container.querySelector('.ui-tabs')).toHaveAttribute('data-size', 'sm');
    expect(tab('Places, view 1 of 2', 'South')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Places, view 2 of 2', 'East')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tabpanel').map((panel) => panel.textContent)).toEqual([
      'About South',
      'About East',
    ]);
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('UIC-SPLIT-TABS-1.3 names a lone view by the label alone', () => {
    render(
      <SplitTabs
        aria-label="Places"
        defaultLayout={{ type: 'group', id: 'only', tabs: ['north'] }}
        renderTab={title}
        renderPanel={title}
      />,
    );
    expect(screen.getByRole('tablist', { name: 'Places' })).toBeInTheDocument();
  });

  it('UIC-SPLIT-TABS-1.2 UIC-SPLIT-TABS-2.5 reports the selected tab in the new layout', async () => {
    const user = userEvent.setup();
    const onLayoutChange = vi.fn();
    render(
      <SplitTabs
        aria-label="Places"
        defaultLayout={twoViews}
        onLayoutChange={onLayoutChange}
        renderTab={title}
        renderPanel={(key) => <p>About {title(key)}</p>}
      />,
    );
    await user.click(tab('Places, view 1 of 2', 'North'));
    expect(onLayoutChange).toHaveBeenCalledOnce();
    expect(listSplitTabsGroups(onLayoutChange.mock.lastCall?.[0])[0]?.selectedKey).toBe('north');
    expect(screen.getByText('About North')).toBeInTheDocument();
  });

  it('UIC-SPLIT-TABS-2.1 moves a tab dragged onto a tab of another view', async () => {
    const onChange = vi.fn();
    render(<Surface onChange={onChange} />);
    const east = tab('Places, view 2 of 2', 'East');
    place(east, { left: 300, width: 100, height: 30 });
    const transfer = await startDrag(tab('Places, view 1 of 2', 'North'));
    drag('dragEnter', east, { transfer, x: 380 });
    drag('drop', east, { transfer, x: 380 });
    expect(tabsOf(onChange.mock.lastCall?.[0])).toEqual(['south', 'east north']);
    expect(tab('Places, view 2 of 2', 'North')).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-SPLIT-TABS-2.2 marks the edge zone under a dragged tab and splits the view on drop', async () => {
    const onChange = vi.fn();
    const { container } = render(<Surface onChange={onChange} />);
    const [, east] = bodies(container);
    if (!east) throw new Error('No second view');
    place(east, { left: 300, width: 200, height: 200 });
    const transfer = await startDrag(tab('Places, view 1 of 2', 'North'));
    drag('dragEnter', east, { transfer, x: 400, y: 190 });
    const view = east.closest('.ui-split-tabs__group');
    expect(view).toHaveAttribute('data-drop-zone', 'bottom');
    expect(east.querySelector('.ui-split-tabs__drop-indicator')).toHaveAttribute(
      'data-zone',
      'bottom',
    );
    expectHooksMatchSpec(container, 'SPLIT-TABS', { slots: ['drop-indicator'] });
    drag('drop', east, { transfer, x: 400, y: 190 });
    expect(container.querySelector('[data-drop-zone]')).toBeNull();
    expect(onChange.mock.lastCall?.[0]).toMatchObject({
      children: [
        { tabs: ['south'] },
        {
          type: 'split',
          orientation: 'vertical',
          children: [{ tabs: ['east'] }, { tabs: ['north'] }],
        },
      ],
    });
  });

  it('UIC-SPLIT-TABS-2.2 takes a tab into the middle of a view and refuses its own lone tab', async () => {
    const onChange = vi.fn();
    const { container } = render(<Surface onChange={onChange} />);
    const [, east] = bodies(container);
    if (!east) throw new Error('No second view');
    place(east, { left: 300, width: 200, height: 200 });
    const own = await startDrag(tab('Places, view 2 of 2', 'East'));
    drag('dragEnter', east, { transfer: own, x: 495, y: 100 });
    expect(east.closest('.ui-split-tabs__group')).not.toHaveAttribute('data-drop-zone');
    drag('drop', east, { transfer: own, x: 495, y: 100 });
    drag('dragEnd', tab('Places, view 2 of 2', 'East'), { transfer: own });
    expect(onChange).not.toHaveBeenCalled();
    const transfer = await startDrag(tab('Places, view 1 of 2', 'South'));
    drag('dragEnter', east, { transfer, x: 400, y: 100 });
    expect(east.closest('.ui-split-tabs__group')).toHaveAttribute('data-drop-zone', 'center');
    drag('drop', east, { transfer, x: 400, y: 100 });
    expect(tabsOf(onChange.mock.lastCall?.[0])).toEqual(['north', 'east south']);
  });

  it('UIC-SPLIT-TABS-2.3 splits a tab from its menu and focuses it in its new view', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Surface onChange={onChange} />);
    const north = tab('Places, view 1 of 2', 'North');
    await user.click(north);
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: 'Split right' }));
    expect(onChange.mock.lastCall?.[0]).toMatchObject({
      children: [{ tabs: ['south'] }, { tabs: ['north'] }, { tabs: ['east'] }],
      sizes: [25, 25, 50],
    });
    await waitFor(() => expect(tab('Places, view 2 of 3', 'North')).toHaveFocus());
  });

  it('UIC-SPLIT-TABS-2.3 moves a tab to the next view and disables what changes nothing', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Surface onChange={onChange} />);
    const east = tab('Places, view 2 of 2', 'East');
    await user.pointer({ keys: '[MouseRight]', target: east });
    const menu = await screen.findByRole('menu');
    const item = (name: string) => within(menu).getByRole('menuitem', { name });
    expect(item('Split right')).toHaveAttribute('aria-disabled', 'true');
    expect(item('Split down')).toHaveAttribute('aria-disabled', 'true');
    expect(item('Move to next view')).toHaveAttribute('aria-disabled', 'true');
    await user.click(item('Move to previous view'));
    expect(onChange.mock.lastCall?.[0]).toEqual({
      type: 'group',
      id: 'a',
      tabs: ['north', 'south', 'east'],
      selectedKey: 'east',
    });
    await waitFor(() => expect(tab('Places', 'East')).toHaveFocus());
  });

  it('UIC-SPLIT-TABS-2.4 closes tabs, closes the views they empty and shows the empty state', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onChange = vi.fn();
    const { container } = render(<Surface onChange={onChange} onRemove={onRemove} />);
    await user.click(tab('Places, view 2 of 2', 'East'));
    await user.keyboard('{Delete}');
    expect(onRemove).toHaveBeenCalledExactlyOnceWith(['east']);
    expect(tabsOf(onChange.mock.lastCall?.[0])).toEqual(['north south']);
    const north = tab('Places', 'North');
    await user.pointer({ keys: '[MouseRight]', target: north });
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: 'Close all' }));
    expect(onRemove).toHaveBeenLastCalledWith(['north', 'south']);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(container.querySelector('.ui-split-tabs__empty')).toHaveTextContent('Nothing open');
    expectHooksMatchSpec(container, 'SPLIT-TABS', { slots: ['empty'] });
  });
});

const heldSurface = (layout: SplitTabsNode) => (
  <SplitTabs
    aria-label="Places"
    layout={layout}
    onLayoutChange={() => {}}
    renderTab={title}
    renderPanel={(key) => <p>About {title(key)}</p>}
  />
);

const tabNamed = (name: string) => screen.getByRole('tab', { name });

describe('SplitTabs focus after a change by the host', () => {
  it('UIC-SPLIT-TABS-2.4 moves focus to the selected tab beside a view the host closes', () => {
    const { rerender } = render(heldSurface(twoViews));
    act(() => tabNamed('East').focus());
    rerender(
      heldSurface({ type: 'group', id: 'a', tabs: ['north', 'south'], selectedKey: 'south' }),
    );
    expect(tabNamed('South')).toHaveFocus();
  });

  it('UIC-SPLIT-TABS-2.4 moves focus to the selected tab of the view that took a closed view’s tabs', () => {
    const { rerender } = render(heldSurface(twoViews));
    act(() => tabNamed('South').focus());
    rerender(heldSurface({ type: 'group', id: 'b', tabs: ['east', 'south'], selectedKey: 'east' }));
    expect(tabNamed('East')).toHaveFocus();
  });
});
