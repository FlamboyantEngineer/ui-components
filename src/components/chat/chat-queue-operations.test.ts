import { describe, expect, it } from 'vitest';
import { applyQueueOperation } from './chat-queue-operations.js';

const queue = [
  {
    id: 'a',
    text: 'First',
    attachments: [{ id: 'map', name: 'Map.pdf', mediaType: 'text/plain' }],
  },
  { id: 'b', text: 'Second' },
  { id: 'c', text: 'Third' },
];
const idsOf = (list: readonly { id: string }[]) => list.map(({ id }) => id);

describe('queue operations', () => {
  it('UIC-CHAT-3.4 applies an edit, a removal and a reorder one after the other', () => {
    const edit = { type: 'edit', id: 'a', text: 'New', tokens: [], attachments: [] } as const;
    const edited = applyQueueOperation(queue, edit);
    expect(edited[0]).toEqual({ id: 'a', text: 'New', tokens: [], attachments: [] });
    expect(edited[1]).toBe(queue[1]);
    const reordered = applyQueueOperation(edited, { type: 'reorder', ids: ['c', 'a', 'b'] });
    expect(idsOf(reordered)).toEqual(['c', 'a', 'b']);
    const removed = applyQueueOperation(reordered, { type: 'remove', id: 'a' });
    expect(idsOf(removed)).toEqual(['c', 'b']);
  });

  it('UIC-CHAT-3.4 keeps messages a waiting reorder does not name after the others', () => {
    expect(idsOf(applyQueueOperation(queue, { type: 'reorder', ids: ['b', 'a'] }))).toEqual([
      'b',
      'a',
      'c',
    ]);
  });
});
