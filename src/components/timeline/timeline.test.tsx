import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Dialog } from '../dialog/dialog.js';
import { Timeline, type TimelineItem, type TimelineProps, type TimelineRow } from './timeline.js';

const rows: TimelineRow[] = [
  {
    id: 'plan',
    label: 'Planning',
    children: [
      { id: 'survey', label: 'Survey' },
      { id: 'budget', label: 'Budget' },
    ],
  },
  { id: 'build', label: 'Build' },
];

const items: TimelineItem[] = [
  {
    id: 'measure',
    rowId: 'survey',
    label: 'Measure rooms',
    start: '2026-03-02',
    end: '2026-03-06',
    progress: 0.4,
  },
  {
    id: 'quote',
    rowId: 'budget',
    label: 'Get quotes',
    start: '2026-03-09',
    end: '2026-03-13',
    tone: 'info',
  },
  {
    id: 'walls',
    rowId: 'build',
    label: 'Paint walls',
    start: '2026-03-10',
    end: '2026-03-20',
    isReadOnly: true,
  },
  { id: 'done', rowId: 'build', label: 'Handover', start: '2026-03-27', kind: 'milestone' },
];

const march = { start: '2026-03-01', end: '2026-03-31' };

/** Half past eleven at night on 11 March in UTC, already 12 March east of it. */
const late = () => new Date('2026-03-11T23:30:00Z');

function renderTimeline(props: Partial<TimelineProps> = {}) {
  return render(
    <UiProvider locale="en-US">
      <Timeline
        aria-label="Kitchen plan"
        rows={rows}
        items={items}
        range={march}
        scale="day"
        getNow={() => new Date('2026-03-11T12:00:00Z')}
        timeZone="UTC"
        {...props}
      />
    </UiProvider>,
  );
}

const allowing = (allowed: 'move' | 'resize') => (_item: TimelineItem, change: string) =>
  change === allowed;

const item = (name: string) => screen.getByRole('button', { name });

/** Pointer capture as jsdom lacks it, recorded per element. */
function capturePointer(element: HTMLElement) {
  let captured: number | null = null;
  Object.assign(element, {
    setPointerCapture: (id: number) => {
      captured = id;
    },
    hasPointerCapture: (id: number) => captured === id,
    releasePointerCapture: () => {
      captured = null;
    },
  });
}

type User = ReturnType<typeof userEvent.setup>;

/** Drags `target` from one x to another with the primary button; a cancelled drag ends on pointercancel. */
async function drag(
  user: User,
  target: Element,
  from: number,
  to: number,
  end: 'pointerUp' | 'pointerCancel' = 'pointerUp',
) {
  await user.pointer([
    { keys: '[MouseLeft>]', target, coords: { clientX: from } },
    { coords: { clientX: (from + to) / 2 } },
    { coords: { clientX: to } },
  ]);
  // user-event's mouse pointer has id 1.
  if (end === 'pointerCancel') fireEvent.pointerCancel(target, { pointerId: 1, clientX: to });
  await user.pointer({ keys: '[/MouseLeft]' });
}

/** A timeline that applies its own changes, as an owner does. */
function OwnedTimeline({ onItemChange }: { onItemChange: TimelineProps['onItemChange'] }) {
  const [owned, setOwned] = useState(items);
  return (
    <Timeline
      aria-label="Owned plan"
      rows={rows}
      items={owned}
      range={march}
      scale="week"
      getNow={() => new Date('2026-03-11T12:00:00Z')}
      timeZone="UTC"
      onItemChange={(next, previous) => {
        onItemChange?.(next, previous);
        setOwned((current) => current.map((entry) => (entry.id === next.id ? next : entry)));
      }}
    />
  );
}

const later = (shown: TimelineRow[]) => (
  <UiProvider locale="en-US">
    <Timeline
      aria-label="Kitchen plan"
      rows={shown}
      items={items}
      range={march}
      scale="day"
      getNow={() => new Date('2026-03-11T12:00:00Z')}
      timeZone="UTC"
    />
  </UiProvider>
);

// The table view loads its table when first shown; loaded here, no test waits for the module.
beforeAll(() => import('./timeline-table.js'));

