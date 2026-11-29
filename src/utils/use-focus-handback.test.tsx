import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useFocusHandback } from './use-focus-handback.js';

function Editor() {
  const input = useRef<HTMLInputElement>(null);
  const { ref, request } = useFocusHandback(() => input.current?.focus());
  return (
    <>
      <input aria-label="Editor" ref={input} />
      <div ref={ref}>
        <button type="button">Tools</button>
      </div>
      <button type="button" onClick={request}>
        Insert
      </button>
      <button type="button">Other control</button>
    </>
  );
}

describe('editor focus after an overlay closes', () => {
  it('UIC-MESSAGE-COMPOSER-5.3 UIC-RICH-TEXT-EDITOR-6.2 returns focus when the overlay closes after a delayed frame', async () => {
    const user = userEvent.setup();
    render(<Editor />);
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2500);
    screen.getByRole('button', { name: 'Tools' }).focus();
    expect(screen.getByRole('textbox', { name: 'Editor' })).toHaveFocus();
  });

  it('UIC-RICH-TEXT-EDITOR-6.2 UIC-RICH-TEXT-EDITOR-8.3 lets the toolbar handle the returning focus before passing it to the editor', async () => {
    const user = userEvent.setup();
    render(<Editor />);
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    const tools = screen.getByRole('button', { name: 'Tools' });
    // The toolbar focuses its current button as it receives focus.
    tools.addEventListener('focusin', () => tools.focus(), { once: true });
    tools.focus();
    expect(screen.getByRole('textbox', { name: 'Editor' })).toHaveFocus();
  });

  it('UIC-MESSAGE-COMPOSER-5.3 gives way to a newer focus move before the overlay returns focus', async () => {
    const user = userEvent.setup();
    render(<Editor />);
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    screen.getByRole('button', { name: 'Other control' }).focus();
    const tools = screen.getByRole('button', { name: 'Tools' });
    tools.focus();
    expect(tools).toHaveFocus();
  });

  it('UIC-MESSAGE-COMPOSER-5.3 lets the reader focus the trigger directly after requesting a return', async () => {
    const user = userEvent.setup();
    render(<Editor />);
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    const tools = screen.getByRole('button', { name: 'Tools' });
    await user.click(tools);
    expect(tools).toHaveFocus();
  });

  it('UIC-MESSAGE-COMPOSER-5.3 lets the reader tab to the trigger after requesting a return', async () => {
    const user = userEvent.setup();
    render(<Editor />);
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Tools' })).toHaveFocus();
  });
});
