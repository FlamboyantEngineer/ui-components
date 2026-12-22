import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { fr } from '../../core/locales/fr.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { RelationColumns, type RelationColumnsProps } from './relation-columns.js';
import type { RelationColumnsPath, RelationDirection } from './relation-columns-model.js';

interface Entry {
  id: string;
  title: string;
}

const entries = new Map<string, Entry>(
  [
    { id: 'goal', title: 'Faster checkout' },
    { id: 'need', title: 'Requirement 12' },
    { id: 'spec', title: 'Design 4' },
    { id: 'plan', title: 'Design 5' },
    { id: 'test', title: 'Test 7' },
  ].map((item) => [item.id, item]),
);
const entryOf = (id: string) => requireDefined(entries.get(id));
const links = new Map<string, Partial<Record<RelationDirection, string[]>>>([
  ['goal', { downstream: ['need'] }],
  ['need', { upstream: ['goal'], downstream: ['spec', 'plan'] }],
  ['spec', { upstream: ['need'], downstream: ['test'] }],
  ['plan', { upstream: ['need'] }],
  ['test', { upstream: ['spec'] }],
]);
const getRelated = (entry: Entry, direction: RelationDirection) =>
  (links.get(entry.id)?.[direction] ?? []).map((id) => entryOf(id));

const getTitle = (entry: Entry) => entry.title;

function Walk(props: Partial<RelationColumnsProps<Entry>>) {
  return (
    <RelationColumns
      aria-label="Trace"
      item={entryOf('need')}
      getRelated={getRelated}
      getTextValue={(entry) => entry.title}
      {...props}
    />
  );
}

function Recentring({ onPathChange }: { onPathChange: (path: RelationColumnsPath) => void }) {
  const [key, setKey] = useState('need');
  return (
    <Walk
      item={entryOf(key)}
      onPathChange={onPathChange}
      onAction={(next: Key) => setKey(String(next))}
    />
  );
}

const column = (name: string) => screen.getByRole('grid', { name });

type Typed = { id: Key; title: string };
const rowNames = (name: string) =>
  within(column(name))
    .queryAllByRole('row')
    .map((row) => row.querySelector('.ui-list-row-content__title')?.textContent ?? row.textContent);
const crumbs = () =>
  [...document.querySelectorAll('.ui-relation-columns__path li')].map((crumb) => crumb.textContent);

const walkTo = (downstream: string[]) => <Walk path={{ upstream: [], downstream }} />;

const walkBesideButton = (downstream: string[]) => (
  <>
    <Walk path={{ upstream: [], downstream }} />
    <button type="button">Elsewhere</button>
  </>
);

const typedEntry = (id: Key): Typed => ({ id, title: `Item ${String(id)}` });

const relatedTyped = (entry: Typed, direction: RelationDirection) =>
  direction === 'downstream' && entry.id === 1 ? [typedEntry(2)] : [];

const walkTyped = (id: Key) => (
  <RelationColumns<Typed>
    aria-label="Typed"
    item={typedEntry(id)}
    getRelated={relatedTyped}
    getTextValue={(entry) => entry.title}
    defaultPath={{ upstream: [], downstream: [2] }}
  />
);

