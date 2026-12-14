import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ActionRow } from '../components/action-row/action-row.js';
import { Button } from '../components/button/button.js';
import { PinInput } from '../components/pin-input/pin-input.js';
import { SelectField } from '../components/select-field/select-field.js';
import { TextField } from '../components/text-field/text-field.js';
import { ToolbarRow } from '../components/toolbar-row/toolbar-row.js';
import { UiProvider } from '../core/provider.js';

const toolbars = {
  ToolbarRow: (children: ReactNode) => <ToolbarRow aria-label="Tools">{children}</ToolbarRow>,
};

describe('text controls inside toolbars', () => {
  it.each(Object.entries(toolbars))(
    'UIC-TOOLBAR-ROW-1.1 keeps the caret keys of a text field in a %s until the caret reaches an end',
    async (_name, toolbar) => {
      const user = userEvent.setup();
      render(
        <>
          {toolbar(
            <>
              <button type="button">Bold</button>
              <TextField label="Find" defaultValue="pear" />
              <button type="button">Next</button>
            </>,
          )}
        </>,
      );
      const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Find' });
      await user.click(field);
      await user.keyboard('{End}{ArrowLeft}');
      expect(field).toHaveFocus();
      expect(field.selectionStart).toBe(3);
      await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
      expect(field).toHaveFocus();
      expect(field.selectionStart).toBe(2);
      await user.keyboard('{End}{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(field).toHaveFocus();
      await user.keyboard('{Home}{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Bold' })).toHaveFocus();
    },
  );

  it('UIC-TOOLBAR-ROW-1.1 leaves a right-to-left field from the end its caret faces', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="he-IL">
        <div dir="rtl">
          <ToolbarRow aria-label="Tools">
            <button type="button">Bold</button>
            <TextField label="Find" defaultValue="abc" />
            <button type="button">Next</button>
          </ToolbarRow>
        </div>
      </UiProvider>,
    );
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Find' });
    await user.click(field);
    // At the start of right-to-left text, Left moves the caret into the text.
    await user.keyboard('{Home}{ArrowLeft}');
    expect(field).toHaveFocus();
    // At its end, Left leaves for the tool on that side.
    await user.keyboard('{End}{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(field).toHaveFocus();
    await user.keyboard('{End}{ArrowRight}');
    expect(field).toHaveFocus();
    await user.keyboard('{Home}{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveFocus();
  });

  it('UIC-TOOLBAR-ROW-1.1 leaves the arrows between PIN cells to the PIN input', async () => {
    const user = userEvent.setup();
    render(
      <ToolbarRow aria-label="Tools">
        <PinInput label="Code" length={3} defaultValue="123" />
        <button type="button">Send</button>
      </ToolbarRow>,
    );
    const cells = screen.getAllByRole('textbox');
    await user.click(requireCell(cells, 0));
    await user.keyboard('{ArrowRight}');
    expect(requireCell(cells, 1)).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(requireCell(cells, 2)).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(requireCell(cells, 1)).toHaveFocus();
  });
});

const styles = [
  { id: 'body', label: 'Body' },
  { id: 'title', label: 'Title' },
  { id: 'heading', label: 'Heading' },
];

describe('pickers inside toolbars', () => {
  it('UIC-TOOLBAR-ROW-1.1 moves along the row past a closed select without changing its value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ToolbarRow aria-label="Tools">
        <button type="button">Bold</button>
        <SelectField label="Style" options={styles} defaultValue="body" onChange={onChange} />
        <button type="button">Italic</button>
      </ToolbarRow>,
    );
    const field = screen.getByRole('button', { name: /Style$/ });
    await user.click(screen.getByRole('button', { name: 'Bold' }));
    await user.keyboard('{ArrowRight}');
    expect(field).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Bold' })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveTextContent('Body');
  });

  it('UIC-TOOLBAR-ROW-1.1 changes a select in a toolbar only from its open list', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ToolbarRow aria-label="Tools">
        <SelectField label="Style" options={styles} defaultValue="body" onChange={onChange} />
        <button type="button">Italic</button>
      </ToolbarRow>,
    );
    const field = screen.getByRole('button', { name: /Style$/ });
    field.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('title');
    // The closing popover hands focus back to the trigger in the next animation frame.
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('UIC-TOOLBAR-ROW-1.2 keeps Left and Right from a select across a vertical toolbar', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ToolbarRow aria-label="Tools" orientation="vertical">
        <SelectField label="Style" options={styles} defaultValue="body" onChange={onChange} />
        <button type="button">Italic</button>
      </ToolbarRow>,
    );
    const field = screen.getByRole('button', { name: /Style$/ });
    field.focus();
    await user.keyboard('{ArrowRight}{ArrowLeft}');
    expect(field).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-TOOLBAR-ROW-1.1 moves along the row past a native select', async () => {
    const user = userEvent.setup();
    render(
      <ToolbarRow aria-label="Tools">
        <SelectField mode="native" label="Style" options={styles} defaultValue="body" />
        <button type="button">Italic</button>
      </ToolbarRow>,
    );
    const field = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Style' });
    field.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveFocus();
    expect(field.value).toBe('body');
  });
});

function requireCell(cells: HTMLElement[], index: number): HTMLElement {
  const cell = cells[index];
  if (!cell) throw new Error(`No cell ${index}`);
  return cell;
}

for (const kind of ['toolbar', 'actions'] as const) {
  it(`UIC-TOOLBAR-ROW-1.1 UIC-ACTION-ROW-2.4 keeps pointer entry on its target and restores keyboard entry (${kind})`, async () => {
    const user = userEvent.setup();
    const press = vi.fn();
    render(
      <>
        <TextField label="Outside note" />
        {kind === 'toolbar' ? (
          <ToolbarRow aria-label="Entry actions">
            <Button>First</Button>
            <Button>Middle</Button>
            <Button onPress={press}>Last</Button>
          </ToolbarRow>
        ) : (
          <ActionRow
            role="toolbar"
            aria-label="Entry actions"
            actions={[
              { id: 'first', label: 'First', onPress: () => {} },
              { id: 'middle', label: 'Middle', onPress: () => {} },
              { id: 'last', label: 'Last', onPress: press },
            ]}
          />
        )}
      </>,
    );
    const note = screen.getByRole('textbox', { name: 'Outside note' });
    expect(screen.getByRole('toolbar', { name: 'Entry actions' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    const last = screen.getByRole('button', { name: /^Last$/ });
    await user.click(screen.getByRole('button', { name: /^First$/ }));
    await user.click(note);
    await user.type(note, 'Draft');
    await user.click(last);
    expect(last).toHaveFocus();
    expect(press).toHaveBeenCalledTimes(1);
    expect(note).toHaveValue('Draft');
    await user.click(note);
    await user.tab();
    expect(last).toHaveFocus();
    const middle = screen.getByRole('button', { name: /^Middle$/ });
    await user.click(middle);
    await user.tab({ shift: true });
    expect(note).toHaveFocus();
    await user.tab();
    expect(middle).toHaveFocus();
  });
}