describe('Timeline', () => {
  it('UIC-TIMELINE-2.4 UIC-COMPOSITION-4.1 keeps a controlled selection iterator and reads updated expansion', () => {
    const selectedKeys = ['measure'].values();
    const expandedKeys = new Set(['plan']);
    const view = () => (
      <Timeline
        rows={rows}
        items={items}
        range={march}
        aria-label="Plan"
        selectionMode="multiple"
        selectedKeys={selectedKeys}
        expandedKeys={expandedKeys}
      />
    );
    const { rerender } = render(view());
    rerender(view());
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'true');
    expandedKeys.clear();
    rerender(view());
    expect(screen.queryByRole('button', { name: 'Measure rooms' })).not.toBeInTheDocument();
  });

  it('UIC-TIMELINE-1.4 UIC-TIMELINE-1.5 keeps numeric and text row and item identities when reordered', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const typedRows = [
      { id: 1, label: 'Numeric row' },
      { id: '1', label: 'Text row' },
    ];
    const typedItems = [
      { id: 2, rowId: 1, label: 'Numeric item', start: '2026-03-02' },
      { id: '2', rowId: 1, label: 'Text item', start: '2026-03-02' },
    ];
    const props = {
      rows: typedRows,
      items: typedItems,
      range: march,
      onSelectionChange,
      selectionMode: 'multiple' as const,
    };
    const { rerender } = render(<Timeline {...props} />);
    const numeric = item('Numeric item');
    const text = item('Text item');
    const numericRow = screen.getByRole('group', { name: 'Numeric row' });
    const textRow = screen.getByRole('group', { name: 'Text row' });
    rerender(
      <Timeline {...props} rows={[...typedRows].reverse()} items={[...typedItems].reverse()} />,
    );
    expect(item('Numeric item')).toBe(numeric);
    expect(item('Text item')).toBe(text);
    expect(screen.getByRole('group', { name: 'Numeric row' })).toBe(numericRow);
    expect(screen.getByRole('group', { name: 'Text row' })).toBe(textRow);
    await user.click(numeric);
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set([2]));
    await user.click(text);
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set([2, '2']));
  });
  it('UIC-TIMELINE-1.1 UIC-TIMELINE-1.10 renders the chart parts and the hooks of its spec', () => {
    const { container } = renderTimeline({ dependencies: [{ from: 'measure', to: 'quote' }] });
    const root = requireDefined(container.querySelector('.ui-timeline'));
    expect(root).toHaveAttribute('data-scale', 'day');
    expect(root).toHaveAttribute('data-view', 'chart');
    const canvas = htmlElement(root.querySelector('.ui-timeline__viewport > .ui-timeline__canvas'));
    expect([...canvas.children].map((child) => child.classList[0])).toEqual([
      'ui-timeline__corner',
      'ui-timeline__header',
      'ui-timeline__list',
      'ui-timeline__body',
    ]);
    expect(canvas.style.gridTemplateColumns).toBe('auto 992px');
    const body = htmlElement(root.querySelector('.ui-timeline__body'));
    expect([body.style.width, body.style.height]).toEqual(['992px', `${4 * 36}px`]);
    expectHooksMatchSpec(container, 'TIMELINE', {
      slots: [
        'viewport',
        'canvas',
        'corner',
        'header',
        'scale-row',
        'scale-cell',
        'list',
        'row-label',
        'toggle',
        'row-name',
        'body',
        'gridline',
        'today',
        'connectors',
        'connector',
        'row',
        'item',
        'progress',
        'item-label',
      ],
    });
  });

  it('UIC-TIMELINE-1.10 appends the caller class and forwards id, ref and data attributes', () => {
    const ref = { current: null as HTMLDivElement | null };
    renderTimeline({
      className: 'caller',
      id: 'plan',
      ref,
      'data-view': 'caller',
      'aria-describedby': 'note',
    });
    const root = screen.getByRole('group', { name: 'Kitchen plan' });
    expect(root).toHaveClass('ui-timeline', 'caller');
    expect(root).toHaveAttribute('id', 'plan');
    expect(root).toHaveAttribute('data-view', 'chart');
    expect(root).toHaveAttribute('aria-describedby', 'note');
    expect(ref.current).toBe(root);
  });

  it('UIC-TIMELINE-1.2 widens the items to whole units of the scale without a range', () => {
    const { container } = renderTimeline({ range: undefined, scale: 'month' });
    const cells = [...container.querySelectorAll('[data-tier="minor"] .ui-timeline__scale-cell')];
    expect(cells.map((cell) => cell.textContent)).toEqual(['Feb', 'Mar', 'Apr']);
  });

  it('UIC-TIMELINE-3.2 skips chart dependencies while showing the table', async () => {
    const readPredecessor = vi.fn(() => 'measure');
    const dependencies = [
      {
        get from() {
          return readPredecessor();
        },
        to: 'quote',
      },
    ];
    renderTimeline({ view: 'table', dependencies });
    expect(await screen.findByRole('grid', { name: 'Kitchen plan' })).toBeVisible();
    expect(readPredecessor).not.toHaveBeenCalled();
  });

  it('UIC-TIMELINE-1.3 labels two scale rows by zoom level and draws gridlines', () => {
    const { container, rerender } = renderTimeline();
    const tier = (name: string) => requireDefined(container.querySelector(`[data-tier="${name}"]`));
    expect(tier('major')).toHaveAttribute('data-unit', 'month');
    expect(tier('major')).toHaveTextContent('March 2026');
    expect(tier('minor')).toHaveAttribute('data-unit', 'day');
    expect(tier('minor').children).toHaveLength(31);
    const fifth = htmlElement(tier('minor').children[4]);
    expect([fifth.textContent, fifth.style.left, fifth.style.width]).toEqual([
      '5',
      '128px',
      '32px',
    ]);
    const gridlines = container.querySelectorAll('.ui-timeline__gridline');
    expect(gridlines).toHaveLength(31);
    expect(gridlines[0]).toHaveAttribute('data-major', 'true');
    expect(gridlines[1]).not.toHaveAttribute('data-major');
    const props = {
      'aria-label': 'Year',
      rows,
      items,
      getNow: () => new Date('2026-03-11T12:00:00Z'),
      timeZone: 'UTC',
    };
    rerender(
      <Timeline {...props} scale="quarter" range={{ start: '2026-01-01', end: '2026-12-31' }} />,
    );
    expect(tier('major')).toHaveAttribute('data-unit', 'year');
    expect(tier('minor')).toHaveTextContent('Q1Q2Q3Q4');
    rerender(<Timeline {...props} scale="week" range={march} />);
    expect(tier('minor')).toHaveAttribute('data-unit', 'week');
    expect(tier('minor').children[1]?.textContent).toMatch(/^Mar \d+$/);
  });

  it('UIC-TIMELINE-1.4 lists rows with depth and collapses groups', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { container } = renderTimeline({ onExpandedChange });
    const labels = [...container.querySelectorAll<HTMLElement>('.ui-timeline__row-label')];
    expect(labels.map((label) => label.style.getPropertyValue('--ui-timeline-level'))).toEqual([
      '1',
      '2',
      '2',
      '1',
    ]);
    expect(labels[0]).toHaveAttribute('data-group', 'true');
    expect(labels[0]).toHaveAttribute('data-expanded', 'true');
    expect(requireDefined(labels[0]).style.height).toBe('36px');
    await user.click(screen.getByRole('button', { name: 'Planning' }));
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set());
    expect(screen.getByRole('button', { name: 'Planning' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(container.querySelectorAll('.ui-timeline__row')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Measure rooms' })).not.toBeInTheDocument();
    expect(container.querySelector('.ui-timeline__body')).toHaveStyle({ height: '72px' });
  });

  it('UIC-TIMELINE-1.4 expands groups that arrive after mounting', async () => {
    const user = userEvent.setup();
    const { rerender } = renderTimeline({ rows: [] });
    rerender(later(rows));
    expect(screen.getByRole('button', { name: 'Planning' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Measure rooms' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Planning' }));
    rerender(
      later([
        ...rows,
        { id: 'finish', label: 'Finish', children: [{ id: 'paint', label: 'Paint' }] },
      ]),
    );
    expect(screen.getByRole('button', { name: 'Planning' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Finish' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-TIMELINE-1.4 follows controlled expanded keys', () => {
    renderTimeline({ expandedKeys: [] });
    expect(screen.queryByRole('group', { name: 'Survey' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Build' })).toBeInTheDocument();
  });

  it('UIC-TIMELINE-1.5 UIC-TIMELINE-1.6 positions bars, progress and milestones', () => {
    renderTimeline();
    const bar = item('Measure rooms');
    expect(bar).toHaveAttribute('data-kind', 'bar');
    expect(bar).toHaveAttribute('data-tone', 'neutral');
    expect(bar).toHaveStyle({ position: 'absolute', left: '32px', width: '160px' });
    expect(bar.querySelector('.ui-timeline__progress')).toHaveStyle({ width: '40%' });
    expect(bar.querySelector('.ui-timeline__item-label')).toHaveTextContent('Measure rooms');
    expect(item('Get quotes')).toHaveAttribute('data-tone', 'info');
    expect(item('Get quotes').querySelector('.ui-timeline__progress')).toBeNull();
    const milestone = item('Handover');
    expect(milestone).toHaveAttribute('data-kind', 'milestone');
    expect(milestone.style.left).toBe(`${26 * 32 + 16}px`);
    expect(milestone.style.width).toBe('');
  });

  it('UIC-TIMELINE-1.7 draws connectors and flags conflicts', () => {
    const { container } = renderTimeline({
      dependencies: [
        { from: 'measure', to: 'quote' },
        { from: 'quote', to: 'walls' },
      ],
    });
    const layer = requireDefined(container.querySelector('.ui-timeline__connectors'));
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer).toHaveAttribute('width', '992');
    const paths = layer.querySelectorAll('.ui-timeline__connector');
    expect(paths).toHaveLength(2);
    expect(paths[0]).not.toHaveAttribute('data-conflict');
    expect(paths[1]).toHaveAttribute('data-conflict', 'true');
    expect(item('Paint walls')).toHaveAttribute('data-conflict', 'true');
    expect(item('Get quotes')).not.toHaveAttribute('data-conflict');
  });

  it('UIC-TIMELINE-1.8 reads today from the clock in the time zone, the provider’s by default', () => {
    const { container, rerender } = renderTimeline({ getNow: late, timeZone: 'UTC' });
    const marker = () =>
      requireDefined(container.querySelector<HTMLElement>('.ui-timeline__today')).style.left;
    expect(marker()).toBe(`${10 * 32 + 16}px`);
    rerender(
      <UiProvider locale="en-US" getNow={late} timeZone="Pacific/Auckland">
        <Timeline aria-label="Plan" rows={rows} items={items} range={march} scale="day" />
      </UiProvider>,
    );
    expect(marker()).toBe(`${11 * 32 + 16}px`);
  });

  it('UIC-TIMELINE-1.8 marks today inside the range only', () => {
    const { container, rerender } = renderTimeline();
    const marker = requireDefined(container.querySelector<HTMLElement>('.ui-timeline__today'));
    expect(marker.style.left).toBe(`${10 * 32 + 16}px`);
    expect(marker).toHaveAttribute('aria-hidden', 'true');
    rerender(
      <Timeline
        aria-label="Plan"
        rows={rows}
        items={items}
        range={march}
        getNow={() => new Date('2026-05-01T12:00:00Z')}
        timeZone="UTC"
      />,
    );
    expect(container.querySelector('.ui-timeline__today')).toBeNull();
  });

  it('UIC-TIMELINE-1.9 UIC-TIMELINE-4.3 pins the scale and row list and hides decorations', () => {
    const { container } = renderTimeline();
    const part = (slot: string) =>
      requireDefined(container.querySelector<HTMLElement>(`.ui-timeline__${slot}`));
    expect(part('corner')).toHaveStyle({
      position: 'sticky',
      top: '0px',
      left: '0px',
      zIndex: '3',
    });
    expect(part('header')).toHaveStyle({ position: 'sticky', top: '0px', zIndex: '2' });
    expect(part('list')).toHaveStyle({ position: 'sticky', left: '0px', zIndex: '1' });
    expect(part('body')).toHaveStyle({ position: 'relative', zIndex: '0' });
    expect(part('header')).toHaveAttribute('aria-hidden', 'true');
    expect(part('gridline')).toHaveAttribute('aria-hidden', 'true');
  });

  it('UIC-TIMELINE-1.11 UIC-TIMELINE-2.1 UIC-TIMELINE-2.2 mirrors the axis, keys and drags right to left', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn<NonNullable<TimelineProps['onItemChange']>>();
    const tree = (locale: string) => (
      <UiProvider locale={locale}>
        <Timeline
          aria-label="Kitchen plan"
          rows={rows}
          items={items}
          range={march}
          scale="day"
          getNow={() => new Date('2026-03-11T12:00:00Z')}
          timeZone="UTC"
          dependencies={[{ from: 'measure', to: 'quote' }]}
          onItemChange={onItemChange}
        />
      </UiProvider>
    );
    const placed = (container: HTMLElement) => {
      const style = (selector: string) =>
        requireDefined(container.querySelector<HTMLElement>(selector)).style;
      return [
        item('Measure rooms').style,
        style('.ui-timeline__today'),
        style('.ui-timeline__list'),
      ];
    };
    const view = render(tree('en-US'));
    const starts = placed(view.container).map((style) => style.left);
    expect(starts.every(Boolean)).toBe(true);
    view.unmount();
    const { container } = render(tree('ar'));
    const mirrored = placed(container);
    expect(mirrored.map((style) => style.right)).toEqual(starts);
    expect(mirrored.map((style) => style.left)).toEqual(['', '', '']);
    const connectors = requireDefined(container.querySelector('.ui-timeline__connectors g'));
    expect(connectors).toHaveAttribute('transform', expect.stringContaining('scale(-1 1)'));

    const bar = item('Measure rooms');
    bar.focus();
    await user.keyboard('{ArrowLeft}');
    expect(onItemChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-03', end: '2026-03-07' }),
      expect.objectContaining({ id: 'measure' }),
    );
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-01', end: '2026-03-05' }),
      expect.objectContaining({ id: 'measure' }),
    );
    // A drag to the left moves later on a right-to-left axis, and to the right earlier.
    capturePointer(bar);
    const startAfter = async (to: number) => {
      await drag(user, bar, 200, to);
      const [change] = requireDefined(onItemChange.mock.lastCall);
      return change.start;
    };
    expect((await startAfter(140)) > '2026-03-02').toBe(true);
    expect((await startAfter(260)) < '2026-03-02').toBe(true);
  });

  it('UIC-TIMELINE-2.1 moves and resizes bars by pointer and commits on release', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    render(<OwnedTimeline onItemChange={onItemChange} />);
    const bar = item('Measure rooms');
    capturePointer(bar);
    await user.pointer({ keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } });
    await user.pointer({ coords: { clientX: 133 } });
    expect(bar).toHaveAttribute('data-dragging', 'true');
    expect(bar.style.left).toBe(`${3 * 16}px`);
    expect(onItemChange).not.toHaveBeenCalled();
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onItemChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-04', end: '2026-03-08' }),
      expect.objectContaining({ id: 'measure' }),
    );
    expect(bar).not.toHaveAttribute('data-dragging');
    const end = requireDefined(bar.querySelector('[data-edge="end"]'));
    await drag(user, end, 200, 248);
    expect(onItemChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-04', end: '2026-03-11' }),
      expect.objectContaining({ id: 'measure' }),
    );
    await drag(user, requireDefined(bar.querySelector('[data-edge="start"]')), 200, 400);
    expect(onItemChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-11', end: '2026-03-11' }),
      expect.objectContaining({ id: 'measure' }),
    );
  });

  it('UIC-TIMELINE-2.1 reports no resize when either handle is stopped by the opposite end', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    renderTimeline({
      items: [{ id: 'visit', rowId: 'survey', label: 'Visit', start: '2026-03-12' }],
      onItemChange,
    });
    const bar = item('Visit');
    capturePointer(bar);
    const start = requireDefined(bar.querySelector('[data-edge="start"]'));
    const end = requireDefined(bar.querySelector('[data-edge="end"]'));
    await drag(user, start, 100, 180);
    await drag(user, end, 100, 20);
    expect(onItemChange).not.toHaveBeenCalled();
    expect(bar.style.width).toBe('32px');
  });

  it('UIC-TIMELINE-2.1 counts the chart scrolled under a drag as travel, also under a resting pointer', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const { container } = renderTimeline({ onItemChange });
    const viewport = requireDefined(container.querySelector('.ui-timeline__viewport'));
    const bar = item('Measure rooms');
    capturePointer(bar);
    const dayWidth = 32;
    const scrollTo = (left: number) => {
      viewport.scrollLeft = left;
      fireEvent.scroll(viewport);
    };
    await user.pointer({ keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } });
    scrollTo(dayWidth);
    expect(bar).not.toHaveAttribute('data-dragging');
    await user.pointer({ coords: { clientX: 100 + dayWidth } });
    scrollTo(3 * dayWidth);
    await user.pointer({ keys: '[/MouseLeft]' });
    const [next, previous] = requireDefined(onItemChange.mock.calls[0]);
    expect((Date.parse(next.start) - Date.parse(previous.start)) / 86_400_000).toBe(4);
    scrollTo(6 * dayWidth);
    expect(onItemChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-TIMELINE-1.2 UIC-TIMELINE-2.1 holds the inferred scale while showing a drag draft', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const { container } = renderTimeline({ range: undefined, onItemChange });
    const canvas = requireDefined(container.querySelector<HTMLElement>('.ui-timeline__body'));
    const width = canvas.style.width;
    const bar = item('Measure rooms');
    capturePointer(bar);
    await user.pointer({ keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } });
    await user.pointer({ coords: { clientX: 300 } });
    expect(bar).toHaveAttribute('data-dragging', 'true');
    expect(canvas.style.width).toBe(width);
    await user.pointer({ coords: { clientX: 100 } });
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onItemChange).not.toHaveBeenCalled();
  });

  it.each(['item', 'callback'] as const)(
    'UIC-TIMELINE-2.1 drops the draft when editing is locked through the %s during a drag',
    async (lock) => {
      const user = userEvent.setup();
      const onItemChange = vi.fn();
      const props = { rows, items, range: march, scale: 'week' as const, onItemChange };
      const { rerender } = render(<Timeline {...props} aria-label="Plan" />);
      const bar = item('Measure rooms');
      capturePointer(bar);
      await user.pointer([
        { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
        { coords: { clientX: 133 } },
      ]);
      expect(bar).toHaveAttribute('data-dragging', 'true');
      expect(bar.style.left).toBe('48px');
      rerender(
        <Timeline
          {...props}
          aria-label="Plan"
          items={lock === 'item' ? items.map((value) => ({ ...value, isReadOnly: true })) : items}
          onItemChange={lock === 'callback' ? undefined : onItemChange}
        />,
      );
      expect(bar).not.toHaveAttribute('data-dragging');
      expect(bar.style.left).toBe('16px');
      rerender(<Timeline {...props} aria-label="Plan" />);
      await user.pointer([{ coords: { clientX: 165 } }, { keys: '[/MouseLeft]' }]);
      expect(bar.style.left).toBe('16px');
      expect(onItemChange).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['a switch to the table', { view: 'table' as const }, { view: 'chart' as const }],
    ['a collapsed group', { expandedKeys: [] }, { expandedKeys: ['plan'] }],
    ['a removed row', { items: items.slice(1) }, { items }],
  ])(
    'UIC-TIMELINE-2.1 drops the draft when the dragged item leaves the chart through %s',
    async (_, away, back) => {
      const user = userEvent.setup();
      const onItemChange = vi.fn();
      const props = {
        rows,
        items,
        range: march,
        scale: 'day' as const,
        expandedKeys: ['plan'],
        onItemChange,
      };
      const { rerender } = render(<Timeline {...props} aria-label="Plan" />);
      const bar = item('Measure rooms');
      capturePointer(bar);
      await user.pointer([
        { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
        { coords: { clientX: 164 } },
      ]);
      expect(bar.style.left).toBe('96px');
      rerender(<Timeline {...props} {...away} aria-label="Plan" />);
      await user.pointer({ keys: '[/MouseLeft]', target: document.body });
      rerender(<Timeline {...props} {...back} aria-label="Plan" />);
      const restored = item('Measure rooms');
      expect(restored).not.toHaveAttribute('data-dragging');
      expect(restored.style.left).toBe('32px');
      expect(onItemChange).not.toHaveBeenCalled();
      restored.focus();
      await user.keyboard('{ArrowRight}');
      expect(onItemChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: 'measure', start: '2026-03-03', end: '2026-03-07' }),
        expect.objectContaining({ id: 'measure' }),
      );
    },
  );

  it.each([
    ['moved dates', { start: '2026-03-15', end: '2026-03-19' }, {}],
    ['a milestone', { kind: 'milestone' as const, end: undefined }, {}],
    ['an equal copy at another scale', {}, { scale: 'week' as const }],
    ['an equal copy in another direction', {}, { locale: 'he-IL' }],
  ])(
    'UIC-TIMELINE-2.1 gives up a drag when the host replaces the item with %s',
    async (_name, replaced, props) => {
      const user = userEvent.setup();
      const onItemChange = vi.fn();
      const plan = (
        list: TimelineItem[],
        { locale = 'en-US', ...extra }: Partial<TimelineProps> & { locale?: string } = {},
      ) => (
        <UiProvider locale={locale}>
          <Timeline
            aria-label="Kitchen plan"
            rows={rows}
            items={list}
            range={march}
            scale="day"
            onItemChange={onItemChange}
            {...extra}
          />
        </UiProvider>
      );
      const { rerender } = render(plan(items));
      for (const edge of ['move', 'start', 'end'] as const) {
        const bar = item('Measure rooms');
        const target =
          edge === 'move' ? bar : requireDefined(bar.querySelector(`[data-edge="${edge}"]`));
        capturePointer(bar);
        capturePointer(htmlElement(target));
        await user.pointer([
          { keys: '[MouseLeft>]', target, coords: { clientX: 100 } },
          { coords: { clientX: 164 } },
        ]);
        expect(bar).toHaveAttribute('data-dragging', 'true');
        const fresh = items.map((entry) =>
          entry.id === 'measure' ? { ...entry, ...replaced } : { ...entry },
        );
        rerender(plan(fresh, props));
        expect(item('Measure rooms')).not.toHaveAttribute('data-dragging');
        await user.pointer({ keys: '[/MouseLeft]' });
        expect(onItemChange).not.toHaveBeenCalled();
        rerender(plan(items));
      }
      const bar = item('Measure rooms');
      expect(bar.style.left).toBe('32px');
      capturePointer(bar);
      await drag(user, bar, 100, 164);
      expect(onItemChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: 'measure', start: '2026-03-04', end: '2026-03-08' }),
        expect.objectContaining({ id: 'measure' }),
      );
    },
  );

  it('UIC-TIMELINE-2.1 keeps a drag through equal copies of its item and changes to others', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const plan = (list: TimelineItem[]) => (
      <UiProvider locale="en-US">
        <Timeline
          aria-label="Kitchen plan"
          rows={rows}
          items={list}
          range={march}
          scale="day"
          onItemChange={onItemChange}
        />
      </UiProvider>
    );
    const { rerender } = render(plan(items));
    const bar = item('Measure rooms');
    capturePointer(bar);
    await user.pointer([
      { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
      { coords: { clientX: 164 } },
    ]);
    rerender(
      plan(
        items.map((entry) =>
          entry.id === 'quote' ? { ...entry, label: 'Get three quotes' } : { ...entry },
        ),
      ),
    );
    expect(item('Measure rooms')).toHaveAttribute('data-dragging', 'true');
    expect(item('Measure rooms').style.left).toBe(`${3 * 32}px`);
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onItemChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-04', end: '2026-03-08' }),
      expect.objectContaining({ id: 'measure' }),
    );
  });

  it('UIC-TIMELINE-2.1 drops a drag when the host changes the bounds and still allows keyboard selection', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const props = {
      rows,
      items,
      range: march,
      scale: 'day' as const,
      selectionMode: 'single' as const,
      onItemChange,
    };
    const { rerender } = render(<Timeline {...props} aria-label="Plan" />);
    const bar = item('Measure rooms');
    capturePointer(bar);
    await user.pointer([
      { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
      { coords: { clientX: 420 } },
    ]);
    expect(bar).toHaveAttribute('data-dragging', 'true');
    rerender(<Timeline {...props} aria-label="Plan" range={{ ...march, end: '2026-03-08' }} />);
    expect(bar).not.toHaveAttribute('data-dragging');
    expect(bar.style.left).toBe('32px');
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onItemChange).not.toHaveBeenCalled();
    expect(bar).toHaveAttribute('aria-pressed', 'false');
    bar.focus();
    await user.keyboard('{Enter}');
    expect(bar).toHaveAttribute('aria-pressed', 'true');
  });

  it('UIC-TIMELINE-2.1 drops a cancelled drag and ignores a press that does not move', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    render(<OwnedTimeline onItemChange={onItemChange} />);
    const bar = item('Measure rooms');
    await drag(user, bar, 100, 180, 'pointerCancel');
    expect(bar.style.left).toBe('16px');
    await drag(user, bar, 100, 104);
    expect(onItemChange).not.toHaveBeenCalled();
  });

  it('UIC-TIMELINE-2.1 abandons a drag on Escape and keeps the dialog around it open', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Dialog title="Plan" isOpen onOpenChange={onOpenChange}>
        <OwnedTimeline onItemChange={onItemChange} />
      </Dialog>,
    );
    const bar = item('Measure rooms');
    capturePointer(bar);
    const start = bar.style.left;
    await user.pointer([
      { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
      { coords: { clientX: 180 } },
    ]);
    expect(bar).toHaveAttribute('data-dragging', 'true');
    await user.keyboard('{Escape}');
    expect(bar).not.toHaveAttribute('data-dragging');
    expect(bar.style.left).toBe(start);
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onItemChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('UIC-TIMELINE-2.1 neither moves nor keeps from selecting an item when a click jitters under the threshold', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const onSelectionChange = vi.fn();
    const shown = [
      { id: 'long', rowId: 'build', label: 'Long', start: '2026-03-02', end: '2026-03-20' },
    ];
    for (const [scale, travel] of [
      ['quarter', 1],
      ['month', 2],
    ] as const) {
      const { unmount } = renderTimeline({
        items: shown,
        range: undefined,
        scale,
        selectionMode: 'single',
        onSelectionChange,
        onItemChange,
      });
      const bar = item('Long');
      capturePointer(bar);
      await user.pointer([
        { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
        { coords: { clientX: 100 + travel } },
        { keys: '[/MouseLeft]' },
      ]);
      expect(bar).not.toHaveAttribute('data-dragging');
      expect(onItemChange).not.toHaveBeenCalled();
      expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['long']));
      unmount();
    }
  });

  it('UIC-TIMELINE-2.2 UIC-CONTEXT-MENU-1.3 moves nothing while the menu a long touch opened is up', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onItemChange = vi.fn();
    renderTimeline({ itemMenu: [{ id: 'details', label: 'Details' }], onItemChange });
    const bar = item('Measure rooms');
    capturePointer(bar);
    await user.pointer({ keys: '[TouchA>]', target: bar, coords: { clientX: 100 } });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole('menuitem', { name: 'Details' })).toBeInTheDocument();
    await user.pointer([
      { pointerName: 'TouchA', target: bar, coords: { clientX: 200 } },
      { keys: '[/TouchA]', target: bar },
    ]);
    expect(onItemChange).not.toHaveBeenCalled();
  });

  it('UIC-TIMELINE-2.1 UIC-TIMELINE-2.4 renders only the dragged or toggled item again', async () => {
    const user = userEvent.setup();
    // The menu entries are read each time an item renders, so the calls count item renders.
    const itemMenu = vi.fn((_entry: TimelineItem) => []);
    renderTimeline({
      itemMenu,
      selectionMode: 'multiple',
      onItemChange: () => undefined,
      dependencies: [{ from: 'measure', to: 'quote' }],
    });
    const rendered = () => itemMenu.mock.calls.map(([entry]) => entry.id);
    itemMenu.mockClear();
    const bar = item('Measure rooms');
    capturePointer(bar);
    await user.pointer([
      { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
      { coords: { clientX: 132 } },
      { coords: { clientX: 164 } },
    ]);
    expect(new Set(rendered())).toEqual(new Set(['measure']));
    await user.pointer({ keys: '[/MouseLeft]' });
    itemMenu.mockClear();
    await user.click(item('Get quotes'));
    expect(new Set(rendered())).toEqual(new Set(['quote']));
  });

  it('UIC-TIMELINE-2.1 UIC-TIMELINE-2.2 reports the whole new item and the item as it was', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    render(<OwnedTimeline onItemChange={onItemChange} />);
    const measure = requireDefined(items[0]);
    item('Measure rooms').focus();
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).toHaveBeenCalledExactlyOnceWith(
      { ...measure, start: '2026-03-09', end: '2026-03-13' },
      measure,
    );
    const handover = requireDefined(items[3]);
    const milestone = item('Handover');
    capturePointer(milestone);
    await drag(user, milestone, 100, 132);
    const [next, previous] = requireDefined(onItemChange.mock.lastCall);
    expect(next).toEqual({ ...handover, start: '2026-03-29' });
    expect(next).not.toHaveProperty('end');
    expect(previous).toBe(handover);
  });

  it('UIC-TIMELINE-2.1 UIC-TIMELINE-2.2 UIC-TIMELINE-2.3 asks canChangeItem whether an item moves or resizes', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const canChangeItem = vi.fn(
      (entry: TimelineItem, change: 'move' | 'resize') => entry.id !== 'quote' && change === 'move',
    );
    renderTimeline({ onItemChange, canChangeItem });
    const bar = item('Measure rooms');
    expect(bar.querySelector('.ui-timeline__handle')).toBeNull();
    expect(bar).not.toHaveAttribute('data-readonly');
    expect(item('Get quotes')).toHaveAttribute('data-readonly', 'true');
    expect(canChangeItem).toHaveBeenCalledWith(requireDefined(items[0]), 'resize');
    bar.focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(onItemChange).not.toHaveBeenCalled();
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).toHaveBeenCalledOnce();
    item('Get quotes').focus();
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).toHaveBeenCalledOnce();
    expect(canChangeItem).not.toHaveBeenCalledWith(requireDefined(items[2]), 'move');
  });

  it('UIC-TIMELINE-2.2 moves by the scale unit and resizes with Shift', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    render(<OwnedTimeline onItemChange={onItemChange} />);
    item('Measure rooms').focus();
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-09', end: '2026-03-13' }),
      expect.objectContaining({ id: 'measure' }),
    );
    expect(item('Measure rooms')).toHaveFocus();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(onItemChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'measure', start: '2026-03-09', end: '2026-03-09' }),
      expect.objectContaining({ id: 'measure' }),
    );
    item('Handover').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}{ArrowLeft}');
    expect(onItemChange).toHaveBeenCalledTimes(3);
    const handover = requireDefined(items.find((entry) => entry.id === 'done'));
    expect(onItemChange).toHaveBeenLastCalledWith({ ...handover, start: '2026-03-20' }, handover);
  });

  it('UIC-TIMELINE-2.2 edits only on plain arrows and Shift with arrows', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    render(<OwnedTimeline onItemChange={onItemChange} />);
    for (const name of ['Measure rooms', 'Handover']) {
      const target = item(name);
      target.focus();
      for (const chord of ['Control', 'Alt', 'Meta']) {
        await user.keyboard(`{${chord}>}{ArrowRight}{ArrowLeft}{/${chord}}`);
      }
      // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot mark a key as composing.
      fireEvent.keyDown(target, { key: 'ArrowRight', isComposing: true });
      // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot send key code 229.
      fireEvent.keyDown(target, { key: 'ArrowRight', keyCode: 229 });
      const handled = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      });
      handled.preventDefault();
      target.dispatchEvent(handled);
      expect(onItemChange).not.toHaveBeenCalled();
    }
    item('Measure rooms').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}{ArrowRight}');
    expect(onItemChange).toHaveBeenCalledTimes(2);
  });

  it('UIC-TIMELINE-2.3 keeps items fixed without a change handler or when read-only', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    const { rerender } = renderTimeline();
    expect(item('Measure rooms')).toHaveAttribute('data-readonly', 'true');
    expect(item('Measure rooms').querySelector('.ui-timeline__handle')).toBeNull();
    rerender(<OwnedTimeline onItemChange={onItemChange} />);
    expect(item('Measure rooms')).not.toHaveAttribute('data-readonly');
    expect(item('Measure rooms').querySelectorAll('.ui-timeline__handle')).toHaveLength(2);
    const fixed = item('Paint walls');
    expect(fixed).toHaveAttribute('data-readonly', 'true');
    capturePointer(fixed);
    await drag(user, fixed, 100, 200);
    fixed.focus();
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).not.toHaveBeenCalled();
  });

  it('UIC-TIMELINE-2.4 toggles single and multiple selections', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const { rerender } = renderTimeline({ selectionMode: 'single', onSelectionChange });
    await user.click(item('Measure rooms'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['measure']));
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'true');
    expect(item('Measure rooms')).toHaveAttribute('data-selected', 'true');
    item('Get quotes').focus();
    await user.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['quote']));
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'false');
    await user.click(item('Get quotes'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set());
    rerender(
      <Timeline
        aria-label="Plan"
        rows={rows}
        items={items}
        range={march}
        selectionMode="multiple"
        defaultSelectedKeys={['quote']}
        onSelectionChange={onSelectionChange}
      />,
    );
    await user.click(item('Handover'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['quote', 'done']));
  });

  it('UIC-TIMELINE-2.4 reconciles the selection with the selection mode', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const plan = (selectionMode: TimelineProps['selectionMode']) => (
      <Timeline
        aria-label="Plan"
        rows={rows}
        items={items}
        range={march}
        selectionMode={selectionMode}
        defaultSelectedKeys={['quote', 'measure']}
        onSelectionChange={onSelectionChange}
      />
    );
    const { rerender } = render(plan('multiple'));
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'true');
    expect(item('Get quotes')).toHaveAttribute('aria-pressed', 'true');
    rerender(plan('single'));
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'true');
    expect(item('Get quotes')).toHaveAttribute('aria-pressed', 'false');
    expect(item('Get quotes')).not.toHaveAttribute('data-selected');
    rerender(plan('none'));
    expect(item('Measure rooms')).not.toHaveAttribute('aria-pressed');
    expect(item('Measure rooms')).not.toHaveAttribute('data-selected');
    rerender(plan('multiple'));
    await user.click(item('Handover'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['measure', 'quote', 'done']));
    rerender(plan('single'));
    await user.click(item('Get quotes'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['quote']));
  });

  it('UIC-TIMELINE-2.4 forgets removed items and follows items that arrive later', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const plan = (list: TimelineItem[], keys?: 'all' | Key[], view?: 'table') => (
      <UiProvider locale="en-US">
        <Timeline
          aria-label="Plan"
          rows={rows}
          items={list}
          range={march}
          selectionMode="multiple"
          defaultSelectedKeys={keys}
          view={view}
          onSelectionChange={onSelectionChange}
        />
      </UiProvider>
    );
    const { rerender, unmount } = render(plan(items, ['measure']));
    rerender(plan(items.filter((entry) => entry.id !== 'measure')));
    await user.click(item('Get quotes'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['quote']));
    rerender(plan(items));
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'false');
    rerender(plan(items, undefined, 'table'));
    const table = await screen.findByRole('grid', { name: 'Plan' });
    expect(within(table).getAllByRole('row', { selected: true })).toHaveLength(1);
    unmount();
    const view = render(plan([], 'all'));
    view.rerender(plan(items, 'all'));
    expect(item('Measure rooms')).toHaveAttribute('aria-pressed', 'true');
    expect(item('Handover')).toHaveAttribute('aria-pressed', 'true');
    await user.click(item('Handover'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['measure', 'quote', 'walls']));
  });

  it('UIC-TIMELINE-2.1 UIC-TIMELINE-2.4 selects from the keyboard after a cancelled drag', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    renderTimeline({ selectionMode: 'single', onSelectionChange, onItemChange: vi.fn() });
    const bar = item('Measure rooms');
    await user.pointer([
      { keys: '[MouseLeft>]', target: bar, coords: { clientX: 100 } },
      { coords: { clientX: 110 } },
    ]);
    // A cancelled gesture ends without a click; user-event's mouse pointer has id 1.
    fireEvent.pointerCancel(bar, { pointerId: 1, clientX: 110 });
    act(() => bar.focus());
    await user.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith(new Set(['measure']));
  });

  it('UIC-TIMELINE-2.4 follows controlled keys and leaves items unpressable without a mode', async () => {
    const user = userEvent.setup();
    const { rerender } = renderTimeline({ selectionMode: 'multiple', selectedKeys: 'all' });
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(4);
    await user.click(item('Handover'));
    expect(item('Handover')).toHaveAttribute('aria-pressed', 'true');
    rerender(<Timeline aria-label="Plan" rows={rows} items={items} range={march} />);
    expect(item('Handover')).not.toHaveAttribute('aria-pressed');
  });

  it('UIC-TIMELINE-3.1 lists the items in a table view with the shared selection', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const { container } = renderTimeline({
      view: 'table',
      selectionMode: 'multiple',
      onSelectionChange,
    });
    expect(container.querySelector('.ui-timeline')).toHaveAttribute('data-view', 'table');
    expect(container.querySelector('.ui-timeline__viewport')).toBeNull();
    const table = await screen.findByRole('grid', { name: 'Kitchen plan' });
    expect(table.closest('.ui-timeline__table')).not.toBeNull();
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(expect.arrayContaining(['Item', 'Row', 'Start', 'End', 'Progress']));
    const names = within(table)
      .getAllByRole('rowheader')
      .map((cell) => cell.textContent);
    expect(names).toEqual(['Measure rooms', 'Get quotes', 'Paint walls', 'Handover']);
    const first = requireDefined(within(table).getAllByRole('row')[1]);
    expect(first).toHaveTextContent('Survey');
    expect(first).toHaveTextContent('Mar 2, 2026');
    expect(first).toHaveTextContent('40%');
    await user.click(requireDefined(within(table).getAllByRole('checkbox')[2]));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['quote']));
  });

  it('UIC-TIMELINE-1.5 UIC-TIMELINE-3.1 reads progress alike in the chart and the table', async () => {
    const values: [string, number | undefined, string][] = [
      ['None', undefined, ''],
      ['Not a number', Number.NaN, ''],
      ['Endless', Number.POSITIVE_INFINITY, ''],
      ['Endless back', Number.NEGATIVE_INFINITY, ''],
      ['Behind', -0.5, '0%'],
      ['Zero', 0, '0%'],
      ['Done', 1, '100%'],
      ['Over', 1.5, '100%'],
    ];
    const progressItems: TimelineItem[] = [
      ...values.map(([label, progress], index) => ({
        id: `p${index}`,
        rowId: 'build',
        label,
        start: '2026-03-02',
        end: '2026-03-06',
        progress,
      })),
      {
        id: 'm',
        rowId: 'build',
        label: 'Mark',
        start: '2026-03-09',
        kind: 'milestone',
        progress: 0.5,
      },
    ];
    const { rerender } = renderTimeline({ items: progressItems });
    for (const [label, , shown] of values) {
      const bar = item(label);
      const fill = bar.querySelector<HTMLElement>('.ui-timeline__progress');
      if (shown === '') expect(fill).toBeNull();
      else expect(fill?.style.width).toBe(shown);
    }
    expect(item('Mark').querySelector('.ui-timeline__progress')).toBeNull();
    rerender(
      <UiProvider locale="en-US">
        <Timeline
          aria-label="Kitchen plan"
          rows={rows}
          items={progressItems}
          range={march}
          view="table"
        />
      </UiProvider>,
    );
    const table = await screen.findByRole('grid', { name: 'Kitchen plan' });
    const progressOf = (label: string) => {
      const header = within(table).getByRole('rowheader', { name: label });
      return requireDefined(header.closest('[role="row"]')?.lastElementChild).textContent;
    };
    for (const [label, , shown] of values) expect(progressOf(label)).toBe(shown);
    expect(progressOf('Mark')).toBe('');
  });

  it('UIC-TIMELINE-1.2 leaves out items outside the range and cuts bars at its ends', async () => {
    const edges: TimelineItem[] = [
      { id: 'in', rowId: 'build', label: 'Inside', start: '2026-03-03', end: '2026-03-04' },
      { id: 'out', rowId: 'build', label: 'Outside', start: '2026-05-01', end: '2026-05-05' },
      { id: 'before', rowId: 'build', label: 'Before', start: '2026-01-05', end: '2026-02-27' },
      { id: 'early', rowId: 'survey', label: 'Early', start: '2026-02-25', end: '2026-03-02' },
      { id: 'late', rowId: 'budget', label: 'Late', start: '2026-03-30', end: '2026-04-09' },
      { id: 'first', rowId: 'survey', label: 'First', start: '2026-03-01', kind: 'milestone' },
      { id: 'last', rowId: 'budget', label: 'Last', start: '2026-03-31', kind: 'milestone' },
      { id: 'after', rowId: 'budget', label: 'After', start: '2026-04-01', kind: 'milestone' },
    ];
    const { rerender } = renderTimeline({ items: edges });
    expect(screen.queryByRole('button', { name: 'Outside' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Before' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'After' })).not.toBeInTheDocument();
    expect(item('Early')).toHaveStyle({ left: '0px', width: '64px' });
    expect(item('Late')).toHaveStyle({ left: `${29 * 32}px`, width: '64px' });
    expect(item('First').style.left).toBe('16px');
    expect(item('Last').style.left).toBe(`${30 * 32 + 16}px`);
    rerender(
      <UiProvider locale="en-US">
        <Timeline aria-label="Kitchen plan" rows={rows} items={edges} range={march} view="table" />
      </UiProvider>,
    );
    const table = await screen.findByRole('grid', { name: 'Kitchen plan' });
    expect(within(table).getByRole('rowheader', { name: 'Outside' })).toBeInTheDocument();
  });

  it('UIC-TIMELINE-4.1 names the root and labels each row group', () => {
    render(<Timeline rows={rows} items={items} range={march} />);
    const root = screen.getByRole('group', { name: 'Timeline' });
    expect(root).toHaveClass('ui-timeline');
    expect(within(root).getByRole('group', { name: 'Build' })).toContainElement(item('Handover'));
  });

  it('UIC-TIMELINE-4.2 describes items by days, progress, predecessors and keys', () => {
    render(<OwnedTimeline onItemChange={() => undefined} />);
    expect(item('Measure rooms')).toHaveAccessibleDescription(
      'Mar 2, 2026 to Mar 6, 2026. 40% complete. Arrow keys move it; Shift and arrow keys change its end',
    );
    expect(item('Measure rooms').tagName).toBe('BUTTON');
    expect(item('Handover')).toHaveAccessibleDescription(
      'Milestone on Mar 27, 2026. Arrow keys move it',
    );
  });

  it('UIC-TIMELINE-4.2 UIC-TIMELINE-2.3 describes only the keys canChangeItem allows', () => {
    const props = { rows, items, range: march, onItemChange: () => undefined };
    const { rerender } = render(<Timeline {...props} canChangeItem={allowing('move')} />);
    expect(item('Measure rooms')).toHaveAccessibleDescription(/complete\. Arrow keys move it$/);
    rerender(<Timeline {...props} canChangeItem={allowing('resize')} />);
    expect(item('Measure rooms')).toHaveAccessibleDescription(
      /complete\. Shift and arrow keys change its end$/,
    );
    expect(item('Handover')).toHaveAccessibleDescription(/^Milestone on Mar 27, 2026$/);
  });

  it('UIC-TIMELINE-4.2 names predecessors and conflicts through the provider', () => {
    render(
      <UiProvider locale="en-GB" messages={{ timelineConflict: 'Too early' }}>
        <Timeline
          rows={rows}
          items={items}
          range={march}
          dependencies={[
            { from: 'measure', to: 'walls' },
            { from: 'quote', to: 'walls' },
          ]}
        />
      </UiProvider>,
    );
    expect(item('Paint walls')).toHaveAccessibleDescription(
      '10 Mar 2026 to 20 Mar 2026. Depends on Measure rooms and Get quotes. Too early',
    );
  });

  it('UIC-TIMELINE-2.2 refuses a key that would move an item out of the host range, keeping focus', async () => {
    const user = userEvent.setup();
    const onItemChange = vi.fn();
    render(
      <UiProvider locale="en-US">
        <OwnedTimeline onItemChange={onItemChange} />
      </UiProvider>,
    );
    const handover = item('Handover');
    handover.focus();
    await user.keyboard('{ArrowRight}');
    expect(onItemChange).not.toHaveBeenCalled();
    expect(item('Handover')).toHaveFocus();
    const measure = item('Measure rooms');
    measure.focus();
    await user.keyboard('{ArrowLeft}');
    expect(onItemChange).not.toHaveBeenCalled();
    expect(item('Measure rooms')).toHaveFocus();
  });
});

const heldPlan = (shown: readonly TimelineItem[]) => (
  <Timeline aria-label="Plan" rows={rows} items={shown} range={march} scale="day" />
);

const inBuild = (entry: TimelineItem | undefined) => ({
  ...requireDefined(entry),
  rowId: 'build',
});

const planBesideButton = (shown: readonly TimelineItem[]) => (
  <>
    {heldPlan(shown)}
    <button type="button">Outside</button>
  </>
);

describe('Timeline focus after a change by the host', () => {
  const [measure, quote, walls] = items.map((entry) => requireDefined(entry));

  it('UIC-TIMELINE-2.7 keeps focus on an item the host moves to another row', () => {
    const { rerender } = render(heldPlan([requireDefined(quote), requireDefined(walls)]));
    act(() => item('Get quotes').focus());
    rerender(heldPlan([inBuild(quote), requireDefined(walls)]));
    expect(item('Get quotes')).toHaveFocus();
  });

  it('UIC-TIMELINE-2.7 moves focus to the next item, else the one before, when its item goes', () => {
    const { rerender } = render(heldPlan(items));
    act(() => item('Get quotes').focus());
    rerender(heldPlan(items.filter((entry) => entry !== quote)));
    expect(item('Paint walls')).toHaveFocus();
    rerender(heldPlan([requireDefined(measure)]));
    expect(item('Measure rooms')).toHaveFocus();
  });

  it('UIC-TIMELINE-2.7 leaves focus elsewhere where it is', () => {
    const { rerender } = render(planBesideButton(items));
    act(() => item('Get quotes').focus());
    act(() => item('Outside').focus());
    rerender(planBesideButton(items.filter((entry) => entry !== quote)));
    expect(item('Outside')).toHaveFocus();
  });

  it('UIC-TIMELINE-1.3 names its months and days in the Gregorian calendar it lays out', () => {
    const { container } = render(
      <UiProvider locale="fa-IR">
        <Timeline
          aria-label="Kitchen plan"
          rows={rows}
          items={items}
          range={{ start: '2026-03-01', end: '2026-03-03' }}
          scale="day"
          timeZone="UTC"
        />
      </UiProvider>,
    );
    const cells = [...container.querySelectorAll('.ui-timeline__scale-cell')];
    expect(cells.map((cell) => cell.textContent)).toEqual(['مارس ۲۰۲۶', '۱', '۲', '۳']);
  });
});