describe('RelationColumns', () => {
  it('UIC-RELATION-COLUMNS-2.1 moves between the columns of the focused walk', async () => {
    const user = userEvent.setup();
    render(
      <Walk
        renderItem={(entry) =>
          entry.id === 'need' ? (
            <>
              {entry.title}
              <Walk aria-label="Nested trace" item={entryOf('spec')} />
            </>
          ) : (
            entry.title
          )
        }
      />,
    );
    const outer = screen.getByRole('group', { name: 'Trace' });
    const inner = screen.getByRole('group', { name: 'Nested trace' });
    const innerStart = within(within(inner).getByRole('grid', { name: 'Item' })).getByRole('row');
    const innerNext = within(
      within(inner).getByRole('grid', { name: 'Downstream of Design 4' }),
    ).getByRole('row');
    const outerStart = requireDefined(
      within(outer)
        .getAllByRole('row', { name: /^Requirement 12/ })
        .find((row) => row.contains(inner)),
    );
    const outerNext = within(
      within(outer).getByRole('grid', { name: 'Downstream of Requirement 12' }),
    ).getByRole('row', { name: /Design 4/ });

    act(() => innerStart.focus());
    await user.keyboard('{ArrowRight}');
    expect(innerNext).toHaveFocus();

    act(() => outerStart.focus());
    await user.keyboard('{ArrowRight}');
    expect(outerNext).toHaveFocus();
  });

  it('UIC-RELATION-COLUMNS-1.4 names the trail by the caller labelling elements, or by its own name alone', () => {
    const { unmount } = render(
      <>
        <h2 id="walk-title">Checkout trace</h2>
        <Walk aria-label={undefined} aria-labelledby="walk-title" />
      </>,
    );
    expect(screen.getByRole('navigation', { name: 'Relation path Checkout trace' })).toBeVisible();
    unmount();
    render(<Walk aria-label={undefined} />);
    expect(screen.getByRole('navigation', { name: 'Relation path' })).toBeVisible();
  });

  it('UIC-RELATION-COLUMNS-1.5 forwards ref to its root', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<Walk ref={ref} />);
    expect(ref.current).toBe(container.querySelector('.ui-relation-columns'));
  });

  it('UIC-RELATION-COLUMNS-1.1 UIC-RELATION-COLUMNS-1.5 UIC-RELATION-COLUMNS-3.1 shows the item between its upstream and downstream columns', () => {
    const { container } = render(<Walk id="trace" className="mine" data-test="walk" />);
    const root = screen.getByRole('group', { name: 'Trace' });
    expect(root).toHaveClass('ui-relation-columns', 'mine');
    expect(root).toHaveAttribute('id', 'trace');
    expect(root).toHaveAttribute('data-test', 'walk');
    const titles = [...container.querySelectorAll('.ui-relation-columns__column-title')].map(
      (title) => title.textContent,
    );
    expect(titles).toEqual(['Upstream of Requirement 12', 'Item', 'Downstream of Requirement 12']);
    const columns = container.querySelectorAll('.ui-relation-columns__column');
    expect(columns[0]).toHaveAttribute('data-direction', 'upstream');
    expect(columns[0]).toHaveAttribute('data-depth', '1');
    expect(columns[1]).toHaveAttribute('data-direction', 'item');
    expect(rowNames('Item')).toEqual(['Requirement 12']);
    expect(rowNames('Upstream of Requirement 12')).toEqual(['Faster checkout']);
    expect(rowNames('Downstream of Requirement 12')).toEqual(['Design 4', 'Design 5']);
    expect(crumbs()).toEqual(['Requirement 12']);
    expect(screen.getByRole('navigation', { name: 'Relation path Trace' })).toHaveClass(
      'ui-relation-columns__path',
    );
    expectHooksMatchSpec(container, 'RELATION-COLUMNS', {
      slots: [
        'path',
        'columns',
        'column',
        'column-header',
        'column-title',
        'column-count',
        'list',
        'item',
        'item-count',
      ],
      callerAttributes: ['data-test'],
    });
  });

  it('UIC-RELATION-COLUMNS-1.2 counts the items of each column and the items further along', () => {
    render(<Walk />);
    const header = column('Downstream of Requirement 12')
      .closest('.ui-relation-columns__column')
      ?.querySelector('.ui-relation-columns__column-count');
    expect(header).toHaveTextContent('22 items');
    const design = htmlElement(
      within(column('Downstream of Requirement 12')).getAllByRole('row')[0],
    );
    expect(design.querySelector('.ui-relation-columns__item-count')).toHaveTextContent(
      '11 downstream',
    );
    const goal = htmlElement(within(column('Upstream of Requirement 12')).getAllByRole('row')[0]);
    expect(goal.querySelector('.ui-relation-columns__item-count')).toHaveTextContent('00 upstream');
  });

  it('UIC-RELATION-COLUMNS-1.2 shows counts in the provider locale digits', () => {
    const { container } = render(
      <UiProvider locale="ar-EG">
        <Walk />
      </UiProvider>,
    );
    const shown = [
      ...container.querySelectorAll('.ui-relation-columns__column-count [aria-hidden]'),
    ];
    expect(shown.map((count) => count.textContent)).toContain('٢');
  });

  it('UIC-RELATION-COLUMNS-1.2 UIC-PROVIDER-3.3 counts in the language the page switches to', () => {
    const { rerender } = render(
      <UiProvider locale="en-US">
        <Walk getTextValue={getTitle} />
      </UiProvider>,
    );
    expect(screen.getByText('1 downstream')).toBeInTheDocument();
    rerender(
      <UiProvider locale="fr-FR" translation={fr}>
        <Walk getTextValue={getTitle} />
      </UiProvider>,
    );
    expect(screen.queryByText('1 downstream')).not.toBeInTheDocument();
    expect(screen.getByText('1 en aval')).toBeInTheDocument();
  });

  it('UIC-RELATION-COLUMNS-1.3 UIC-RELATION-COLUMNS-1.4 opens the next column on a choice and trims it from the trail', async () => {
    const onPathChange = vi.fn<(path: RelationColumnsPath) => void>();
    render(<Walk onPathChange={onPathChange} />);
    await userEvent.click(
      within(column('Downstream of Requirement 12')).getByRole('row', { name: /Design 4/ }),
    );
    expect(onPathChange).toHaveBeenLastCalledWith({ upstream: [], downstream: ['spec'] });
    expect(rowNames('Downstream of Design 4')).toEqual(['Test 7']);
    await userEvent.click(
      within(column('Downstream of Design 4')).getByRole('row', { name: /Test 7/ }),
    );
    expect(column('Downstream of Test 7')).toHaveAttribute('data-empty', 'true');
    expect(
      column('Downstream of Test 7')
        .closest('.ui-relation-columns__column')
        ?.querySelector('.ui-relation-columns__empty'),
    ).toHaveTextContent('No downstream items');
    await userEvent.click(
      within(column('Upstream of Requirement 12')).getByRole('row', { name: /Faster checkout/ }),
    );
    expect(crumbs()).toEqual(['Faster checkout', 'Requirement 12', 'Design 4', 'Test 7']);
    expect(screen.getByRole('grid', { name: 'Upstream of Faster checkout' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Design 4' }));
    expect(onPathChange).toHaveBeenLastCalledWith({ upstream: ['goal'], downstream: ['spec'] });
    expect(screen.queryByRole('grid', { name: 'Downstream of Test 7' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Requirement 12' }));
    expect(onPathChange).toHaveBeenLastCalledWith({ upstream: [], downstream: [] });
    expect(crumbs()).toEqual(['Requirement 12']);
  });

  it('UIC-RELATION-COLUMNS-1.3 starts an uncontrolled path empty on every change of item', async () => {
    const onPathChange = vi.fn<(path: RelationColumnsPath) => void>();
    const deep = { upstream: [], downstream: ['spec', 'test'] };
    const { rerender } = render(<Walk defaultPath={deep} onPathChange={onPathChange} />);
    expect(crumbs()).toEqual(['Requirement 12', 'Design 4', 'Test 7']);
    const renamed = { ...entryOf('need'), title: 'Requirement 12b' };
    rerender(<Walk item={renamed} defaultPath={deep} onPathChange={onPathChange} />);
    expect(crumbs()).toEqual(['Requirement 12b', 'Design 4', 'Test 7']);
    rerender(<Walk item={entryOf('goal')} defaultPath={deep} onPathChange={onPathChange} />);
    expect(crumbs()).toEqual(['Faster checkout']);
    rerender(<Walk defaultPath={deep} onPathChange={onPathChange} />);
    expect(crumbs()).toEqual(['Requirement 12']);
    expect(onPathChange).not.toHaveBeenCalled();
    await userEvent.click(
      within(column('Downstream of Requirement 12')).getByRole('row', { name: /Design 5/ }),
    );
    expect(onPathChange).toHaveBeenLastCalledWith({ upstream: [], downstream: ['plan'] });
    rerender(<Walk item={entryOf('goal')} onPathChange={onPathChange} />);
    rerender(<Walk onPathChange={onPathChange} />);
    expect(crumbs()).toEqual(['Requirement 12']);
  });

  it('UIC-RELATION-COLUMNS-1.3 tells numeric and text item keys apart', () => {
    const { rerender } = render(walkTyped(1));
    expect(crumbs()).toEqual(['Item 1', 'Item 2']);
    rerender(walkTyped('1'));
    rerender(walkTyped(1));
    expect(crumbs()).toEqual(['Item 1']);
  });

  it('UIC-RELATION-COLUMNS-1.3 keeps a numeric NaN key in the path and as the current item', () => {
    const fruit = { id: 1, title: 'Fruit' };
    const unknown = { id: Number.NaN, title: 'Unknown' };
    const walk = (item: typeof fruit) => (
      <RelationColumns
        aria-label="Produce"
        item={item}
        getTextValue={(entry) => entry.title}
        getRelated={(entry, direction) =>
          entry.id === 1 && direction === 'downstream' ? [unknown] : []
        }
        defaultPath={{ upstream: [], downstream: [Number.NaN] }}
      />
    );
    const { rerender, unmount } = render(walk(unknown));
    rerender(walk({ ...unknown, title: 'Unassigned' }));
    expect(crumbs()).toEqual(['Unassigned']);
    unmount();
    render(walk(fruit));
    expect(crumbs()).toEqual(['Fruit', 'Unknown']);
  });

  it('UIC-RELATION-COLUMNS-1.3 keeps a controlled path across a change of item', () => {
    const controlled = { upstream: [], downstream: ['plan'] };
    const { rerender } = render(<Walk path={controlled} />);
    rerender(<Walk item={entryOf('goal')} path={controlled} />);
    rerender(<Walk path={controlled} />);
    expect(crumbs()).toEqual(['Requirement 12', 'Design 5']);
  });

  it('UIC-RELATION-COLUMNS-1.3 follows a controlled path', () => {
    render(<Walk path={{ upstream: [], downstream: ['plan'] }} />);
    expect(screen.getByRole('grid', { name: 'Downstream of Design 5' })).toBeInTheDocument();
    expect(
      within(column('Downstream of Requirement 12')).getByRole('row', { name: /Design 5/ }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-RELATION-COLUMNS-1.6 starts the walk again from an activated item', async () => {
    const onPathChange = vi.fn<(path: RelationColumnsPath) => void>();
    render(<Recentring onPathChange={onPathChange} />);
    const design = within(column('Downstream of Requirement 12')).getByRole('row', {
      name: /Design 4/,
    });
    await userEvent.click(design);
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('grid', { name: 'Item' })).toHaveTextContent('Design 4');
    expect(rowNames('Downstream of Design 4')).toEqual(['Test 7']);
    expect(screen.queryByRole('grid', { name: 'Downstream of Test 7' })).not.toBeInTheDocument();
  });

  it('UIC-RELATION-COLUMNS-2.1 moves between items and columns with the arrow keys', async () => {
    render(<Walk defaultPath={{ upstream: [], downstream: ['plan'] }} />);
    await userEvent.click(within(column('Item')).getByRole('row'));
    await userEvent.keyboard('{ArrowRight}');
    expect(
      within(column('Downstream of Requirement 12')).getByRole('row', { name: /Design 5/ }),
    ).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(
      within(column('Downstream of Requirement 12')).getByRole('row', { name: /Design 4/ }),
    ).toHaveFocus();
    expect(rowNames('Downstream of Design 4')).toEqual(['Test 7']);
    await userEvent.keyboard('{ArrowRight}');
    expect(
      within(column('Downstream of Design 4')).getByRole('row', { name: /Test 7/ }),
    ).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(within(column('Upstream of Requirement 12')).getByRole('row')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(within(column('Upstream of Requirement 12')).getByRole('row')).toHaveFocus();
  });

  it('UIC-RELATION-COLUMNS-2.1 moves focus to the deepest column left when the path shortens', () => {
    const { rerender } = render(walkTo(['spec']));
    act(() =>
      within(column('Downstream of Design 4'))
        .getByRole('row', { name: /Test 7/ })
        .focus(),
    );
    rerender(walkTo([]));
    expect(screen.queryByRole('grid', { name: 'Downstream of Design 4' })).not.toBeInTheDocument();
    expect(
      within(column('Downstream of Requirement 12')).getByRole('row', { name: /Design 4/ }),
    ).toHaveFocus();
  });

  it('UIC-RELATION-COLUMNS-2.1 leaves focus elsewhere when the path shortens', async () => {
    const { rerender } = render(walkBesideButton(['spec']));
    act(() =>
      within(column('Downstream of Design 4'))
        .getByRole('row', { name: /Test 7/ })
        .focus(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    rerender(walkBesideButton([]));
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('UIC-RELATION-COLUMNS-2.1 mirrors the arrow keys in right-to-left text', async () => {
    render(
      <UiProvider locale="ar-EG">
        <Walk />
      </UiProvider>,
    );
    await userEvent.click(within(column('Item')).getByRole('row'));
    await userEvent.keyboard('{ArrowLeft}');
    expect(within(column('Downstream of Requirement 12')).getAllByRole('row')[0]).toHaveFocus();
  });
});
