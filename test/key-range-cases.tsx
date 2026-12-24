import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { expect, vi } from 'vitest';
import type { Key, Selection } from '../src/core/props.js';

/** Rows whose keys differ only in their type or their white space. */
const alikeRows: Array<{ id: Key; name: string }> = [
  { id: 1, name: 'Numeric' },
  { id: '1', name: 'Textual' },
  { id: 'a b', name: 'Spaced' },
  { id: 'a-b', name: 'Dashed' },
  { id: 'ab', name: 'Compact' },
];

/** A collection labelled "Keys", in replace mode, keeps its Shift range while a caller controls it. */
export async function expectControlledKeyRange(
  renderCollection: (props: {
    'aria-label': string;
    rows: typeof alikeRows;
    selectionMode: 'multiple';
    selectionBehavior: 'replace';
    selectedKeys: Selection;
    onSelectionChange: (keys: Selection) => void;
  }) => ReactElement,
) {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  function Controlled() {
    const [selected, setSelected] = useState<Selection>(new Set());
    return renderCollection({
      'aria-label': 'Keys',
      rows: alikeRows,
      selectionMode: 'multiple',
      selectionBehavior: 'replace',
      selectedKeys: selected,
      onSelectionChange: (keys) => {
        setSelected(keys);
        onSelectionChange(keys);
      },
    });
  }
  render(<Controlled />);
  await user.click(screen.getByRole('row', { name: 'Numeric' }));
  await user.keyboard('{Shift>}');
  await user.click(screen.getByRole('row', { name: 'Compact' }));
  await user.keyboard('{/Shift}');
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set([1, '1', 'a b', 'a-b', 'ab']));
}
