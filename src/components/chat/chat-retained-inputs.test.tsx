import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { message, renderChat, type TestChatProps } from '../../../test/chat-fixtures.js';
import { deferred } from '../../../test/deferred.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

installEditorDom();

const question = (status: 'pending' | 'dismissed') =>
  message('question', 'ana', {
    parts: [
      {
        type: 'question',
        id: 'ask',
        status,
        questions: [{ id: 'note', question: 'Any notes?', selectionMode: 'none', options: [] }],
      },
    ],
  });

const approval = () =>
  message('approval', 'ana', {
    parts: [
      {
        type: 'tool-call',
        id: 'apply',
        name: 'apply_change',
        status: 'approval-requested',
        grouping: 'standalone',
      },
    ],
  });

describe('Conversation-owned interactive drafts', () => {
  it('UIC-CHAT-1.5 UIC-CHAT-32.7 retains an in-flight answer and its failure across removal and remount', async () => {
    let reject!: (error: Error) => void;
    const response = new Promise<void>((_resolve, fail) => {
      reject = fail;
    });
    const onAnswerQuestion = vi.fn(() => response);
    const options: TestChatProps = {
      conversationId: 'first',
      onAnswerQuestion,
      messages: [
        message('question', 'ana', {
          parts: [
            {
              type: 'question',
              id: 'ask',
              status: 'pending',
              questions: [
                { id: 'note', question: 'Any notes?', selectionMode: 'none', options: [] },
              ],
            },
          ],
        }),
      ],
    };
    const { user, rerenderWith } = renderChat(options);
    await user.type(screen.getByRole('textbox', { name: /Any notes/ }), 'Keep this answer');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    rerenderWith({ ...options, messages: [] });
    rerenderWith(options);
    expect(screen.getByRole('textbox', { name: /Any notes/ })).toHaveValue('Keep this answer');
    expect(screen.getByRole('button', { name: /Submit/ })).toHaveAttribute('aria-disabled', 'true');
    expect(onAnswerQuestion).toHaveBeenCalledTimes(1);
    await act(async () => reject(new Error('Try again')));
    expect(screen.getByRole('alert')).toHaveTextContent('Try again');
    expect(screen.getByRole('textbox', { name: /Any notes/ })).toHaveValue('Keep this answer');
  });

  it('UIC-CHAT-1.5 UIC-CHAT-42.2 retains a denial draft without stealing focus on remount and resets in another conversation', async () => {
    const options: TestChatProps = {
      conversationId: 'first',
      onDeny: vi.fn(),
      messages: [approval()],
    };
    const { user, rerenderWith } = renderChat(options);
    await user.click(screen.getByRole('button', { name: 'Deny' }));
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Keep the old version');
    await user.click(screen.getByRole('textbox', { name: 'Message' }));
    rerenderWith({ ...options, messages: [] });
    rerenderWith(options);
    expect(screen.getByRole('textbox', { name: /Reason/ })).toHaveValue('Keep the old version');
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus();
    rerenderWith({ ...options, conversationId: 'second' });
    expect(screen.queryByRole('textbox', { name: /Reason/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Deny' }));
    expect(screen.getByRole('textbox', { name: /Reason/ })).toHaveValue('');
  });

  it('UIC-CHAT-1.5 UIC-CHAT-42.3 takes no second decision after its card leaves and comes back while the first is stored', async () => {
    const storing = deferred();
    const onApprove = vi.fn(() => storing.promise);
    const onDeny = vi.fn();
    const options: TestChatProps = {
      conversationId: 'first',
      onApprove,
      onDeny,
      messages: [approval()],
    };
    const { user, rerenderWith } = renderChat(options);
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    rerenderWith({ ...options, messages: [] });
    rerenderWith(options);
    const approve = screen.getByRole('button', { name: /Approve/ });
    expect(approve).toHaveAttribute('data-pending', 'true');
    expect(screen.getByRole('button', { name: 'Deny' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(approve);
    approve.focus();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onApprove).toHaveBeenCalledTimes(1);
    await act(async () => storing.resolve());
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onApprove).toHaveBeenCalledTimes(2);
    expect(onDeny).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-32.7 ignores an earlier request after settlement and virtual remount begin a new lifetime', async () => {
    let rejectOld!: (error: Error) => void;
    let acceptNew!: () => void;
    const oldRequest = new Promise<void>((_resolve, reject) => {
      rejectOld = reject;
    });
    const newRequest = new Promise<void>((resolve) => {
      acceptNew = resolve;
    });
    const onAnswerQuestion = vi.fn().mockReturnValueOnce(oldRequest).mockReturnValue(newRequest);
    const options = {
      conversationId: 'first',
      onAnswerQuestion,
      messages: [question('pending')],
    };
    const { user, rerenderWith } = renderChat(options);
    await user.type(screen.getByRole('textbox', { name: /Any notes/ }), 'Old answer');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    rerenderWith({ ...options, messages: [question('dismissed')] });
    rerenderWith({ ...options, messages: [] });
    rerenderWith(options);
    await user.type(screen.getByRole('textbox', { name: /Any notes/ }), 'New answer');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await act(async () => rejectOld(new Error('Earlier failure')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('textbox', { name: /Any notes/ })).toHaveValue('New answer');
    await act(async () => acceptNew());
    expect(screen.getByRole('button', { name: 'Submit' })).not.toHaveAttribute('aria-disabled');
    expect(onAnswerQuestion).toHaveBeenCalledTimes(2);
  });
});
