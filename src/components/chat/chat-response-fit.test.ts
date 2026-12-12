import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  push,
  renderController,
  settle,
  type TestStream,
  textMessage,
} from '../../../test/chat-controller-fixtures.js';
import type { ChatReaderResponse } from './chat-controller.js';

const draftCall = { type: 'tool-call', id: 'call-1', name: 'delete_draft' } as const;
const questions = [
  {
    id: 'q1',
    question: 'Which beans?',
    selectionMode: 'single',
    options: [{ id: 'black', label: 'Black beans' }],
  },
] as const;
const answers = [{ questionId: 'q1', optionIds: ['black'] }];

/** What a tracked `waitFor` settled with, once it has. */
interface TrackedResponse {
  value?: ChatReaderResponse;
}

/** Calls the stream's `waitFor(id)` and records what it settles with. */
function track(stream: TestStream, id: string) {
  const outcome: TrackedResponse = {};
  void stream.context.waitFor(id).then((value) => (outcome.value = value));
  return outcome;
}

describe('useChatController responses that do not fit', () => {
  it('UIC-CHAT-13.1 records an older card dismissal without answering another reply’s approval', async () => {
    const older = {
      ...textMessage('old', 'helper', ''),
      parts: [{ type: 'question', id: 'call-1', questions, status: 'pending' } as const],
    };
    const { result, at, target } = renderController({
      initialMessages: [older, textMessage('notice', 'ana', 'Next')],
    });
    act(() => result.current.send({ text: 'Clean up' }));
    await push(at(), draftCall, { type: 'approval-request', id: 'call-1', await: true });
    const outcome = track(at(), 'call-1');
    act(() => result.current.props.onDismissQuestion({ messageId: 'old', partId: 'call-1' }));
    await settle();
    expect(result.current.messages[0]?.parts[0]).toMatchObject({ status: 'dismissed' });
    expect(outcome.value).toBeUndefined();
    act(() => result.current.props.onApprove(target('call-1')));
    await settle();
    expect(outcome.value).toEqual({ type: 'approval', decision: 'approved' });
  });

  it('UIC-CHAT-13.1 fails a stream that reuses a request id within one reply', async () => {
    const { result, at } = renderController();
    act(() => result.current.send({ text: 'Clean up' }));
    await push(at(), draftCall, { type: 'approval-request', id: 'call-1', await: true });
    const waiting = at().context.waitFor('call-1');
    await push(at(), { type: 'question', id: 'call-1', questions, await: true });
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    expect(result.current.messages[1]?.status).toBe('error');
    expect(result.current.isPending).toBe(false);
  });

  it('UIC-CHAT-13.1 leaves an awaited question waiting when it receives a decision', async () => {
    const { target, result, at } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(at(), { type: 'question', id: 'card', questions, await: true });
    const outcome = track(at(), 'card');
    act(() => result.current.props.onApprove(target('card')));
    act(() => result.current.props.onDeny(target('card'), 'No'));
    await settle();
    expect(outcome.value).toBeUndefined();
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'pending' });
    act(() => result.current.props.onAnswerQuestion(target('card'), answers));
    await settle();
    expect(outcome.value).toEqual({ type: 'question', status: 'answered', answers });
    act(() => result.current.props.onDismissQuestion(target('card')));
    await settle();
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'answered', answers });
  });

  it('UIC-CHAT-13.1 leaves an awaited approval waiting when it receives answers', async () => {
    const { target, result, at } = renderController();
    act(() => result.current.send({ text: 'Clean up' }));
    await push(at(), draftCall, { type: 'approval-request', id: 'call-1', await: true });
    const outcome = track(at(), 'call-1');
    act(() => result.current.props.onAnswerQuestion(target('call-1'), []));
    act(() => result.current.props.onDismissQuestion(target('call-1')));
    await settle();
    expect(outcome.value).toBeUndefined();
    expect(result.current.messages[1]?.parts[0]).toMatchObject({ status: 'approval-requested' });
    act(() => result.current.props.onApprove(target('call-1')));
    await settle();
    expect(outcome.value).toEqual({ type: 'approval', decision: 'approved' });
  });

  it('UIC-CHAT-13.2 continues the reply only for a response that fits its part', async () => {
    const { target, result, at, send } = renderController();
    act(() => result.current.send({ text: 'Plan dinner' }));
    await push(
      at(),
      { type: 'question', id: 'card', questions },
      draftCall,
      { type: 'approval-request', id: 'call-1' },
      { type: 'finish' },
    );
    act(() => result.current.props.onApprove(target('card')));
    act(() => result.current.props.onAnswerQuestion(target('call-1'), answers));
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.messages[1]?.parts).toMatchObject([
      { status: 'pending' },
      { status: 'approval-requested' },
    ]);
    act(() => result.current.props.onAnswerQuestion(target('card'), answers));
    expect(send).toHaveBeenCalledTimes(1);
    act(() => result.current.props.onApprove(target('call-1')));
    expect(send).toHaveBeenCalledTimes(2);
    expect(at().messages.at(-1)?.parts).toMatchObject([
      { status: 'answered', answers },
      { status: 'running', approval: { decision: 'approved' } },
    ]);
  });
});
