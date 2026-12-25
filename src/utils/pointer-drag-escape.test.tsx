import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EditableDiagram } from '../../test/diagram-fixtures.js';
import { htmlElement } from '../../test/elements.js';
import { Carousel } from '../components/carousel/carousel.js';
import { LinkedLineChart } from '../components/chart/linked-line-chart.js';
import { SplitView } from '../components/split-view/split-view.js';
import { Table } from '../components/table/table.js';
import { createToastQueue, ToastRegion } from '../components/toast/toast.js';

/** What reaches the page, as a dialog around the element would hear it. */
const pageKeys = vi.fn();
const onPageKey = (event: KeyboardEvent) => pageKeys(event.key);

beforeEach(() => {
  pageKeys.mockClear();
  toasts.clear();
  document.body.addEventListener('keydown', onPageKey);
});
afterEach(() => document.body.removeEventListener('keydown', onPageKey));

const find = (selector: string) => htmlElement(document.querySelector(selector));

interface DragCase {
  id: string;
  what: string;
  element: () => ReactElement;
  target: () => HTMLElement;
  /** What shows only while the drag lasts. */
  live: string;
  shiftKey?: boolean;
}

const changed = vi.fn();

function Toasts() {
  return <ToastRegion queue={toasts} swipeThreshold={20} />;
}
const toasts = createToastQueue({ defaultTimeout: 0 });

const cases: DragCase[] = [
  {
    id: 'UIC-DIAGRAM-CANVAS-4.3',
    what: 'a moved node',
    element: () => <EditableDiagram onNodesChange={changed} />,
    target: () => screen.getByRole('group', { name: 'Pump' }),
    live: '[data-moving]',
  },
  {
    id: 'UIC-DIAGRAM-CANVAS-4.2',
    what: 'a marquee',
    element: () => <EditableDiagram onSelectionChange={changed} />,
    target: () => find('.ui-diagram-canvas__viewport'),
    live: '.ui-diagram-canvas__marquee',
    shiftKey: true,
  },
  {
    id: 'UIC-DIAGRAM-CANVAS-5.1',
    what: 'a connection',
    element: () => <EditableDiagram onConnect={changed} />,
    target: () => screen.getByRole('button', { name: 'Pump, outlet' }),
    live: '.ui-diagram-canvas__connection-preview',
  },
  {
    id: 'UIC-CHART-14.1',
    what: 'a zoom interval',
    element: () => (
      <LinkedLineChart
        label="Capture"
        channels={[{ id: 'v', label: 'Voltage', samples: [0, 1, 2].map((x) => ({ x, y: x })) }]}
        onVisibleRangeChange={changed}
      />
    ),
    target: () => screen.getByRole('group', { name: 'Voltage' }),
    live: '[data-gesture="selecting"]',
    shiftKey: true,
  },
  {
    id: 'UIC-CAROUSEL-2.3',
    what: 'a swipe',
    element: () => (
      <Carousel aria-label="Cities" allowsSwiping onIndexChange={changed}>
        <p>Lima</p>
        <p>Oslo</p>
      </Carousel>
    ),
    target: () => find('.ui-carousel__viewport'),
    live: '[data-swiping]',
  },
  {
    id: 'UIC-TOAST-4.2',
    what: "a toast's swipe",
    element: () => <Toasts />,
    target: () => screen.getByRole('alertdialog', { name: 'Saved' }),
    live: '[data-swiping]',
  },
  {
    id: 'UIC-TABLE-4.2',
    what: 'a column resize',
    element: () => (
      <Table
        aria-label="Letters"
        rows={[{ id: 'alpha', a: 'Alpha' }]}
        columns={[{ id: 'a', header: 'A', width: 140, allowsResizing: true }]}
        onColumnLayoutChange={changed}
      />
    ),
    target: () => find('.ui-table__resizer'),
    live: '[data-resizing]',
  },
  {
    id: 'UIC-SPLIT-VIEW-3.3',
    what: "a separator's drag",
    element: () => (
      <SplitView panes={[{ id: 'a' }, { id: 'b' }]} onSizesChangeEnd={changed}>
        {[<p key="a">Apples</p>, <p key="b">Bananas</p>]}
      </SplitView>
    ),
    target: () => screen.getByRole('separator'),
    live: '[data-resizing]',
  },
];

it.each(cases)(
  '$id gives $what up on Escape, which reaches the page only before and after',
  async ({ element, target, live, shiftKey = false }) => {
    const user = userEvent.setup();
    render(element());
    act(() => {
      toasts.add({ title: 'Saved' });
    });
    const pressed = target();
    const point = (clientX: number) => ({
      pointerId: 1,
      button: 0,
      buttons: 1,
      isPrimary: true,
      clientX,
      clientY: 200,
      shiftKey,
    });
    // user-event holds no Shift through a drag without a key press of its own.
    // eslint-disable-next-line testing-library/prefer-user-event -- the key presses are counted here
    fireEvent.pointerDown(pressed, point(100));
    await user.keyboard('{Escape}');
    expect(pageKeys).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(pressed, point(130));
    fireEvent.pointerMove(pressed, point(160));
    expect(document.querySelector(live)).not.toBeNull();
    changed.mockClear();
    await user.keyboard('{Escape}');
    expect(pageKeys).toHaveBeenCalledTimes(1);
    expect(document.querySelector(live)).toBeNull();
    fireEvent.pointerMove(pressed, point(190));
    fireEvent.pointerUp(pressed, point(190));
    expect(document.querySelector(live)).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(pressed).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(pageKeys).toHaveBeenCalledTimes(2);
  },
);

it('UIC-DRAG-INTERACTIONS-1.7 clicks nothing on the release after Escape', async () => {
  const user = userEvent.setup();
  const onClick = vi.fn();
  render(
    <Carousel aria-label="Cities" allowsSwiping>
      <div>
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the click the drag must not make */}
        <p onClick={onClick}>Lima</p>
      </div>
      <p>Oslo</p>
    </Carousel>,
  );
  const target = screen.getByText('Lima');
  await user.pointer([
    { keys: '[MouseLeft>]', target, coords: { clientX: 100, clientY: 10 } },
    { target, coords: { clientX: 140, clientY: 10 } },
  ]);
  await user.keyboard('{Escape}');
  await user.pointer({ keys: '[/MouseLeft]', target });
  expect(onClick).not.toHaveBeenCalled();
  await user.click(target);
  expect(onClick).toHaveBeenCalledOnce();
});
