import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { ChatList } from './chat-list.js';
import type { ChatConversation } from './chat-list-row.js';

const conversations: ChatConversation[] = Array.from({ length: 40 }, (_, index) => ({
  id: `chat-${String(index)}`,
  title: `Conversation ${String(index)}`,
}));

const list = (items: ChatConversation[]) => (
  <ChatList aria-label="Conversations" conversations={items} selectedKey="chat-1" />
);

describe('ChatList drawing (UIC-CHAT-16.2)', () => {
  it('UIC-CHAT-16.2 draws nothing when its parent renders with the same conversations', async () => {
    const { rerender } = render(list(conversations));
    const same = await countCommits(() => {
      rerender(list(conversations));
    });
    expect(same.drawn).toEqual({});
  });

  it('UIC-CHAT-16.2 draws only the row of a replaced conversation', async () => {
    const { rerender } = render(list(conversations));
    const edited = await countCommits(() => {
      rerender(
        list(
          conversations.map((item) =>
            item.id === 'chat-7' ? { ...item, title: 'Harvest plans' } : item,
          ),
        ),
      );
    });
    expect(edited.drawn.ChatListRow).toBe(1);
    expect(screen.getByRole('row', { name: /Harvest plans/ })).toBeVisible();
  });
});
