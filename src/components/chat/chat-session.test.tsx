import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { push, renderController } from '../../../test/chat-controller-fixtures.js';
import { article, assistantPeople, message, TestChat } from '../../../test/chat-fixtures.js';
import { deferred } from '../../../test/deferred.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { Chat, type ChatComposerConfig, type ChatProps } from './chat.js';
import type { ChatMessageData } from './chat-parts.js';
import type { ChatReaction } from './chat-reactions.js';
import type {
  ChatControllerComposer,
  ChatControllerReaction,
  ChatOutgoingMessage,
  ChatSendOptions,
} from './controller.js';
import type { ChatOutgoingMessage as PartMessage } from './parts.js';

installEditorDom();

function question(text: string) {
  return message('reply', 'helper', {
    parts: [
      {
        type: 'question',
        status: 'pending',
        id: 'ask',
        questions: [{ id: 'name', question: text, selectionMode: 'none', options: [] }],
      },
    ],
  });
}

describe('Chat sessions', () => {
  it('UIC-CHAT-1.1 UIC-CHAT-15.1 exposes the composer as a unit and shares payload types across entries', () => {
    expectTypeOf<ChatProps>().not.toHaveProperty('onSend');
    expectTypeOf<ChatComposerConfig>().toHaveProperty('onSend');
    expectTypeOf<ChatControllerComposer>().toExtend<ChatComposerConfig>();
    expectTypeOf<{ allowsReply: true }>().not.toExtend<ChatComposerConfig>();
    expectTypeOf<PartMessage>().toEqualTypeOf<ChatOutgoingMessage>();
    expectTypeOf<ChatSendOptions>().toHaveProperty('allowsEmpty');
    expectTypeOf<ChatControllerReaction>().toHaveProperty('messageId');
    expectTypeOf<{
      emoji: string;
      participantIds: string[];
      isReacted: true;
    }>().not.toExtend<ChatReaction>();
    const props = {
      messages: [message('one', 'sam')],
      currentUserId: 'sam',
      participants: assistantPeople,
    };
    const { rerender } = render(<Chat {...props} />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    rerender(<Chat {...props} composer={{ onSend: vi.fn() }} />);
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeVisible();
  });

  it('UIC-CHAT-1.5 UIC-CHAT-15.3 retains answers during polling and clears them on controller reset', async () => {
    const user = userEvent.setup();
    const { result } = renderController({ initialMessages: [question('A name?')] });
    const show = () => (
      <TestChat {...result.current.props} conversationId="same" participants={assistantPeople} />
    );
    const { rerender } = render(show());
    await user.type(screen.getByRole('textbox', { name: 'A name?' }), 'Taylor');
    act(() => result.current.updateMessages(() => [question('A name?')]));
    rerender(show());
    expect(screen.getByRole('textbox', { name: 'A name?' })).toHaveValue('Taylor');
    act(() => result.current.resetConversation([question('A city?')]));
    rerender(show());
    expect(screen.getByRole('textbox', { name: 'A city?' })).toHaveValue('');
  });

  it('UIC-CHAT-15.1 expires saved prop callbacks but keeps imperative commands current', () => {
    const upload = vi.fn();
    const { result, send } = renderController({ upload });
    const { props: saved, send: sendToCurrent } = result.current;
    const failed = message('same', 'helper', { status: 'error', error: 'Offline' });
    act(() => result.current.resetConversation([failed]));
    expect(result.current.props.sessionKey).not.toBe(saved.sessionKey);
    expect(result.current.props.canRetry(failed)).toBe(true);
    expect(saved.canRetry(failed)).toBe(false);
    act(() => {
      saved.onRetry(failed.id);
      saved.composer.onAttach?.([new File(['old'], 'old.txt')]);
      saved.composer.onQueueChange([{ id: 'old', text: 'queued' }]);
      saved.composer.onSend({ text: 'old' });
      saved.composer.onSendNow({ text: 'also old' });
    });
    expect(send).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(result.current.queue).toEqual([]);
    act(() => sendToCurrent({ text: 'current' }));
    act(() => result.current.props.composer.onSend({ text: 'next' }));
    const [next] = result.current.queue;
    act(() => {
      if (next) saved.composer.onSteer(next.id);
      saved.composer.onStop();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.isPending).toBe(true);
    expect(result.current.queue).toMatchObject([{ text: 'next' }]);
  });

  it('UIC-CHAT-1.4 offers Retry only for the reply this controller can retry', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'First' }));
    await push(at(), { type: 'error', message: 'Offline' });
    const show = () => <TestChat {...result.current.props} participants={assistantPeople} />;
    const { rerender } = render(show());
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
    act(() => result.current.send({ text: 'Second' }));
    await push(at(), { type: 'finish' });
    rerender(show());
    expect(screen.getByText('Offline')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    rerender(<TestChat messages={result.current.messages} onRetry={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });

  it('UIC-CHAT-2.2 clears a controlled rating with null', () => {
    const onFeedback = vi.fn();
    const view = (feedback: ChatMessageData['feedback']) => (
      <TestChat
        participants={assistantPeople}
        messages={[message('reply', 'helper', { feedback })]}
        onFeedback={onFeedback}
      />
    );
    const { rerender } = render(view('up'));
    expect(
      screen.getByRole('button', { name: 'Good response', pressed: true }),
    ).toBeInTheDocument();
    rerender(view(null));
    expect(
      screen.getByRole('button', { name: 'Good response', pressed: false }),
    ).toBeInTheDocument();
  });

  it.each([true, false])(
    'UIC-CHAT-2.2 reports a completed copy only within its original visit (switch %s)',
    async (switches) => {
      const user = userEvent.setup();
      const first = vi.fn();
      const last = vi.fn();
      const pending = deferred<void>();
      vi.spyOn(navigator.clipboard, 'writeText').mockReturnValue(pending.promise);
      const { rerender } = render(<TestChat conversationId="a" onCopy={first} />);
      await user.hover(article('m1'));
      await user.click(within(article('m1')).getByRole('button', { name: 'Copy' }));
      if (switches) rerender(<TestChat conversationId="b" onCopy={last} />);
      rerender(<TestChat conversationId="a" onCopy={last} />);
      await act(async () => {
        pending.resolve();
        await pending.promise;
      });
      expect(first).not.toHaveBeenCalled();
      if (switches) expect(last).not.toHaveBeenCalled();
      else expect(last).toHaveBeenCalledExactlyOnceWith('m1');
    },
  );
});
