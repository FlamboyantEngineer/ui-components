import { describe, expect, it } from 'vitest';
import type { ChatMessageData } from './chat-parts.js';
import { type ChatRequests, forgetRemovedRequests, rememberRequests } from './chat-requests.js';

const reply = (id: string): ChatMessageData => ({
  id,
  createdAt: '2026-04-20T10:00:00Z',
  parts: [
    {
      type: 'tool-call',
      id: `call-${id}`,
      name: 'write_file',
      args: { text: 'Long text' },
      status: 'succeeded',
      approval: { decision: 'approved' },
    },
  ],
});

describe('chat requests', () => {
  it('UIC-CHAT-13.1 forgets the requests of messages that left, but not the running reply’s', () => {
    const requests: ChatRequests = new Map();
    rememberRequests(requests, [reply('one'), reply('two'), reply('three')]);
    forgetRemovedRequests(requests, [reply('three')], 'two');
    expect([...requests.keys()]).toEqual(['two', 'three']);
  });
});
