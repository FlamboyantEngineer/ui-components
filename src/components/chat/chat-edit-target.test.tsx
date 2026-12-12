import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { article, message, renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

installEditorDom();

const box = () => screen.getByRole('textbox', { name: 'Message' });

const removeFile = () => screen.queryByRole('button', { name: 'Remove Draft.pdf' });
const attach = () => screen.queryByRole('button', { name: 'Attach files' });

describe('Chat edit target', () => {
  it('UIC-CHAT-2.5 starts a new edit for another message with the same words', async () => {
    const first = message('m1', 'sam', { text: 'Same text' });
    const second = message('m2', 'sam', { text: 'Same text' });
    const { user, onEdit } = renderChat({ messages: [first, second] });
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' for message one');
    expect(box()).toHaveTextContent('Same text for message one');
    await user.hover(article('m2'));
    await user.click(within(article('m2')).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box()).toHaveTextContent(/^Same text$/);
    await user.keyboard('!{Enter}');
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('m2', 'Same text!', []);
  });

  it('UIC-CHAT-2.5 UIC-CHAT-3.4 starts a new edit when a queued message and a message share an id and words', async () => {
    const onQueueChange = vi.fn();
    const { user, onEdit } = renderChat({
      messages: [message('m1', 'sam', { text: 'Same text' })],
      queue: [{ id: 'm1', text: 'Same text' }],
      onQueueChange,
    });
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' for the queue');
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box()).toHaveTextContent(/^Same text$/);
    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('m1', 'Same text', []);
    expect(onQueueChange).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-2.5 keeps the edit while the edited message changes otherwise', async () => {
    const own = message('m1', 'sam', { text: 'Same text' });
    const { user, rerenderWith, onEdit } = renderChat({ messages: [own] });
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' kept');
    rerenderWith({ messages: [{ ...own, createdAt: '2026-04-20T10:05:00' }] });
    expect(box()).toHaveTextContent('Same text kept');
    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('m1', 'Same text kept', []);
  });
});

const original = message('m1', 'sam', { text: 'Original' });
const messages = [original];

it.each([
  ['deleted', { messages: [{ ...original, isDeleted: true, parts: [] }] }],
  ['no text part', { messages: [{ ...original, parts: [] }] }],
  ['different author', { messages: [{ ...original, authorId: 'ana' }] }],
  ['different reader', { messages, currentUserId: 'ana' }],
  ['assistant chat', { messages, preset: 'assistant' }],
] as const)(
  'UIC-CHAT-2.5 UIC-CHAT-3.4 restores the draft when an edit becomes invalid (%s)',
  async (_, updated) => {
    const { user, rerenderWith, onEdit, onSend } = renderChat({ messages });
    await user.click(box());
    await user.keyboard('Draft');
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' changes');
    rerenderWith(updated);
    expect(box()).toHaveTextContent(/^Draft$/);
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    rerenderWith({ messages });
    expect(box()).toHaveTextContent(/^Draft$/);
    expect(onSend).not.toHaveBeenCalled();
    await user.click(box());
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith({ text: 'Draft', tokens: [] });
    expect(onEdit).not.toHaveBeenCalled();
  },
);

it('UIC-CHAT-2.5 keeps the edit available until its save handler returns', async () => {
  const { user, rerenderWith, onEdit } = renderChat({ messages });
  await user.click(box());
  await user.keyboard('{ArrowUp} changes');
  rerenderWith({ messages, onEdit: undefined });
  expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  await user.keyboard('{Enter}');
  expect(box()).toHaveTextContent('Original changes');
  expect(onEdit).not.toHaveBeenCalled();
  rerenderWith({ messages });
  await user.keyboard('{Enter}');
  expect(onEdit).toHaveBeenCalledExactlyOnceWith('m1', 'Original changes', []);
});

it('UIC-CHAT-3.5 hides draft files during a sent message edit and refuses an empty save', async () => {
  const attachments = [{ id: 'file', name: 'Draft.pdf', mediaType: 'application/pdf' }];
  const { user, onEdit } = renderChat({
    messages,
    attachments,
    onAttach: vi.fn(),
    onRemoveAttachment: vi.fn(),
  });
  expect(removeFile()).toBeInTheDocument();
  expect(attach()).toBeInTheDocument();
  await user.click(box());
  await user.keyboard('{ArrowUp}');
  expect(removeFile()).not.toBeInTheDocument();
  expect(attach()).not.toBeInTheDocument();
  await user.keyboard('{Control>}a{/Control}{Backspace}{Enter}');
  expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
  expect(onEdit).not.toHaveBeenCalled();
  await user.keyboard('{Escape}');
  expect(removeFile()).toBeInTheDocument();
  expect(attach()).toBeInTheDocument();
});

it.each(['Reply', 'Edit'])(
  'UIC-CHAT-2.1 UIC-CHAT-3.1 hides %s when the composer is unavailable and ends a hidden session',
  async (command) => {
    const { user, rerenderWith } = renderChat({ messages });
    const action = () => within(article('m1')).queryByRole('button', { name: command });
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: command }));
    await waitFor(() => expect(box()).toHaveFocus());
    rerenderWith({ messages, onSend: undefined });
    await user.hover(article('m1'));
    expect(action()).not.toBeInTheDocument();
    rerenderWith({ messages, isDisabled: true });
    await user.hover(article('m1'));
    expect(action()).not.toBeInTheDocument();
    rerenderWith({ messages });
    expect(box()).not.toHaveAccessibleDescription(/Editing|Replying/);
    await user.hover(article('m1'));
    expect(action()).toBeEnabled();
  },
);

it('UIC-CHAT-2.1 UIC-CHAT-3.1 omits Reply and Edit from the message menu without a composer', async () => {
  const { user } = renderChat({ messages, onSend: undefined });
  await user.pointer({ keys: '[MouseRight]', target: article('m1') });
  const menu = within(await screen.findByRole('menu', { name: 'Message actions' }));
  expect(menu.getByRole('menuitem', { name: 'Copy' })).toBeVisible();
  expect(menu.queryByRole('menuitem', { name: 'Reply' })).not.toBeInTheDocument();
  expect(menu.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
});
