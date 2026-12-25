import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { dataTransfer } from '../../../test/data-transfer.js';
import { stubElementSize } from '../../../test/element-size.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { MessageComposerMenuButton } from './composer-menu.js';
import { MessageComposerAttachButton, MessageComposerEmojiButton } from './composer-tools.js';
import { MessageComposer } from './message-composer.js';

const input = () => screen.getByRole<HTMLTextAreaElement>('textbox');
const root = (container: HTMLElement) =>
  htmlElement(container.querySelector<HTMLElement>('.ui-message-composer'));

function file(name: string, type = 'text/plain'): File {
  return new File(['x'], name, { type });
}

describe('MessageComposer frame', () => {
  it.each(['button', 'menu'])(
    'UIC-MESSAGE-COMPOSER-3.2 rejects stale %s file selections and keeps same-owner selections',
    async (source) => {
      const user = userEvent.setup();
      const onAttach = vi.fn();
      const latest = vi.fn();
      const control =
        source === 'button' ? (
          <MessageComposerAttachButton />
        ) : (
          <MessageComposerMenuButton
            sections={[
              {
                id: 'add',
                title: 'Add',
                items: [
                  {
                    id: 'attach',
                    label: 'Attach a file',
                    onAction: (composer) => composer.attachFiles(),
                  },
                ],
              },
            ]}
          />
        );
      const compose = (
        persistKey: string,
        isDisabled = false,
        editValue?: string,
        attach = onAttach,
      ) => (
        <MessageComposer
          onAttach={attach}
          persistKey={persistKey}
          isDisabled={isDisabled}
          editValue={editValue}
          startControls={control}
        />
      );
      const { container, rerender } = render(compose('A'));
      const chooser = () => {
        const input = container.querySelector<HTMLInputElement>('input[type="file"]');
        if (!input) throw new Error('Missing file chooser');
        return input;
      };
      const notes = file('notes.txt');
      const beforeSwitch = chooser();
      rerender(compose('B'));
      rerender(compose('A'));
      await user.upload(beforeSwitch, notes);
      const beforeDisable = chooser();
      rerender(compose('A', true));
      rerender(compose('A'));
      await user.upload(beforeDisable, notes);
      const beforeEdit = chooser();
      rerender(compose('A', false, 'Earlier message'));
      await user.upload(beforeEdit, notes);
      expect(onAttach).not.toHaveBeenCalled();
      const sameEdit = chooser();
      rerender(compose('A', false, 'Earlier message', latest));
      await user.upload(sameEdit, notes);
      expect(latest).toHaveBeenCalledExactlyOnceWith([notes]);
    },
  );

  it('UIC-MESSAGE-COMPOSER-3.1 UIC-MESSAGE-COMPOSER-1.5 shows the banner above the attachments and the controls in order', () => {
    const { container } = render(
      <MessageComposer
        banner={<span>Replying to Maria</span>}
        attachments={<span>Notes.txt</span>}
        onAttach={() => undefined}
        startControls={
          <>
            <MessageComposerEmojiButton />
            <MessageComposerAttachButton />
          </>
        }
        endControls={<button type="button">Model</button>}
      />,
    );
    const banner = container.querySelector('.ui-message-composer__banner');
    expect(banner).toHaveTextContent('Replying to Maria');
    expect(banner?.nextElementSibling).toHaveClass('ui-message-composer__attachments');
    const names = (group: string) =>
      [...(container.querySelector(group)?.querySelectorAll('button') ?? [])].map(
        (button) => button.getAttribute('aria-label') ?? button.textContent,
      );
    expect(names('.ui-message-composer__start')).toEqual(['Insert emoji', 'Attach files']);
    expect(names('.ui-message-composer__end')).toEqual(['Model', 'Send']);
    expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', {
      slots: ['banner', 'attachments', 'footer', 'start', 'end', 'attach', 'emoji', 'action'],
    });
  });

  it('UIC-MESSAGE-COMPOSER-3.2 ends an active file drag when attachment is disabled', () => {
    const onAttach = vi.fn();
    const compose = (isDisabled: boolean) => (
      <MessageComposer isDisabled={isDisabled} onAttach={onAttach} onSubmit={() => undefined} />
    );
    const { container, rerender } = render(compose(false));
    const transfer = dataTransfer({ files: [file('Note.txt')] });
    fireEvent.dragEnter(input(), { dataTransfer: transfer });
    expect(root(container)).toHaveAttribute('data-drop-target');
    rerender(compose(true));
    fireEvent.dragLeave(root(container), { dataTransfer: transfer });
    rerender(compose(false));
    expect(root(container)).not.toHaveAttribute('data-drop-target');
    fireEvent.dragEnter(input(), { dataTransfer: transfer });
    fireEvent.dragLeave(input(), { dataTransfer: transfer });
    expect(root(container)).not.toHaveAttribute('data-drop-target');
    expect(onAttach).not.toHaveBeenCalled();
  });

  it('UIC-MESSAGE-COMPOSER-3.2 attaches files from the chooser, a drop and a paste', async () => {
    const user = userEvent.setup();
    const onAttach = vi.fn();
    const { container } = render(
      <MessageComposer onAttach={onAttach} startControls={<MessageComposerAttachButton />} />,
    );
    const attach = screen.getByRole('button', { name: 'Attach files' });
    expect(attach).toHaveClass('ui-button', 'ui-message-composer__attach');
    const chooser = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!chooser) throw new Error('no chooser');
    expect(chooser).toHaveAttribute('multiple');
    const notes = file('Notes.txt');
    await user.upload(chooser, notes);
    expect(onAttach).toHaveBeenLastCalledWith([notes]);

    const photo = file('Photo.png', 'image/png');
    const transfer = dataTransfer({ files: [photo] });
    fireEvent.dragEnter(input(), { dataTransfer: transfer });
    expect(root(container)).toHaveAttribute('data-drop-target', 'true');
    expectHooksMatchSpec(container, 'MESSAGE-COMPOSER');
    fireEvent.dragLeave(input(), { dataTransfer: transfer });
    expect(root(container)).not.toHaveAttribute('data-drop-target');
    fireEvent.dragEnter(root(container), { dataTransfer: transfer });
    fireEvent.drop(root(container), { dataTransfer: transfer });
    expect(onAttach).toHaveBeenLastCalledWith([photo]);
    expect(root(container)).not.toHaveAttribute('data-drop-target');

    fireEvent.dragEnter(input(), { dataTransfer: { types: ['text/plain'], files: [] } });
    expect(root(container)).not.toHaveAttribute('data-drop-target');

    await user.click(input());
    await user.paste(dataTransfer({ files: [notes] }));
    expect(onAttach).toHaveBeenLastCalledWith([notes]);
    await user.paste('Plain text');
    expect(input()).toHaveValue('Plain text');
    expect(onAttach).toHaveBeenCalledTimes(3);
  });

  it('UIC-MESSAGE-COMPOSER-3.2 pastes text copied with a picture of it as text, and attaches a copied image', async () => {
    const user = userEvent.setup();
    const onAttach = vi.fn();
    render(<MessageComposer onAttach={onAttach} />);
    const picture = file('Copied.png', 'image/png');
    const clipboard = (data: Record<string, string>) => dataTransfer({ files: [picture], data });
    await user.click(input());
    await user.paste(clipboard({ 'text/html': '<b>Pears</b>', 'text/plain': 'Pears' }));
    expect(onAttach).not.toHaveBeenCalled();
    expect(input()).toHaveValue('Pears');
    await user.paste(clipboard({ 'text/html': '<img src="x.png">' }));
    expect(onAttach).toHaveBeenLastCalledWith([picture]);
    await user.paste(clipboard({ 'text/plain': 'Copied.png' }));
    expect(onAttach).toHaveBeenCalledTimes(2);
    expect(input()).toHaveValue('Pears');
  });

  it('UIC-MESSAGE-COMPOSER-3.2 renders no attach button without onAttach', () => {
    render(<MessageComposer startControls={<MessageComposerAttachButton />} />);
    expect(screen.queryByRole('button', { name: 'Attach files' })).not.toBeInTheDocument();
  });

  it('UIC-MESSAGE-COMPOSER-1.4 ignores dropped and pasted files while disabled', () => {
    const onAttach = vi.fn();
    const { container } = render(<MessageComposer isDisabled onAttach={onAttach} />);
    const transfer = dataTransfer({ files: [file('Notes.txt')] });
    fireEvent.dragEnter(root(container), { dataTransfer: transfer });
    expect(root(container)).not.toHaveAttribute('data-drop-target');
    // Taken from the browser, which would open the file in place of the page.
    expect(fireEvent.dragOver(input(), { dataTransfer: transfer })).toBe(false);
    expect(fireEvent.dragOver(input(), { dataTransfer: { types: ['text/plain'] } })).toBe(true);
    fireEvent.drop(root(container), { dataTransfer: transfer });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event pastes into the focused element, and a disabled composer takes no focus
    fireEvent.paste(input(), { clipboardData: transfer });
    expect(onAttach).not.toHaveBeenCalled();
  });

  it(
    'UIC-MESSAGE-COMPOSER-3.7 inserts the chosen emoji at the caret and returns focus to the text',
    // The bundled emoji set loads on first open; slow on a busy machine.
    { timeout: 15_000 },
    async () => {
      // The picker's grids are virtualized: a tall picker draws every emoji.
      stubElementSize(304, 4000);
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <MessageComposer
          defaultValue="Lunch ?"
          startControls={<MessageComposerEmojiButton />}
          onChange={onChange}
        />,
      );
      await user.click(input());
      input().setSelectionRange(6, 6);
      const emoji = screen.getByRole('button', { name: 'Insert emoji' });
      expect(emoji).toHaveClass('ui-message-composer__emoji');
      await user.click(emoji);
      await user.type(await screen.findByRole('searchbox'), 'pizza');
      await user.click(await screen.findByRole('row', { name: 'pizza' }, { timeout: 10_000 }));
      expect(onChange).toHaveBeenLastCalledWith('Lunch 🍕?');
      await waitFor(() => expect(input()).toHaveFocus());
      expect(input().selectionStart).toBe(8);
    },
  );
});
