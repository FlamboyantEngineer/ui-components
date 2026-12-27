import { act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { push, renderController, settle } from '../../../test/chat-controller-fixtures.js';
import { beanQuestions } from '../../../test/chat-question-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { ChatQueuedMessage, ChatUploadFunction } from './chat-controller.js';
import type { ChatMessageData } from './chat-conversation.js';

const answers = [{ questionId: 'q1', optionIds: ['black'] }];

/** Refuses every message it is handed, keeping what it saw. */
function refuse(seen: ChatQueuedMessage[]) {
  return (message: ChatQueuedMessage) => {
    seen.push(message);
    throw new Error('Not registered yet.');
  };
}

describe('useChatController steers the host prepares', () => {
  it('UIC-CHAT-12.10 prepares a file steer before delivery and keeps a refused one first in the queue', async () => {
    const { result, at, send } = renderController({
      upload: vi.fn<ChatUploadFunction>().mockResolvedValue({ url: 'pantry' }),
    });
    act(() => result.current.send({ text: 'First' }));
    const steers: ChatMessageData[] = [];
    at().context.onSteer((message) => steers.push(message));
    act(() => result.current.send({ text: 'Later' }));
    act(() => result.current.props.composer.onAttach?.([new File(['Beans'], 'pantry.txt')]));
    await settle();
    const seen: ChatQueuedMessage[] = [];
    act(() => {
      expect(() => result.current.sendNow({ text: '' }, { prepare: refuse(seen) })).toThrow(
        'Not registered yet.',
      );
    });
    // The handler and the transcript get nothing; the files left the composer with the message.
    expect(seen).toMatchObject([{ text: '', attachments: [{ name: 'pantry.txt' }] }]);
    expect(steers).toEqual([]);
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.props.composer.attachments).toEqual([]);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['', 'Later']);
    const refused = requireDefined(result.current.queue[0]);
    act(() => {
      expect(() => result.current.steer(refused.id, { prepare: refuse(seen) })).toThrow(
        'Not registered yet.',
      );
    });
    expect(result.current.queue[0]).toBe(refused);
    const prepare = vi.fn();
    act(() => result.current.steer(refused.id, { prepare }));
    expect(prepare).toHaveBeenCalledExactlyOnceWith(refused);
    expect(steers).toMatchObject([
      { isSteer: true, parts: [{ type: 'files', attachments: [{ name: 'pantry.txt' }] }] },
    ]);
    expect(result.current.queue.map((entry) => entry.text)).toEqual(['Later']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(at().context.signal.aborted).toBe(false);
  });

  it('UIC-CHAT-12.10 prepares only a steer the running reply takes now', async () => {
    const { result, at, send } = renderController();
    const prepare = vi.fn();
    act(() => result.current.sendNow({ text: 'Idle' }, { prepare }));
    expect(send).toHaveBeenCalledTimes(1);
    // Without a handler the steer waits first in the queue and goes out as the next turn.
    act(() => result.current.sendNow({ text: 'Waits' }, { prepare }));
    const waiting = requireDefined(result.current.queue[0]);
    act(() => result.current.steer(waiting.id, { prepare }));
    expect(result.current.queue).toEqual([waiting]);
    at().context.onSteer(() => {});
    act(() => result.current.sendNow({ text: '  ' }, { prepare }));
    act(() => result.current.steer('gone', { prepare }));
    act(() => result.current.props.composer.onQueuedEditChange(waiting.id));
    act(() => result.current.steer(waiting.id, { prepare }));
    expect(result.current.queue).toEqual([waiting]);
    expect(prepare).not.toHaveBeenCalled();
    await push(at(), { type: 'finish' });
  });

  it('UIC-CHAT-13.6 steers the running reply with an answer that joins no transcript', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    const steers: ChatMessageData[] = [];
    at().context.onSteer((message) => steers.push(message));
    await push(
      at(),
      { type: 'text-delta', text: 'Checking the pantry. ' },
      { type: 'question', id: 'card', questions: beanQuestions },
    );
    const reply = requireDefined(result.current.messages[1]);
    act(() => result.current.props.onAnswerQuestion(target('card'), answers));
    expect(steers).toMatchObject([
      {
        authorId: 'ana',
        isSteer: true,
        replyTo: reply.id,
        parts: [{ type: 'question', id: 'card', status: 'answered', answers }],
      },
    ]);
    // The answered card stays in the reply, which streams on where it is.
    expect(result.current.messages.map((message) => [message.id, message.status])).toEqual([
      [result.current.messages[0]?.id, undefined],
      [reply.id, 'streaming'],
    ]);
    expect(result.current.messages[1]?.parts.at(-1)).toMatchObject({ status: 'answered' });
    await push(at(), { type: 'text-delta', text: 'Done.' }, { type: 'finish' });
    expect(result.current.isPending).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages).toHaveLength(2);
  });

  it('UIC-CHAT-13.6 steers with a dismissal too, and without a handler continues after the reply', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    const steers: ChatMessageData[] = [];
    at().context.onSteer((message) => steers.push(message));
    await push(at(), { type: 'question', id: 'card', questions: beanQuestions });
    act(() => result.current.props.onDismissQuestion(target('card')));
    expect(steers).toMatchObject([{ isSteer: true, parts: [{ id: 'card', status: 'dismissed' }] }]);
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(1);
    act(() => result.current.send({ text: 'Plan lunch' }));
    await push(at(), { type: 'question', id: 'card-2', questions: beanQuestions });
    act(() => result.current.props.onAnswerQuestion(target('card-2'), answers));
    expect(send).toHaveBeenCalledTimes(2);
    await push(at(), { type: 'finish' });
    expect(send).toHaveBeenCalledTimes(3);
    expect(at().messages.at(-1)?.parts[0]).toMatchObject({ status: 'answered', answers });
  });
});
