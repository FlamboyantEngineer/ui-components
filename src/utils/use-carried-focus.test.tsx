import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useCarriedFocus } from './use-carried-focus.js';

interface ListProps {
  mode: string;
  keys: readonly string[];
}

/** Lets `count` animation frames pass. */
const passFrames = (count: number) =>
  act(
    () =>
      new Promise<void>((done) => {
        let frames = 0;
        const next = () => {
          frames += 1;
          if (frames > count) done();
          else requestAnimationFrame(next);
        };
        requestAnimationFrame(next);
      }),
  );

/** A collection whose items carry `data-key`, mounted afresh for each mode. */
function List({ mode, keys }: ListProps) {
  const ref = useCarriedFocus<HTMLDivElement>(mode);
  return (
    <div>
      <div ref={ref} key={mode} role="listbox" aria-label="Items">
        {keys.map((key) => (
          <div key={key} role="option" aria-selected={false} data-key={key} tabIndex={-1}>
            {key}
          </div>
        ))}
      </div>
      <p>Blank page</p>
    </div>
  );
}

/** Rows with two controls each, mounted afresh for each mode. */
function Rows({ mode }: { mode: string }) {
  const ref = useCarriedFocus<HTMLDivElement>(mode);
  return (
    <div ref={ref} key={mode} role="grid" aria-label="Rows">
      {['a', 'b'].map((key) => (
        <div key={key} role="row" data-key={key} tabIndex={-1}>
          <span role="gridcell">
            <button type="button">Edit {key}</button>
            <button type="button">Remove {key}</button>
          </span>
        </div>
      ))}
    </div>
  );
}

describe('useCarriedFocus', () => {
  it('UIC-TABLE-7.3 refocuses the item that held focus when the collection mounts afresh, without scrolling', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<List mode="plain" keys={['a', 'b']} />);
    await user.click(screen.getByRole('option', { name: 'b' }));
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    rerender(<List mode="virtual" keys={['a', 'b']} />);
    expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('UIC-TABLE-7.3 forgets the item when the reader presses on blank content', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<List mode="plain" keys={['a', 'b']} />);
    await user.click(screen.getByRole('option', { name: 'b' }));
    await user.click(screen.getByText('Blank page'));
    expect(document.body).toHaveFocus();
    rerender(<List mode="virtual" keys={['a', 'b']} />);
    await act(() => Promise.resolve());
    expect(screen.getByRole('option', { name: 'b' })).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });

  it('UIC-TABLE-7.3 leaves focus on the item that took it once the old one is drawn late', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<List mode="plain" keys={['a', 'b']} />);
    await user.click(screen.getByRole('option', { name: 'b' }));
    rerender(<List mode="virtual" keys={['a']} />);
    await passFrames(12);
    rerender(<List mode="virtual" keys={['a', 'b']} />);
    // The observer would answer the drawn item in a microtask.
    await act(() => Promise.resolve());
    expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
  });

  it('UIC-LIST-ROW-3.6 focuses the next item when the focused one is gone, else the one before', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<List mode="plain" keys={['a', 'b', 'c']} />);
    await user.click(screen.getByRole('option', { name: 'b' }));
    rerender(<List mode="virtual" keys={['a', 'c']} />);
    expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
    rerender(<List mode="plain" keys={['a']} />);
    expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
  });

  it('UIC-LIST-ROW-3.6 focuses the control that held focus, not its row', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Rows mode="plain" />);
    await user.click(screen.getByRole('button', { name: 'Remove b' }));
    rerender(<Rows mode="virtual" />);
    expect(screen.getByRole('button', { name: 'Remove b' })).toHaveFocus();
  });
});
