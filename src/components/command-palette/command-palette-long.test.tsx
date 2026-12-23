import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { countCommits, totalDrawn } from '../../../test/render-counts.js';
import { CommandPalette, type CommandPaletteEntry } from './command-palette.js';

function commands(count: number): CommandPaletteEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `c${index}`,
    label: `Command ${index}`,
  }));
}

function list() {
  return within(screen.getByRole('dialog')).getByRole('menu');
}

describe('CommandPalette long lists', () => {
  // A 560 by 320 list whose rows measure 32 pixels, as React Aria's virtualizer reads them. Which
  // rows a virtualized list draws is checked in the browser (`e2e/command-palette.spec.ts`).
  beforeEach(() => {
    stubElementSize(560, 320);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(32);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(560);
  });

  it('UIC-COMMAND-PALETTE-2.9 virtualizes a page of more than 100 commands while the text narrows it', async () => {
    const user = userEvent.setup();
    render(<CommandPalette defaultOpen items={commands(150)} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('data-virtualized', 'true');
    const menu = list();
    await user.keyboard('Command 12');
    // The same list narrows: Command 12 and 120 to 129 as a phrase, then Command 112 by its words.
    expect(dialog).toHaveAttribute('data-virtualized', 'true');
    expect(list()).toBe(menu);
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(12);
  });

  it('UIC-COMMAND-PALETTE-2.9 renders every command at 100 or with virtualized={false}', () => {
    const { unmount } = render(<CommandPalette defaultOpen items={commands(100)} />);
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-virtualized');
    expect(within(list()).getAllByRole('menuitem')).toHaveLength(100);
    unmount();
    render(<CommandPalette defaultOpen items={commands(300)} virtualized={false} />);
    expect(within(list()).getAllByRole('menuitem')).toHaveLength(300);
  });

  it('UIC-COMMAND-PALETTE-2.9 keeps the menu and its highlight when commands arrive past 100', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CommandPalette defaultOpen items={commands(100)} />);
    const search = screen.getByRole('searchbox');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    const menu = list();
    const highlighted = search.getAttribute('aria-activedescendant');
    expect(highlighted).toBeTruthy();
    rerender(<CommandPalette defaultOpen items={commands(101)} />);
    expect(list()).toBe(menu);
    expect(search).toHaveAttribute('aria-activedescendant', highlighted);
    expect(document.getElementById(highlighted ?? '')).toBeInTheDocument();
  });

  it('UIC-COMMAND-PALETTE-2.9 ranks the commands again only when the page or the text changes', async () => {
    const user = userEvent.setup();
    const items = commands(300);
    const filter = vi.fn((text: string, input: string) => text.includes(input));
    const { rerender } = render(<CommandPalette defaultOpen items={items} filter={filter} />);
    await user.keyboard('Command 1');
    const ranked = filter.mock.calls.length;
    expect(ranked).toBeGreaterThan(0);
    rerender(<CommandPalette defaultOpen items={items} filter={filter} />);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(filter).toHaveBeenCalledTimes(ranked);
    await user.keyboard('2');
    expect(filter.mock.calls.length).toBeGreaterThan(ranked);
  });

  it('UIC-COMMAND-PALETTE-2.9 draws only the rows in view when its owner renders or a key narrows 10,000 commands', async () => {
    const items = commands(10_000);
    const onAction = vi.fn();
    const { rerender } = render(<CommandPalette defaultOpen items={items} onAction={onAction} />);
    const counts = await countCommits(() =>
      rerender(<CommandPalette defaultOpen items={items} onAction={onAction} />),
    );
    // About 120 for the dialog, the field and the rows in view, whatever the number of commands.
    expect(totalDrawn(counts)).toBeLessThan(200);
    const user = userEvent.setup();
    const typed = await countCommits(() => user.keyboard('m'));
    expect(screen.getByRole('searchbox')).toHaveValue('m');
    // The rows in view draw their new highlight; the commands out of view are not drawn.
    expect(totalDrawn(typed)).toBeLessThan(400);
  });
});
