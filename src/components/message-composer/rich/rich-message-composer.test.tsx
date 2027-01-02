import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pressComposing } from '../../../../test/composition.js';
import { dataTransfer } from '../../../../test/data-transfer.js';
import { htmlElement } from '../../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../../test/hooks.js';
import { installEditorDom } from '../../../../test/rich-text-fixtures.js';
import { UiProvider } from '../../../core/provider.js';
import { createMemoryStorage } from '../../../core/storage.js';
import { MessageComposerMenuButton } from '../composer-menu.js';
import type { MessageComposerMessage } from '../composer-message.js';
import {
  type MessageComposerCommand,
  type MessageComposerMention,
  RichMessageComposer,
  type RichMessageComposerProps,
} from './rich-message-composer.js';

installEditorDom();

const people: MessageComposerMention[] = [
  { id: 'maria', label: 'Maria Santos', description: 'Design', colorKey: 'maria' },
  { id: 'jon', label: 'Jon Berg', description: 'Research' },
];

const commands: MessageComposerCommand[] = [
  { id: 'summarize', label: 'summarize', description: 'Summarize the thread' },
  { id: 'translate', label: 'translate', description: 'Translate the last reply' },
];

const maria = { kind: 'mention', id: 'maria', label: 'Maria Santos' } as const;

const box = (name = 'Message') => screen.getByRole('textbox', { name });
const root = (container: HTMLElement) =>
  htmlElement(container.querySelector<HTMLElement>('.ui-message-composer'));

/** Renders a rich composer with people and commands, recording what it sends. */
function renderComposer(props: Partial<RichMessageComposerProps> = {}) {
  const onSubmit = vi.fn<(message: MessageComposerMessage) => void>();
  const user = userEvent.setup();
  const view = render(
    <RichMessageComposer mentions={people} commands={commands} onSubmit={onSubmit} {...props} />,
  );
  return { ...view, user, onSubmit };
}

function HideableComposer({ mode }: { mode: 'visible' | 'hidden' }) {
  return (
    <Activity mode={mode}>
      <RichMessageComposer />
    </Activity>
  );
}

