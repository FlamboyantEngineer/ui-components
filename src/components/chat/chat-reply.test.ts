import { describe, expect, it } from 'vitest';
import { listPrompts } from './chat-model.js';
import type { ChatMessageData } from './chat-parts.js';
import {
  type ChatReaderResponse,
  createOutgoingMessage,
  findAwaitingMessage,
  isAwaitingReader,
  recordResponse,
  toDismissal,
} from './chat-reply.js';

const reply: ChatMessageData = {
  id: 'reply',
  authorId: 'helper',
  createdAt: '2026-04-20T10:00:00.000Z',
  parts: [
    {
      type: 'tool-call',
      id: 'call',
      name: 'delete_draft',
      status: 'approval-requested',
      approval: { scopeLabel: 'this chat' },
    },
    { type: 'question', id: 'card', questions: [], status: 'pending' },
    {
      type: 'tool-call',
      id: 'done',
      name: 'delete_draft',
      status: 'approval-requested',
      approval: { decision: 'approved' },
    },
  ],
};

describe('Reader responses', () => {
  it('UIC-CHAT-13.2 records a response only on a part that waits and fits it', () => {
    const answers = [{ questionId: 'q', optionIds: ['a'] }];
    const question = { type: 'question', status: 'answered', answers } as const;
    expect(recordResponse(reply, 'call', question).parts[0]).toBe(reply.parts[0]);
    expect(recordResponse(reply, 'card', question).parts[1]).toMatchObject({
      status: 'answered',
      answers,
    });
    const denial = { type: 'approval', decision: 'denied', reason: 'No' } as const;
    expect(recordResponse(reply, 'card', denial).parts[1]).toBe(reply.parts[1]);
    expect(recordResponse(reply, 'done', denial).parts[2]).toBe(reply.parts[2]);
    expect(recordResponse(reply, 'call', denial).parts[0]).toMatchObject({
      status: 'denied',
      approval: { scopeLabel: 'this chat', decision: 'denied', reason: 'No' },
    });
  });

  it('UIC-CHAT-13.5 tells the parts that wait for the reader', () => {
    expect(reply.parts.map(isAwaitingReader)).toEqual([true, true, false]);
    expect(isAwaitingReader({ type: 'question', id: 'q', questions: [], status: 'answered' })).toBe(
      false,
    );
    expect(isAwaitingReader({ type: 'text', text: 'Hi' })).toBe(false);
  });

  it('UIC-CHAT-13.4 dismisses a question and denies an approval', () => {
    expect(reply.parts.map(toDismissal).slice(0, 2)).toEqual([
      { type: 'approval', decision: 'denied' },
      { type: 'question', status: 'dismissed', answers: [] },
    ]);
    const dismissal: ChatReaderResponse = { type: 'question', status: 'dismissed', answers: [] };
    expect(findAwaitingMessage([reply], { messageId: reply.id, partId: 'card' }, dismissal)).toBe(
      reply,
    );
    expect(
      findAwaitingMessage([reply], { messageId: reply.id, partId: 'done' }, dismissal),
    ).toBeUndefined();
  });

  it('UIC-CHAT-12.6 builds the reader message and lists their prompts', () => {
    const author = { authorId: 'ana', createdAt: '2026-04-20T10:00:00.000Z' };
    const files = [{ id: 'f', name: 'soup.png', mediaType: 'image/png' }];
    const sent = createOutgoingMessage({ id: 'm', text: 'Like this?', attachments: files }, author);
    expect(sent).toEqual({
      id: 'm',
      ...author,
      parts: [
        { type: 'files', attachments: files },
        { type: 'text', text: 'Like this?' },
      ],
    });
    const twoParts: ChatMessageData = {
      ...sent,
      id: 'm2',
      parts: [
        { type: 'text', text: 'First line' },
        {
          type: 'text',
          text: '/summarize @Ada please',
          tokens: [
            { start: 0, end: 10, kind: 'command', id: 'summarize', label: '/summarize' },
            { start: 11, end: 15, kind: 'mention', id: 'ada', label: '@Ada' },
          ],
        },
      ],
    };
    // The pills come back as the composer edits them: bare labels, at their place in the joined text.
    expect(listPrompts([sent, reply, twoParts], 'ana')).toEqual([
      { text: 'Like this?', tokens: [] },
      {
        text: 'First line\n\n/summarize @Ada please',
        tokens: [
          { start: 12, end: 22, kind: 'command', id: 'summarize', label: 'summarize' },
          { start: 23, end: 27, kind: 'mention', id: 'ada', label: 'Ada' },
        ],
      },
    ]);
  });
});
