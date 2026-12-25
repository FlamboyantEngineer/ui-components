import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FloatingToolbar, type FloatingToolbarProps } from './floating-toolbar.js';

function Host(props: Partial<FloatingToolbarProps>) {
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={anchor} type="button">
        Text
      </button>
      <FloatingToolbar isOpen triggerRef={anchor} aria-label="Actions" {...props}>
        {props.children ?? (
          <>
            <button type="button">First</button>
            <button type="button">Second</button>
          </>
        )}
      </FloatingToolbar>
    </>
  );
}

/** A target box inside the viewport. */
function targetInView() {
  return new DOMRect(10, 20, 30, 10);
}

describe('FloatingToolbar', () => {
  it('UIC-FLOATING-TOOLBAR-1.1 opens without taking focus, and stays closed while not open', async () => {
    const { rerender } = render(<Host isOpen={false} />);
    expect(screen.queryByRole('toolbar', { name: 'Actions' })).not.toBeInTheDocument();
    screen.getByRole('button', { name: 'Text' }).focus();
    rerender(<Host getTargetRect={() => new DOMRect(10, 20, 30, 10)} targetKey="a" />);
    expect(await screen.findByRole('toolbar', { name: 'Actions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Text' })).toHaveFocus();
    rerender(<Host getTargetRect={() => new DOMRect(40, 20, 30, 10)} targetKey="b" />);
    expect(screen.getByRole('toolbar', { name: 'Actions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Text' })).toHaveFocus();
  });

  it.each(['top', 'bottom right', 'end top'] as const)(
    'UIC-FLOATING-TOOLBAR-1.1 follows a moved target with placement %s without moving focus',
    async (placement) => {
      const first = vi.fn(() => new DOMRect(30, 80, 25, 12));
      const next = vi.fn(() => new DOMRect(80, 90, 25, 12));
      const { rerender } = render(
        <Host placement={placement} targetKey="first" getTargetRect={first} />,
      );
      const button = await screen.findByRole('button', { name: 'First' });
      expect(first).toHaveBeenCalled();
      button.focus();
      rerender(<Host placement={placement} targetKey="next" getTargetRect={next} />);
      expect(next).toHaveBeenCalled();
      expect(button).toHaveFocus();
    },
  );

  it('UIC-FLOATING-TOOLBAR-1.1 hides while its target is out of view, unless focus is in it', async () => {
    const below = new DOMRect(10, window.innerHeight + 200, 30, 10);
    const { rerender } = render(<Host getTargetRect={() => below} targetKey="out" />);
    expect(screen.queryByRole('toolbar', { name: 'Actions' })).not.toBeInTheDocument();
    rerender(<Host getTargetRect={() => new DOMRect(10, 20, 30, 10)} targetKey="in" />);
    const first = await screen.findByRole('button', { name: 'First' });
    act(() => first.focus());
    rerender(<Host getTargetRect={() => below} targetKey="out again" />);
    expect(screen.getByRole('toolbar', { name: 'Actions' })).toBeInTheDocument();
    expect(first).toHaveFocus();
    act(() => screen.getByRole('button', { name: 'Text' }).focus());
    expect(screen.queryByRole('toolbar', { name: 'Actions' })).not.toBeInTheDocument();
  });

  it('UIC-FLOATING-TOOLBAR-1.1 forgets focus it held when it closed with focus inside', async () => {
    const below = new DOMRect(10, window.innerHeight + 200, 30, 10);
    const { rerender } = render(<Host getTargetRect={targetInView} targetKey="in" />);
    const first = await screen.findByRole('button', { name: 'First' });
    act(() => first.focus());
    rerender(<Host isOpen={false} getTargetRect={targetInView} targetKey="in" />);
    expect(screen.queryByRole('toolbar', { name: 'Actions' })).not.toBeInTheDocument();
    rerender(<Host getTargetRect={() => below} targetKey="out" />);
    expect(screen.queryByRole('toolbar', { name: 'Actions' })).not.toBeInTheDocument();
  });

  it('UIC-FLOATING-TOOLBAR-1.2 reaches the row, hears focus and calls onDismiss on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const rowRef = { current: null as HTMLDivElement | null };
    render(
      <Host
        onClose={onClose}
        onFocus={onFocus}
        onBlur={onBlur}
        rowRef={rowRef}
        rowClassName="caller-row"
      />,
    );
    const toolbar = await screen.findByRole('toolbar', { name: 'Actions' });
    expect(rowRef.current).toHaveClass('ui-floating-toolbar__row', 'ui-toolbar-row', 'caller-row');
    screen.getByRole('button', { name: 'First' }).focus();
    expect(onFocus).toHaveBeenCalled();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(toolbar).toBeInTheDocument();
  });

  it('UIC-FLOATING-TOOLBAR-1.2 leaves Escape to a composing input or a child that handles it', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Host onClose={onClose}>
        <input aria-label="Find" />
        <button type="button" onKeyDown={(event) => event.preventDefault()}>
          Cancel edit
        </button>
      </Host>,
    );
    const input = await screen.findByRole('textbox', { name: 'Find' });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot mark a key as composing
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect(onClose).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'Cancel edit' }).focus();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('UIC-FLOATING-TOOLBAR-1.3 carries its hooks, the caller class and data attributes', async () => {
    render(<Host className="caller" data-place="selection" />);
    await screen.findByRole('toolbar', { name: 'Actions' });
    const root = document.querySelector('.ui-floating-toolbar');
    expect(root).toHaveClass('caller');
    expect(root).toHaveAttribute('data-place', 'selection');
    root?.removeAttribute('data-place');
    expectHooksMatchSpec(htmlElement(root), 'FLOATING-TOOLBAR');
  });
});

it('UIC-FLOATING-TOOLBAR-1.2 describes its row as the caller asks', async () => {
  render(<Host getTargetRect={targetInView} aria-describedby="hint" aria-details="more" />);
  const toolbar = await screen.findByRole('toolbar', { name: 'Actions' });
  expect(toolbar).toHaveAttribute('aria-describedby', 'hint');
  expect(toolbar).toHaveAttribute('aria-details', 'more');
});
