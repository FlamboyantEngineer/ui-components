import { describe, expect, it } from 'vitest';
import { message } from '../../../test/chat-fixtures.js';
import type { ChatMessageData } from './chat-conversation.js';
import type { ChatPart } from './chat-part.js';
import {
  type ChatSeen,
  countChatItems,
  countUnseenChatItems,
  isSameChatSeen,
  listUnseenChatItems,
  markAllChatSeen,
  markChatSeen,
} from './chat-seen.js';

const options = { currentUserId: 'sam' };

const tool = (id: string): ChatPart => ({
  type: 'tool-call',
  id,
  name: 'search',
  status: 'succeeded',
});
const text = (value: string): ChatPart => ({ type: 'text', text: value });

/** A reply from the assistant with the given parts. */
function reply(id: string, parts: ChatPart[], createdAt = '2026-04-20T10:00:00'): ChatMessageData {
  return { id, authorId: 'helper', createdAt, parts };
}

describe('Chat seen position', () => {
  it('UIC-CHAT-46.1 marks a message seen with everything it holds now', () => {
    const messages = [message('m1', 'ana'), reply('r1', [tool('t1'), tool('t2'), text('Done')])];
    expect(markChatSeen(messages, 'r1')).toEqual({
      messageId: 'r1',
      createdAt: '2026-04-20T10:00:00',
      hasContent: true,
      toolCalls: 2,
    });
    expect(markAllChatSeen(messages)?.messageId).toBe('r1');
    expect(markChatSeen(messages, 'gone')).toBeUndefined();
  });

  it('UIC-CHAT-46.1 never moves the position back', () => {
    const messages = [message('m1', 'ana'), message('m2', 'ana')];
    const later = markChatSeen(messages, 'm2');
    expect(markChatSeen(messages, 'm1', later)).toBe(later);
    const partial: ChatSeen = { messageId: 'r1', createdAt: 'x', hasContent: true, toolCalls: 3 };
    const fewer = markChatSeen([reply('r1', [tool('t1')])], 'r1', partial);
    expect(fewer).toMatchObject({ hasContent: true, toolCalls: 3 });
    expect(isSameChatSeen(later, markChatSeen(messages, 'm2'))).toBe(true);
    expect(isSameChatSeen(later, markChatSeen(messages, 'm1'))).toBe(false);
  });
});

describe('Chat unseen items', () => {
  it('UIC-CHAT-46.2 tells new messages from new tool calls', () => {
    const messages = [
      message('m1', 'ana'),
      message('m2', 'sam'),
      reply('r1', [text(''), tool('t1'), text('Found two'), tool('t2')]),
    ];
    const seen = markChatSeen(messages, 'm1');
    expect(listUnseenChatItems(messages, seen, options)).toEqual([
      { kind: 'message', messageId: 'r1', authorId: 'helper' },
      { kind: 'tool-call', messageId: 'r1', toolCallId: 't1', authorId: 'helper' },
      { kind: 'tool-call', messageId: 'r1', toolCallId: 't2', authorId: 'helper' },
    ]);
    expect(countUnseenChatItems(messages, seen, options)).toEqual({ messages: 1, toolCalls: 2 });
    const toolsOnly = listUnseenChatItems(messages, seen, options).filter(
      (item) => item.kind === 'tool-call',
    );
    expect(countChatItems(toolsOnly)).toEqual({ messages: 0, toolCalls: 2 });
  });

  it('UIC-CHAT-46.2 counts what arrives in a message seen before it filled in', () => {
    const started = [message('m1', 'sam'), reply('r1', [text('')])];
    const seen = markChatSeen(started, 'r1');
    const filled = [message('m1', 'sam'), reply('r1', [tool('t1'), text('Here it is')])];
    expect(countUnseenChatItems(started, seen, options)).toEqual({ messages: 0, toolCalls: 0 });
    expect(countUnseenChatItems(filled, seen, options)).toEqual({ messages: 1, toolCalls: 1 });
  });

  it("UIC-CHAT-46.2 leaves out the reader's own, system and deleted messages", () => {
    const messages = [
      message('m1', 'sam'),
      message('m2', undefined),
      message('m3', 'ana', { isDeleted: true }),
      reply('r1', [text('Kept')]),
    ];
    expect(listUnseenChatItems(messages, undefined, options).map((item) => item.messageId)).toEqual(
      ['r1'],
    );
  });

  it('UIC-CHAT-46.2 counts what was written after a seen message that is gone', () => {
    const seen: ChatSeen = {
      messageId: 'gone',
      createdAt: '2026-04-20T10:05:00',
      hasContent: true,
      toolCalls: 0,
    };
    const messages = [
      message('m1', 'ana', { createdAt: '2026-04-20T10:00:00' }),
      message('m2', 'ana', { createdAt: '2026-04-20T10:06:00' }),
    ];
    expect(listUnseenChatItems(messages, seen, options).map((item) => item.messageId)).toEqual([
      'm2',
    ]);
  });

  it('UIC-CHAT-46.1 UIC-CHAT-46.2 places a gone seen message by its instant, offsets and fractions included', () => {
    const seen: ChatSeen = {
      messageId: 'gone',
      createdAt: '2026-04-20T10:05:00+02:00',
      hasContent: true,
      toolCalls: 0,
    };
    const messages = [
      // 09:00Z is after 08:05Z, though its text sorts before the seen one's.
      message('m1', 'ana', { createdAt: '2026-04-20T09:00:00Z' }),
      message('m2', 'ana', { createdAt: '2026-04-20T08:04:59.5Z' }),
    ];
    expect(listUnseenChatItems(messages, seen, options).map((item) => item.messageId)).toEqual([
      'm1',
    ]);
    const fraction: ChatSeen = { ...seen, createdAt: '2026-04-20T08:00:00Z' };
    const later = [message('m3', 'ana', { createdAt: '2026-04-20T08:00:00.5Z' })];
    expect(listUnseenChatItems(later, fraction, options)).toHaveLength(1);
    // Marking moves on by the instant too, and unreadable times keep comparing as text.
    expect(markChatSeen(later, 'm3', fraction)?.messageId).toBe('m3');
    const unreadable: ChatSeen = { ...seen, createdAt: 'b' };
    expect(
      listUnseenChatItems([message('m4', 'ana', { createdAt: 'c' })], unreadable, options),
    ).toHaveLength(1);
  });
});
