import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { Button } from '../button/button.js';
import { Table } from './table.js';
import { useTableEditHistory } from './table-edit-history.js';
import type { TableEditAnswer } from './table-edit-refusal.js';
import type { TableCellValue, TableColumn } from './table-rows.js';
import type { TableCellEdit } from './use-cell-editing.js';

interface Item {
  id: string;
  name: string;
}

const columns: TableColumn<Item>[] = [{ id: 'name', header: 'Name', allowsEditing: true }];

type Answer = (value: TableCellValue, apply: () => void) => TableEditAnswer;

/** One editable cell holding Apple, whose host answers each report through `answer`. */
function Sheet({
  answer,
  onReport,
}: {
  answer: Answer;
  onReport?: (value: TableCellValue) => void;
}) {
  const [rows, setRows] = useState<Item[]>([{ id: 'a', name: 'Apple' }]);
  const history = useTableEditHistory();
  const change = (edits: readonly TableCellEdit<Item>[]) => {
    const value = edits[0]?.value;
    onReport?.(value);
    return answer(value, () => setRows([{ id: 'a', name: String(value) }]));
  };
  return (
    <>
      <Button isDisabled={!history.canUndo} onPress={history.undo}>
        Undo
      </Button>
      <Button isDisabled={!history.canRedo} onPress={history.redo}>
        Redo
      </Button>
      <Table
        aria-label="Items"
        rows={rows}
        columns={columns}
        editHistory={history}
        onCellsChange={change}
      />
    </>
  );
}

const cell = () => htmlElement(screen.getByRole('grid').querySelector('.ui-table__cell'));
const button = (name: string) => screen.getByRole('button', { name });

async function enter(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.dblClick(cell());
  const input = within(cell()).getByRole('textbox');
  await user.clear(input);
  await user.type(input, `${text}{Enter}`);
}

/** A host that applies every value it accepts and refuses `refused` now. */
const refusing =
  (...refused: string[]): Answer =>
  (value, apply) => {
    if (refused.includes(String(value))) return false;
    apply();
    return true;
  };

/** A host that applies or refuses each report only when the test settles it, in any order. */
function createLateHost() {
  const reports: { settle: (isAccepted: boolean) => void }[] = [];
  const answer: Answer = (_value, apply) =>
    new Promise<boolean>((resolve) => {
      const settle = (isAccepted: boolean) => {
        if (isAccepted) apply();
        resolve(isAccepted);
      };
      reports.push({ settle });
    });
  const settle = (index: number, isAccepted: boolean) =>
    act(async () => {
      reports[index]?.settle(isAccepted);
      await Promise.resolve();
    });
  return { answer, settle };
}

// Full React Aria tables driven by userEvent are slow in jsdom on a busy machine.
describe('Table edits the host refuses', { timeout: 15_000 }, () => {
  it('UIC-TABLE-17.4 undoes past a refused value to the one the cell held', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(<Sheet answer={refusing('Bad')} onReport={onReport} />);
    await enter(user, 'Bad');
    expect(cell()).toHaveTextContent('Apple');
    expect(button('Undo')).toBeDisabled();
    await enter(user, 'Good');
    await user.click(button('Undo'));
    expect(cell()).toHaveTextContent('Apple');
    expect(onReport.mock.calls).toEqual([['Bad'], ['Good'], ['Apple']]);
    expect(button('Undo')).toBeDisabled();
  });

  it('UIC-TABLE-17.4 leaves a rejection the host handles to the host', async () => {
    const user = userEvent.setup();
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    const onFailed = vi.fn();
    const saveInVain = () => {
      const saved = Promise.reject(new Error('offline'));
      saved.catch(onFailed);
      return saved;
    };
    render(<Sheet answer={saveInVain} />);
    await enter(user, 'Pear');
    // Node reports an unhandled rejection after the microtasks of a turn.
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 0);
        }),
    );
    process.off('unhandledRejection', onUnhandled);
    expect(onFailed).toHaveBeenCalledOnce();
    expect(onUnhandled).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-17.4 keeps the undone entries when it refuses a new edit', async () => {
    const user = userEvent.setup();
    render(<Sheet answer={refusing('Bad')} />);
    await enter(user, 'Good');
    await user.click(button('Undo'));
    await enter(user, 'Bad');
    await user.click(button('Redo'));
    expect(cell()).toHaveTextContent('Good');
  });

  it('UIC-TABLE-17.4 records a value refused before once the host accepts it', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Sheet answer={refusing('Bad')} />);
    await enter(user, 'Bad');
    rerender(<Sheet answer={refusing()} />);
    await enter(user, 'Bad');
    expect(cell()).toHaveTextContent('Bad');
    await user.click(button('Undo'));
    expect(cell()).toHaveTextContent('Apple');
  });

  it('UIC-TABLE-17.4 drops an undo the host refuses and moves past it at the next press', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Sheet answer={refusing()} />);
    await enter(user, 'Pear');
    await enter(user, 'Plum');
    rerender(<Sheet answer={refusing('Pear')} />);
    await user.click(button('Undo'));
    expect(cell()).toHaveTextContent('Plum');
    expect(button('Redo')).toBeDisabled();
    await user.click(button('Undo'));
    expect(cell()).toHaveTextContent('Apple');
    await user.click(button('Redo'));
    expect(cell()).toHaveTextContent('Plum');
  });

  it('UIC-TABLE-17.4 takes an edit back when the promise of the host refuses it', async () => {
    const user = userEvent.setup();
    const host = createLateHost();
    const onReport = vi.fn();
    render(<Sheet answer={host.answer} onReport={onReport} />);
    await enter(user, 'Bad');
    await enter(user, 'Good');
    await host.settle(0, false);
    await host.settle(1, true);
    expect(cell()).toHaveTextContent('Good');
    await user.click(button('Undo'));
    expect(onReport).toHaveBeenLastCalledWith('Apple');
    expect(button('Undo')).toBeDisabled();
    await host.settle(2, true);
    expect(cell()).toHaveTextContent('Apple');
  });

  it('UIC-TABLE-17.4 takes a redo back when the promise of the host refuses it', async () => {
    const user = userEvent.setup();
    const host = createLateHost();
    render(<Sheet answer={host.answer} />);
    await enter(user, 'Pear');
    await host.settle(0, true);
    await user.click(button('Undo'));
    await host.settle(1, true);
    await user.click(button('Redo'));
    await host.settle(2, false);
    expect(cell()).toHaveTextContent('Apple');
    expect(button('Undo')).toBeDisabled();
    expect(button('Redo')).toBeDisabled();
  });
});
