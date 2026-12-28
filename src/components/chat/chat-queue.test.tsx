import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { box, editQueued, renderChat, type TestChatProps } from '../../../test/chat-fixtures.js';
import { deferred } from '../../../test/deferred.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import type { ChatQueueOperation } from './index.js';

installEditorDom();

const queue = [
  { id: 'a', text: 'First' },
  { id: 'b', text: 'Second' },
];
const map = { id: 'map', name: 'Map.pdf', mediaType: 'application/pdf' };
const plan = { id: 'plan', name: 'Plan.txt', mediaType: 'text/plain' };
const button = (name: string) => screen.getByRole('button', { name });
const remove = (position: number) => button(`Remove queued message ${position}`);
const edit = (position: number) => button(`Actions for queued message ${position}`);

describe('Chat queue operations', () => {
  it('UIC-CHAT-3.4 offers no active queue actions while disabled', async () => {
    const onQueueChange = vi.fn();
    const onSteer = vi.fn();
    const { user } = renderChat({ queue, onQueueChange, onSteer, isDisabled: true });
    for (const control of [
      edit(1),
      remove(1),
      button('Steer with queued message 1'),
      button('Reorder queued message 1'),
    ]) {
      expect(control).toBeDisabled();
      await user.click(control);
    }
    expect(onQueueChange).not.toHaveBeenCalled();
    expect(onSteer).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-3.4 shows a message waiting to steer with a busy Steer button at once', async () => {
    const onQueueChange = vi.fn();
    const onSteer = vi.fn();
    const waiting = [
      { id: 'a', text: 'First', isSteer: true },
      { id: 'b', text: 'Second' },
    ];
    const { user } = renderChat({ queue: waiting, onQueueChange, onSteer });
    // The pending button reads its label and the spinner's.
    const first = button('Steer with queued message 1 Waiting to steer');
    expect(first).toHaveAttribute('data-pending', 'true');
    expect(first).toHaveTextContent('Steer');
    expect(first.closest('li')).toHaveAttribute('data-steering', 'true');
    expect(button('Steer with queued message 2')).not.toHaveAttribute('data-pending');
    await user.click(first);
    expect(onSteer).not.toHaveBeenCalled();
    await user.click(remove(1));
    expect(onQueueChange).toHaveBeenCalledWith([waiting[1]], { type: 'remove', id: 'a' });
  });

  it('UIC-CHAT-3.4 scopes pending removals and their buttons to the conversation even with reused IDs', async () => {
    const removing = deferred();
    const onQueueChange = vi
      .fn<NonNullable<TestChatProps['onQueueChange']>>()
      .mockReturnValueOnce(removing.promise);
    const props = { queue, onQueueChange, onSteer: vi.fn() };
    const { user, rerenderWith } = renderChat({ ...props, conversationId: 'one' });
    await user.click(remove(1));
    await user.click(remove(1));
    expect(onQueueChange).toHaveBeenCalledTimes(1);
    rerenderWith({ ...props, conversationId: 'two' });
    await user.click(remove(2));
    expect(onQueueChange).toHaveBeenLastCalledWith([queue[0]], { type: 'remove', id: 'b' });
    await user.click(remove(1));
    expect(onQueueChange).toHaveBeenCalledTimes(3);
    rerenderWith({ ...props, conversationId: 'one' });
    expect(edit(1)).toBeDisabled();
    expect(button('Steer with queued message 1')).toBeDisabled();
    await act(async () => removing.resolve());
    expect(edit(1)).toBeEnabled();
  });

  it('UIC-CHAT-3.4 keeps the edit after failed removal, and only ends it on acceptance', async () => {
    const removing = deferred();
    const failure = new Error('Not removed');
    const onSendError = vi.fn();
    const onQueueChange = vi
      .fn<NonNullable<TestChatProps['onQueueChange']>>()
      .mockImplementationOnce(() => {
        throw failure;
      })
      .mockReturnValueOnce(removing.promise);
    const { user } = renderChat({ queue, onQueueChange, onSendError });
    await editQueued(user, 1);
    await user.keyboard(' change');
    await user.click(remove(1));
    expect(onSendError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(box()).toHaveTextContent('First change');
    await user.click(remove(1));
    expect(box()).toHaveAttribute('aria-disabled', 'true');
    await act(async () => removing.reject(failure));
    expect(box()).toHaveTextContent('First change');
    expect(box()).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(remove(1));
    expect(box()).not.toHaveAccessibleDescription(/Editing a queued message/);
    expect(onQueueChange).toHaveBeenLastCalledWith([queue[1]], { type: 'remove', id: 'a' });
  });

  it('UIC-CHAT-3.4 UIC-CHAT-3.7 sends a late refusal to the original conversation and keeps the new edit', async () => {
    const saving = deferred();
    const original = vi.fn();
    const current = vi.fn();
    const props = { queue, onQueueChange: () => saving.promise };
    const { user, rerenderWith } = renderChat({
      ...props,
      conversationId: 'one',
      onSendError: original,
    });
    await editQueued(user, 1);
    await user.keyboard('!{Enter}');
    rerenderWith({ ...props, conversationId: 'two', onSendError: current });
    await editQueued(user, 1);
    const failure = new Error('Not saved');
    await act(async () => saving.reject(failure));
    expect(original).toHaveBeenCalledExactlyOnceWith(failure);
    expect(current).not.toHaveBeenCalled();
    expect(box()).toHaveTextContent(/^First$/);
    expect(box()).toHaveAccessibleDescription(/Editing a queued message/);
  });

  it('UIC-CHAT-3.4 UIC-CHAT-3.2 reports complete mention and reference ranges, files and stable identity on Save', async () => {
    const tokens = [
      { start: 0, end: 6, id: 'trip', kind: 'reference', recordType: 'trip', label: 'TRIP-4' },
    ] as const;
    const entry = { id: 'queued', text: 'TRIP-4', tokens, replyTo: 'quoted', attachments: [map] };
    const onQueueChange = vi.fn();
    const { user } = renderChat({ queue: [entry], onQueueChange });
    await editQueued(user, 1);
    await user.keyboard(' @an');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}hello{Enter}');
    const text = 'TRIP-4 @Ana Lopez hello';
    const edited = [
      ...tokens,
      { start: 7, end: 17, id: 'ana', kind: 'mention', label: '@Ana Lopez' },
    ];
    expect(onQueueChange).toHaveBeenCalledExactlyOnceWith([{ ...entry, text, tokens: edited }], {
      type: 'edit',
      id: 'queued',
      text,
      tokens: edited,
      attachments: [map],
    });
  });

  it.each(['save', 'remove'])(
    'UIC-CHAT-3.5 keeps Retry and Remove unavailable during a queued %s',
    async (action) => {
      const waiting = deferred();
      const onRetryAttachment = vi.fn();
      const props = {
        queue,
        onQueueChange: () => waiting.promise,
        onSendError: vi.fn(),
        onRemoveAttachment: vi.fn(),
        onRetryAttachment,
      };
      const { user, rerenderWith } = renderChat(props);
      await editQueued(user, 1);
      rerenderWith({ ...props, attachments: [{ ...plan, error: 'Offline' }] });
      expect(button('Retry')).toBeEnabled();
      if (action === 'save') await user.keyboard('!{Enter}');
      else await user.click(remove(1));
      expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove Plan.txt' })).not.toBeInTheDocument();
      await act(async () => waiting.reject(new Error('Offline')));
      expect(button('Remove Plan.txt')).toBeEnabled();
      await user.click(button('Retry'));
      expect(onRetryAttachment).toHaveBeenCalledExactlyOnceWith(plan.id);
    },
  );

  it('UIC-CHAT-3.5 requires text when all retained files failed or are still uploading', async () => {
    const onQueueChange = vi.fn();
    const { user } = renderChat({
      queue: [
        {
          id: 'entry',
          text: '',
          attachments: [
            { ...map, error: 'Offline' },
            { ...plan, status: 'uploading' },
          ],
        },
      ],
      onQueueChange,
    });
    await editQueued(user, 1);
    await user.keyboard('{Enter}');
    expect(onQueueChange).not.toHaveBeenCalled();
    expect(box()).toHaveAccessibleDescription(/Editing a queued message/);
  });

  it('UIC-CHAT-3.4 UIC-CHAT-3.5 saves a file-only change without taking draft files, including after rejection', async () => {
    const saving = deferred();
    const failure = new Error('Offline');
    const onSendError = vi.fn();
    const persist = vi
      .fn<(operation: ChatQueueOperation) => void | Promise<void>>()
      .mockReturnValueOnce(saving.promise);
    const props: TestChatProps = {
      queue: [{ id: 'entry', text: '', attachments: [map] }],
      attachments: [{ ...map, id: 'draft', name: 'Draft.pdf' }],
      onQueueChange: (_next, operation) => persist(operation),
      onSendError,
    };
    const { user, rerenderWith } = renderChat(props);
    await editQueued(user, 1);
    await user.click(button('Remove Map.pdf'));
    expect(box()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(persist).not.toHaveBeenCalled();
    rerenderWith({
      ...props,
      attachments: [
        ...(props.attachments ?? []),
        plan,
        { ...plan, id: 'failed', error: 'Offline' },
        { ...plan, id: 'incomplete', status: 'uploading' },
      ],
    });
    await user.keyboard('{Enter}{Enter}');
    const operation = { type: 'edit', id: 'entry', text: '', tokens: [], attachments: [plan] };
    expect(persist).toHaveBeenCalledExactlyOnceWith(operation);
    await act(async () => saving.reject(failure));
    expect(onSendError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(box()).toHaveAccessibleDescription(/Editing a queued message/);
    await user.keyboard('{Enter}');
    expect(persist).toHaveBeenNthCalledWith(2, operation);
    expect(box()).not.toHaveAccessibleDescription(/Editing a queued message/);
  });
});

it('UIC-CHAT-3.4 preserves queue edits while the handler is missing', async () => {
  const onQueueChange = vi.fn();
  const { user, rerenderWith } = renderChat({ queue, onQueueChange });
  await editQueued(user, 1);
  await user.keyboard(' change');
  rerenderWith({ queue });
  expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
  expect(button('Cancel')).toBeEnabled();
  await user.keyboard('{Enter}');
  expect(box()).toHaveTextContent('First change');
  expect(onQueueChange).not.toHaveBeenCalled();
  rerenderWith({ queue, onQueueChange });
  await user.keyboard('{Enter}');
  expect(onQueueChange).toHaveBeenCalledExactlyOnceWith(
    [{ id: 'a', text: 'First change', tokens: [] }, queue[1]],
    { type: 'edit', id: 'a', text: 'First change', tokens: [], attachments: [] },
  );
});

it('UIC-CHAT-3.4 keeps an edit that is being saved in the queue a removal reports', async () => {
  const saving = deferred();
  const onQueueChange = vi
    .fn<NonNullable<TestChatProps['onQueueChange']>>()
    .mockReturnValueOnce(saving.promise);
  const three = [...queue, { id: 'c', text: 'Third' }];
  const { user } = renderChat({ queue: three, onQueueChange });
  await editQueued(user, 1);
  await user.keyboard(' edited{Enter}');
  expect(onQueueChange).toHaveBeenCalledTimes(1);
  await user.click(remove(2));
  const [next, operation] = onQueueChange.mock.lastCall ?? [];
  expect(operation).toEqual({ type: 'remove', id: 'b' });
  expect(next?.map(({ id, text }) => [id, text])).toEqual([
    ['a', 'First edited'],
    ['c', 'Third'],
  ]);
  await act(async () => saving.resolve());
});