describe('RichMessageComposer', () => {
  it('UIC-RICH-TEXT-EDITOR-3.5 shows the composer again after an Activity hid it', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<HideableComposer mode="visible" />);
    rerender(<HideableComposer mode="hidden" />);
    rerender(<HideableComposer mode="visible" />);
    await user.click(box());
    await user.keyboard('Pears');
    expect(box()).toHaveTextContent('Pears');
  });

  it('UIC-MESSAGE-COMPOSER-3.6 keeps the shown message when the host stops controlling it', () => {
    const value: MessageComposerMessage = { text: 'Hello', tokens: [] };
    const { rerender } = render(<RichMessageComposer value={value} />);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rerender(<RichMessageComposer />);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('controlled to uncontrolled'),
    );
    warn.mockRestore();
    expect(box()).toHaveTextContent('Hello');
  });

  it('UIC-MESSAGE-COMPOSER-4.2 UIC-MESSAGE-COMPOSER-2.1 UIC-MESSAGE-COMPOSER-2.2 is a named multi-line text box with a placeholder in the composer frame', async () => {
    const ref = createRef<HTMLDivElement>();
    const onChange = vi.fn();
    const { container, user } = renderComposer({
      id: 'composer',
      className: 'caller',
      'data-testid': 'probe',
      placeholder: 'Ask anything',
      ref,
      onChange,
    });
    const content = box();
    expect(ref.current).toBe(content);
    expect(content).toHaveAttribute('aria-multiline', 'true');
    expect(content).toHaveAttribute('aria-placeholder', 'Ask anything');
    expect(content).toHaveAttribute('aria-autocomplete', 'list');
    expect(content).toHaveClass('ui-message-composer__input', 'ProseMirror');
    const line = content.querySelector('p');
    expect(line).toHaveClass('ui-message-composer__placeholder');
    expect(line).toHaveAttribute('data-placeholder', 'Ask anything');
    expect(root(container)).toHaveAttribute('id', 'composer');
    expect(root(container)).toHaveClass('caller');
    expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', {
      slots: ['input', 'placeholder', 'footer', 'action'],
      callerAttributes: ['data-testid'],
    });
    await user.click(content);
    expect(content).toHaveAttribute('data-focused', 'true');
    await user.keyboard('Hi');
    expect(content.querySelector('.ui-message-composer__placeholder')).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Hi', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.2 UIC-MESSAGE-COMPOSER-1.4 is not editable while disabled', () => {
    const { container } = renderComposer({
      isDisabled: true,
      defaultValue: { text: 'Hi', tokens: [] },
    });
    expect(box()).toHaveAttribute('contenteditable', 'false');
    expect(box()).toHaveAttribute('aria-disabled', 'true');
    expect(box()).toHaveAttribute('data-disabled', 'true');
    expect(root(container)).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('UIC-MESSAGE-COMPOSER-4.4 UIC-MESSAGE-COMPOSER-4.3 UIC-MESSAGE-COMPOSER-4.8 mentions people as pills from the keyboard', async () => {
    const { user, onSubmit, container } = renderComposer();
    await user.click(box());
    await user.keyboard('Ask @');
    const list = await screen.findByRole('listbox', { name: 'Suggestions' });
    const options = within(list).getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAccessibleName('Maria Santos Design');
    expect(options[1]).toHaveAccessibleName('Jon Berg Research');
    expect(options[0]?.querySelector('.ui-user-identity')).not.toBeNull();
    expect(document.querySelector('.ui-message-composer__completions')).toHaveClass(
      'ui-completion-list',
    );
    expect(box()).toHaveAttribute('aria-controls', list.id);
    expect(box()).toHaveAttribute('aria-activedescendant', options[0]?.id);
    await user.keyboard('{ArrowUp}');
    expect(box()).toHaveAttribute('aria-activedescendant', options[1]?.id);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(box()).toHaveAttribute('aria-activedescendant', options[1]?.id);
    await user.keyboard('{Enter}about it');
    const pill = box().querySelector('.ui-message-composer__pill');
    expect(pill).toHaveTextContent('@Jon Berg');
    expect(pill).toHaveAttribute('data-kind', 'mention');
    expect(pill).toHaveAttribute('contenteditable', 'false');
    expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', { slots: ['pill'] });
    expect(onSubmit).not.toHaveBeenCalled();
    await user.keyboard(' and @san');
    expect(within(await screen.findByRole('listbox')).getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Tab}{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({
      text: 'Ask @Jon Berg about it and @Maria Santos ',
      tokens: [
        { start: 4, end: 13, kind: 'mention', id: 'jon', label: 'Jon Berg' },
        { start: 27, end: 40, ...maria },
      ],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.4 writes a line break with Shift+Enter while suggestions are open', async () => {
    const { user, onSubmit } = renderComposer();
    await user.click(box());
    await user.keyboard('@ma');
    await screen.findByRole('option', { name: 'Maria Santos Design' });
    await user.keyboard('{Shift>}{Enter}{/Shift}next{Enter}');
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ text: '@ma\nnext', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-5.3 inserts a pill and text from the menu at the caret and gives focus back after them', async () => {
    const { user, onSubmit } = renderComposer({
      startControls: (
        <MessageComposerMenuButton
          sections={[
            {
              id: 'add',
              title: 'Add',
              items: [
                {
                  id: 'summarize',
                  label: 'Summarize',
                  onAction: (composer) =>
                    composer.insertPill({ kind: 'command', id: 'summarize', label: 'summarize' }),
                },
                {
                  id: 'notes',
                  label: 'Insert the notes',
                  onAction: (composer) => composer.insertText('the notes'),
                },
              ],
            },
          ]}
        />
      ),
    });
    const choose = async (name: string) => {
      await user.click(screen.getByRole('button', { name: 'Add and more' }));
      await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name }));
      await waitFor(() => expect(box()).toHaveFocus());
    };
    await user.click(box());
    await user.keyboard('Please ');
    await choose('Summarize');
    const pill = box().querySelector('.ui-message-composer__pill');
    expect(pill).toHaveTextContent('/summarize');
    expect(pill).toHaveAttribute('data-kind', 'command');
    await choose('Insert the notes');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({
      text: 'Please /summarize the notes',
      tokens: [{ start: 7, end: 17, kind: 'command', id: 'summarize', label: 'summarize' }],
    });
  });

  it('UIC-MESSAGE-COMPOSER-5.3 inserts a pill as its text in a code block', async () => {
    const { user, onSubmit } = renderComposer({
      startControls: (
        <MessageComposerMenuButton
          sections={[
            {
              id: 'add',
              title: 'Add',
              items: [
                {
                  id: 'maria',
                  label: 'Maria Santos',
                  onAction: (composer) => composer.insertPill(maria),
                },
              ],
            },
          ]}
        />
      ),
    });
    await user.click(box());
    await user.keyboard('```');
    await user.click(screen.getByRole('button', { name: 'Add and more' }));
    await user.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Maria Santos' }),
    );
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box().querySelector('.ui-message-composer__pill')).toBeNull();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith({ text: '```\n@Maria Santos \n```', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.4 closes the list with Escape until the next edit and opens nothing in a word', async () => {
    const { user, onSubmit } = renderComposer();
    await user.click(box());
    await user.keyboard('mail@m');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard(' /tr');
    expect(within(await screen.findByRole('listbox')).getByRole('option')).toHaveTextContent(
      '/translate Translate the last reply',
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('a');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}');
    const pill = box().querySelector('.ui-message-composer__pill');
    expect(pill).toHaveTextContent('/translate');
    expect(pill).toHaveAttribute('data-kind', 'command');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({
      text: 'mail@m /translate ',
      tokens: [{ start: 7, end: 17, kind: 'command', id: 'translate', label: 'translate' }],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.4 runs a command with onRun in place of the typed command, inserting nothing', async () => {
    const onRun = vi.fn();
    const { user, onSubmit } = renderComposer({
      commands: [...commands, { id: 'settings', label: 'settings', onRun }],
    });
    await user.click(box());
    await user.keyboard('Hi /sett');
    await screen.findByRole('option', { name: '/settings' });
    await user.keyboard('{Enter}');
    expect(onRun).toHaveBeenCalledOnce();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(box().querySelector('.ui-message-composer__pill')).toBeNull();
    expect(box()).toHaveFocus();
    await user.keyboard('there{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ text: 'Hi there', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.3 removes a pill whole with one Backspace and announces it', async () => {
    const { user, onSubmit } = renderComposer({
      defaultValue: { text: 'Hi @Maria Santos', tokens: [{ start: 3, end: 16, ...maria }] },
    });
    // Focus from the keyboard keeps the caret where the composer put it: after the pill.
    await user.tab();
    await user.keyboard('{Backspace}');
    expect(box().querySelector('.ui-message-composer__pill')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Maria Santos removed');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ text: 'Hi ', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.5 opens a code block on three backticks where Enter adds lines', async () => {
    const { user, onSubmit, container } = renderComposer();
    await user.click(box());
    await user.keyboard('Look:{Shift>}{Enter}{/Shift}```');
    const block = box().querySelector('pre');
    expect(block).toHaveClass('ui-message-composer__code-block');
    expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', { slots: ['code-block'] });
    await user.keyboard('if (ok) {{{Enter}  run(@x){Enter}}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}done{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({
      text: 'Look:\n```\nif (ok) {\n  run(@x)\n}\n```\ndone',
      tokens: [],
    });
  });

  it('UIC-MESSAGE-COMPOSER-4.5 undoes the fence with Backspace and sends from a code block with Ctrl+Enter', async () => {
    const { user, onSubmit } = renderComposer();
    await user.click(box());
    await user.keyboard('```{Backspace}');
    expect(box().querySelector('pre')).toBeNull();
    expect(box()).toHaveTextContent('```');
    await user.keyboard('{Control>}a{/Control}{Backspace}```x = 1{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith({ text: '```\nx = 1\n```', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.5 turns an empty code block back into a line with Backspace', async () => {
    const { user } = renderComposer({ defaultValue: { text: 'Run:\n```\n\n```', tokens: [] } });
    expect(box().querySelector('pre')).not.toBeNull();
    await user.tab();
    await user.keyboard('{Backspace}');
    expect(box().querySelector('pre')).toBeNull();
    expect(box().querySelectorAll('p')).toHaveLength(2);
  });

  it('UIC-MESSAGE-COMPOSER-4.6 wraps the selection in Markdown markers with Ctrl+B and Ctrl+I', async () => {
    const onChange = vi.fn();
    const { user } = renderComposer({ onChange });
    await user.click(box());
    await user.keyboard('bold{Control>}a{/Control}{Control>}b{/Control}');
    expect(onChange).toHaveBeenLastCalledWith({ text: '**bold**', tokens: [] });
    await user.keyboard('{Control>}i{/Control}');
    expect(onChange).toHaveBeenLastCalledWith({ text: '**_bold_**', tokens: [] });
    await user.keyboard('{Control>}a{/Control}{Backspace}```{Control>}b{/Control}');
    expect(onChange).toHaveBeenLastCalledWith({ text: '```\n\n```', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.6 puts a pair of markers around the caret and undoes with Ctrl+Z', async () => {
    const onChange = vi.fn();
    const { user } = renderComposer({ onChange });
    await user.click(box());
    await user.keyboard('{Control>}b{/Control}x');
    expect(onChange).toHaveBeenLastCalledWith({ text: '**x**', tokens: [] });
    // The markers and the typing are one step of the undo history.
    await user.keyboard('{Control>}z{/Control}');
    expect(onChange).toHaveBeenLastCalledWith({ text: '', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.6 redoes with Ctrl+Shift+Z under Caps Lock and never undoes with it', async () => {
    const onChange = vi.fn();
    const { user } = renderComposer({ onChange });
    await user.click(box());
    await user.keyboard('pears');
    // Caps Lock on: the browser reports the lower-case letter with Shift held, as user-event does.
    const capsRedo = '{Control>}{Shift>}z{/Shift}{/Control}';
    await user.keyboard(capsRedo);
    expect(onChange).toHaveBeenLastCalledWith({ text: 'pears', tokens: [] });
    await user.keyboard('{Control>}z{/Control}');
    expect(onChange).toHaveBeenLastCalledWith({ text: '', tokens: [] });
    await user.keyboard(capsRedo);
    expect(onChange).toHaveBeenLastCalledWith({ text: 'pears', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.7 UIC-MESSAGE-COMPOSER-3.2 pastes plain text with its spacing and attaches pasted and dropped files', async () => {
    const onAttach = vi.fn();
    const onChange = vi.fn();
    const { user, container } = renderComposer({ onAttach, onChange });
    await user.click(box());
    await user.paste(
      dataTransfer({ data: { 'text/plain': 'def f():\n\treturn  1', 'text/html': '<b>x</b>' } }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ text: 'def f():\n\treturn  1', tokens: [] });
    expect(box().querySelectorAll('p')).toHaveLength(2);
    expect(box().querySelector('b')).toBeNull();
    const notes = new File(['x'], 'Notes.txt', { type: 'text/plain' });
    await user.paste(dataTransfer({ files: [notes] }));
    expect(onAttach).toHaveBeenCalledWith([notes]);
    const transfer = dataTransfer({ files: [notes] });
    fireEvent.dragEnter(box(), { dataTransfer: transfer });
    expect(root(container)).toHaveAttribute('data-drop-target', 'true');
    fireEvent.drop(box(), { dataTransfer: transfer });
    expect(onAttach).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-MESSAGE-COMPOSER-4.8 never sends the Enter of an input method composition', async () => {
    const { user, onSubmit } = renderComposer({ defaultValue: { text: 'にほん', tokens: [] } });
    await user.click(box());
    fireEvent.compositionStart(box());
    pressComposing(box(), 'Enter');
    fireEvent.compositionEnd(box());
    pressComposing(box(), 'Enter', 'after');
    expect(onSubmit).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ text: 'にほん', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.8 leaves Escape and the recall arrows of a composition to the input method', async () => {
    const onCancel = vi.fn();
    const view = renderComposer({ editValue: { text: 'Draft', tokens: [] }, onCancel });
    await view.user.click(box());
    for (const how of ['during', 'after'] as const) {
      pressComposing(box(), 'Escape', how);
    }
    expect(onCancel).not.toHaveBeenCalled();
    view.unmount();
    const { user } = renderComposer({ history: [{ text: 'Earlier message', tokens: [] }] });
    await user.click(box());
    for (const how of ['during', 'after'] as const) {
      pressComposing(box(), 'ArrowUp', how);
    }
    expect(box()).toHaveTextContent('');
    await user.keyboard('{ArrowUp}');
    expect(box()).toHaveTextContent('Earlier message');
  });

  it('UIC-MESSAGE-COMPOSER-3.3 UIC-MESSAGE-COMPOSER-2.1 edits a message with its pills and cancels with Escape', async () => {
    const onCancel = vi.fn();
    const keys: string[] = [];
    const editValue = { text: 'Ping @Maria Santos', tokens: [{ start: 5, end: 18, ...maria }] };
    const { user, onSubmit, container } = renderComposer({
      editValue,
      onCancel,
      onKeyDown: (event) => keys.push(event.key),
    });
    expect(root(container)).toHaveAttribute('data-editing', 'true');
    expect(box().querySelector('.ui-message-composer__pill')).toHaveTextContent('@Maria Santos');
    await user.tab();
    await user.keyboard('!{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ ...editValue, text: 'Ping @Maria Santos!' });
    expect(keys).toEqual(['!']);
  });

  it('UIC-MESSAGE-COMPOSER-3.8 sends while pending with allowsPendingSubmit and offers Stop once empty', async () => {
    const onStop = vi.fn();
    const { user, onSubmit } = renderComposer({
      defaultValue: { text: 'And a dessert', tokens: [] },
      isPending: true,
      allowsPendingSubmit: true,
      onStop,
    });
    const action = screen.getByRole('button', { name: 'Send' });
    await user.click(box());
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ text: 'And a dessert', tokens: [] });
    expect(screen.getByRole('button', { name: 'Stop' })).toBe(action);
    await user.click(action);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('UIC-MESSAGE-COMPOSER-3.10 sends now on Ctrl+Enter while pending, with its pills', async () => {
    const onSubmitNow = vi.fn();
    const { user, onSubmit } = renderComposer({
      defaultValue: { text: 'Ask @Maria Santos', tokens: [{ ...maria, start: 4, end: 17 }] },
      isPending: true,
      allowsPendingSubmit: true,
      onSubmitNow,
    });
    await user.click(box());
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmitNow).toHaveBeenCalledWith({
      text: 'Ask @Maria Santos',
      tokens: [{ ...maria, start: 4, end: 17 }],
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box()).toHaveTextContent('');
  });

  it('UIC-MESSAGE-COMPOSER-3.5 recalls earlier prompts as text until the reader edits one', async () => {
    const onChange = vi.fn();
    const { user } = renderComposer({
      history: [
        { text: 'Plan a trip', tokens: [] },
        { text: '```\nls\n```', tokens: [] },
      ],
      onChange,
    });
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(box().querySelector('pre')).toHaveTextContent('ls');
    await user.keyboard('{ArrowUp}');
    expect(box()).toHaveTextContent('Plan a trip');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith({ text: '', tokens: [] });
    await user.keyboard('{ArrowUp}{ArrowUp}!{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Plan a trip!', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-3.5 recalls an earlier message with its pills and sends them again', async () => {
    const sent: MessageComposerMessage = {
      text: '/summarize @Maria Santos please',
      tokens: [
        { start: 0, end: 10, kind: 'command', id: 'summarize', label: 'summarize' },
        { start: 11, end: 24, kind: 'mention', id: 'maria', label: 'Maria Santos' },
      ],
    };
    const { user, onSubmit } = renderComposer({ history: [sent] });
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    const pills = [...box().querySelectorAll('.ui-message-composer__pill')];
    expect(pills.map((pill) => pill.getAttribute('data-kind'))).toEqual(['command', 'mention']);
    expect(pills.map((pill) => pill.textContent)).toEqual(['/summarize', '@Maria Santos']);
    await user.keyboard('x{Control>}z{/Control}{ArrowDown}{Enter}');
    expect(onSubmit).toHaveBeenCalledWith(sent);
  });

  it('UIC-MESSAGE-COMPOSER-3.6 starts a fresh undo history for another draft owner with the same text', async () => {
    let now = 1000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const user = userEvent.setup();
    const publicText = { text: 'public', tokens: [] };
    const composer = (persistKey: string, storage = createMemoryStorage()) => (
      <UiProvider storage={storage}>
        <RichMessageComposer persistKey={persistKey} defaultValue={publicText} />
      </UiProvider>
    );
    const first = createMemoryStorage();
    const { rerender } = render(composer('a', first));
    await user.click(box());
    await user.keyboard('Secret');
    // A later edit is another step of the history: it brings the shown text back to `public`.
    now += 5000;
    await user.keyboard('{Control>}a{/Control}{Backspace}public');
    expect(box()).toHaveTextContent(/^public$/);
    // The same owner keeps its history across renders.
    rerender(composer('a', first));
    await user.keyboard('{Control>}z{/Control}');
    expect(box()).toHaveTextContent('Secretpublic');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(box()).toHaveTextContent(/^public$/);
    // Another draft key, another storage and a return to the first owner each start afresh.
    for (const next of [composer('b', first), composer('b'), composer('a', first)]) {
      rerender(next);
      await user.click(box());
      await user.keyboard('{Control>}z{/Control}');
      expect(box()).toHaveTextContent(/^public$/);
    }
    clock.mockRestore();
  });

  it('UIC-MESSAGE-COMPOSER-3.6 keeps the draft and its pills in the provider storage', async () => {
    const storage = createMemoryStorage();
    const user = userEvent.setup();
    const { unmount } = render(
      <UiProvider storage={storage}>
        <RichMessageComposer mentions={people} persistKey="draft" />
      </UiProvider>,
    );
    await user.click(box());
    await user.keyboard('@mar');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}hi');
    // The draft reaches storage once typing pauses, or at the latest when the composer unmounts.
    unmount();
    expect(JSON.parse(storage.getItem('draft') ?? '')).toEqual({
      text: '@Maria Santos hi',
      tokens: [{ start: 0, end: 13, ...maria }],
    });
    render(
      <UiProvider storage={storage}>
        <RichMessageComposer persistKey="draft" />
      </UiProvider>,
    );
    expect(box().querySelector('.ui-message-composer__pill')).toHaveTextContent('@Maria Santos');
  });
});

it('UIC-MESSAGE-COMPOSER-1.2 UIC-MESSAGE-COMPOSER-4.8 preserves rich text without a submit handler', async () => {
  const onChange = vi.fn();
  const { user } = renderComposer({ onChange, onSubmit: undefined });
  await user.click(box());
  await user.keyboard('Draft{Enter}');
  const send = screen.getByRole('button', { name: 'Send' });
  expect(send).toHaveAttribute('aria-disabled', 'true');
  await user.click(send);
  expect(box()).toHaveTextContent('Draft');
  expect(onChange).not.toHaveBeenCalledWith({ text: '', tokens: [] });
});

it('UIC-MESSAGE-COMPOSER-4.7 copies a line per paragraph and whole code blocks in their fences', async () => {
  const { user } = renderComposer({
    defaultValue: {
      text: 'line one\nline two\n```ts\nconst a = 1;\nconst b = 2;\n```\nend',
      tokens: [],
    },
  });
  const content = box();
  await user.click(content);
  await user.keyboard('{Control>}a{/Control}');
  const copied = await user.copy();
  const text = 'line one\nline two\n```ts\nconst a = 1;\nconst b = 2;\n```\nend';
  expect(copied?.getData('text/plain')).toBe(text);
  await user.keyboard('{Delete}');
  await user.paste(text);
  expect(Array.from(content.children, (block) => block.textContent)).toEqual(text.split('\n'));
});

it('UIC-MESSAGE-COMPOSER-1.2 sends nothing when the Enter that picked a mention repeats', async () => {
  const { user, onSubmit } = renderComposer();
  await user.click(box());
  await user.keyboard('hello @mar');
  expect(await screen.findByRole('option', { name: /Maria Santos/ })).toBeInTheDocument();
  await user.keyboard('{Enter}');
  expect(box()).toHaveTextContent('hello @Maria Santos');
  // eslint-disable-next-line testing-library/prefer-user-event -- user-event sets no repeat flag
  fireEvent.keyDown(box(), { key: 'Enter', keyCode: 13, repeat: true });
  expect(onSubmit).not.toHaveBeenCalled();
  expect(box().children).toHaveLength(1);
});

describe('RichMessageComposer web links', () => {
  it('UIC-MESSAGE-COMPOSER-4.17 pastes web addresses as chips and sends typed ones as references', async () => {
    const onChange = vi.fn();
    const { user, onSubmit } = renderComposer({ webLinks: true, onChange });
    await user.click(box());
    await user.paste('Read https://docs.example.com/guide now');
    expect(onChange).toHaveBeenLastCalledWith({
      text: 'Read https://docs.example.com/guide now',
      tokens: [
        {
          start: 5,
          end: 35,
          kind: 'reference',
          id: 'https://docs.example.com/guide',
          label: 'https://docs.example.com/guide',
        },
      ],
    });
    expect(
      within(box()).getByRole('link', { name: /^https:\/\/docs\.example\.com\/guide/ }),
    ).toHaveAttribute('href', 'https://docs.example.com/guide');
    await user.keyboard(' and www.example.org{Enter}');
    const sent = onSubmit.mock.calls[0]?.[0];
    expect(sent?.tokens.map((token) => token.id)).toEqual([
      'https://docs.example.com/guide',
      'www.example.org',
    ]);
  });

  it('UIC-MESSAGE-COMPOSER-4.17 keeps pasted and typed addresses text without webLinks', async () => {
    const { user, onSubmit } = renderComposer();
    await user.click(box());
    await user.paste('https://docs.example.com');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ text: 'https://docs.example.com', tokens: [] });
  });

  it('UIC-MESSAGE-COMPOSER-4.18 opens the draft link from a button, or lists several', async () => {
    const onOpenLink = vi.fn();
    const { user } = renderComposer({ webLinks: true, onOpenLink });
    expect(screen.queryByRole('link', { name: /Open link in draft/ })).not.toBeInTheDocument();
    await user.click(box());
    await user.keyboard('See www.example.com');
    const open = screen.getByRole('link', { name: /Open link in draft/ });
    expect(open).toHaveAttribute('href', 'https://www.example.com');
    await user.keyboard(' and https://other.example');
    expect(screen.queryByRole('link', { name: /Open link in draft/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open a link in draft' }));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('www.example.com'),
      expect.stringContaining('https://other.example'),
    ]);
    expect(items[1]).toHaveAttribute('href', 'https://other.example');
  });
});
