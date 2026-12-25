import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { applyBoardMove, applyColumnMove, Board } from '../components/board/index.js';
import { ConditionBuilder, type ConditionGroup } from '../components/condition-builder/index.js';
import { applyTableMove, Table } from '../components/table/index.js';
import { Tabs, TabsList, TabsTrigger } from '../components/tabs/index.js';
import { Tree } from '../components/tree/index.js';
import { es } from '../core/locales/es.js';
import { UiProvider } from '../core/provider.js';
import { placeBeside } from './list-moves.js';
import { REANNOUNCE_MARK } from './reannounce.js';
import { applyTreeMove, type TreeMove } from './tree-reorder.js';

interface Place {
  id: string;
  name: string;
  children?: readonly Place[];
}
const places: readonly Place[] = [
  { id: 'asia', name: 'Asia', children: [{ id: 'japan', name: 'Japan' }] },
  { id: 'france', name: 'France' },
  { id: 'spain', name: 'Spain' },
];

function PlaceTree({ onMove }: { onMove?: (move: TreeMove) => void }) {
  const [items, setItems] = useState(places);
  return (
    <Tree
      aria-label="Places"
      items={items}
      getTextValue={(place) => place.name}
      reorder={{
        canMoveInto: () => true,
        onMove: onMove ?? ((move) => setItems((current) => applyTreeMove(current, move))),
      }}
    />
  );
}

const readStatus = () =>
  screen.getAllByRole('status').map((region) => region.textContent.replaceAll(REANNOUNCE_MARK, ''));
const expectStatus = (text: string) => waitFor(() => expect(readStatus()).toContain(text));
const focusOn = (element: HTMLElement) => act(() => element.focus());

it('UIC-TREE-REORDER-1.3 announces where a tree row went, its new parent included', async () => {
  const user = userEvent.setup();
  render(<PlaceTree />);
  const row = (name: string) => screen.getByRole('row', { name });
  focusOn(row('France'));
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
  await expectStatus('France moved to position 3 of 3');
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
  await expectStatus('France moved to position 2 of 3');
  await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  await expectStatus('France moved to Asia, position 2');
  await waitFor(() => expect(row('France')).toHaveFocus());
  await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
  await expectStatus('France moved to the top level, position 2');
});

it('UIC-TREE-REORDER-1.3 announces nothing for a move the owner turns down', async () => {
  const user = userEvent.setup();
  const onMove = vi.fn();
  render(<PlaceTree onMove={onMove} />);
  focusOn(screen.getByRole('row', { name: 'France' }));
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
  expect(onMove).toHaveBeenCalledOnce();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

function PlaceTable() {
  const [rows, setRows] = useState(places);
  return (
    <Table
      aria-label="Places"
      columns={[
        { id: 'name', header: 'Name', isRowHeader: true, allowsReordering: true },
        { id: 'code', header: 'Code', renderCell: (place) => place.id, allowsReordering: true },
      ]}
      rows={rows}
      reorder={{ onMove: (move) => setRows((current) => applyTableMove(current, move)) }}
    />
  );
}

it('UIC-TABLE-5.3 UIC-TABLE-8.5 announces where a table row and a column went', async () => {
  const user = userEvent.setup();
  render(<PlaceTable />);
  focusOn(screen.getByRole('row', { name: 'France' }));
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
  await expectStatus('France moved to position 1 of 3');
  focusOn(screen.getByRole('columnheader', { name: 'Name' }));
  await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  await expectStatus('Name moved to position 2 of 2');
});

function TaskBoard() {
  const [items, setItems] = useState([
    { id: 'soup', name: 'Make soup', column: 'todo' },
    { id: 'bread', name: 'Bake bread', column: 'todo' },
  ]);
  const [columns, setColumns] = useState([
    { id: 'todo', title: 'To do' },
    { id: 'done', title: 'Done' },
  ]);
  return (
    <Board
      aria-label="Kitchen"
      columns={columns}
      items={items}
      getColumn={(task) => task.column}
      getTextValue={(task) => task.name}
      renderCard={(task) => task.name}
      reorder={{
        onMove: (move) =>
          setItems((current) =>
            applyBoardMove(current, move, (task, { column }) => ({
              ...task,
              column: String(column),
            })),
          ),
      }}
      onColumnMove={(move) => setColumns((current) => applyColumnMove(current, move))}
    />
  );
}

it('UIC-BOARD-2.3 UIC-BOARD-3.2 announces where a card and a column went', async () => {
  const user = userEvent.setup();
  render(<TaskBoard />);
  const card = () => screen.getByRole('row', { name: 'Make soup' });
  focusOn(card());
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
  await expectStatus('Make soup moved to position 2 of 2');
  await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  await expectStatus('Make soup moved to Done, position 1');
  // A key press ends the card move's focus retries, as the reader's next key would.
  await user.keyboard('{Shift}');
  focusOn(screen.getByRole('button', { name: 'Move column To do' }));
  await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  await expectStatus('To do moved to position 2 of 2');
});

it('UIC-TABS-3.4 announces where a tab went, in the language of the provider', async () => {
  const user = userEvent.setup();
  function Reorderable() {
    const [tabs, setTabs] = useState([{ id: 'one' }, { id: 'two' }]);
    return (
      <Tabs defaultSelectedKey="one">
        <TabsList
          aria-label="Views"
          reorder={{
            onMove: ({ key, targetKey, position }) =>
              setTabs((current) => [
                ...placeBeside(current, { keys: [key], targetKey, position }, (tab) => tab.id),
              ]),
          }}
        >
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} id={tab.id}>
              {tab.id}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    );
  }
  render(
    <UiProvider translation={es}>
      <Reorderable />
    </UiProvider>,
  );
  await user.click(screen.getByRole('tab', { name: 'one' }));
  await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  await expectStatus('one movido a la posición 2 de 2');
});

it('UIC-CONDITION-BUILDER-3.2 announces where a rule went, by the keys and by its menu', async () => {
  const user = userEvent.setup();
  const rule = (id: string) =>
    ({ type: 'rule', id, field: 'title', operator: 'contains', value: id }) as const;
  const value: ConditionGroup = {
    type: 'group',
    id: 'root',
    combinator: 'and',
    rules: [rule('a'), rule('b')],
  };
  render(
    <ConditionBuilder
      fields={[{ id: 'title', label: 'Title', type: 'text' }]}
      defaultValue={value}
    />,
  );
  const actions = (name: string) =>
    within(screen.getByRole('group', { name })).getByRole('button', { name: 'Actions' });
  focusOn(actions('Rule 1'));
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
  await expectStatus('Rule 1 moved to position 2 of 2');
  await user.click(actions('Rule 2'));
  await user.click(await screen.findByRole('menuitem', { name: 'Move up' }));
  await expectStatus('Rule 2 moved to position 1 of 2');
});
