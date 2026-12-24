import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Chat, type ChatProps } from './chat.js';
import type { ChatMessageData, ChatParticipant } from './chat-parts.js';

const participants: ChatParticipant[] = [
  { id: 'ana', name: 'Ana', kind: 'person' },
  { id: 'helper', name: 'Helper', kind: 'assistant' },
];
const question: ChatMessageData = {
  id: 'm1',
  authorId: 'ana',
  createdAt: '2026-05-04T09:00:00Z',
  parts: [{ type: 'text', text: 'Which pears are ripe?' }],
};
const reply = (text: string): ChatMessageData => ({
  id: 'm2',
  authorId: 'helper',
  createdAt: '2026-05-04T09:00:10Z',
  status: 'streaming',
  parts: [{ type: 'text', text }],
});

const host = {
  onOpenSettings: vi.fn(),
  onNewChat: vi.fn(),
  composer: {
    onSend: vi.fn(),
    modelPicker: {
      models: [{ id: 'small', label: 'Small' }],
      model: 'small',
      onModelChange: vi.fn(),
    },
  },
};

const chat = (text: string, preset: ChatProps['preset']) => (
  <Chat
    preset={preset}
    title="Pears"
    showSearch
    participants={participants}
    currentUserId="ana"
    messages={[question, reply(text)]}
    {...host}
  />
);

describe('Chat drawing while a reply streams', () => {
  it.each([undefined, 'assistant'] as const)(
    'UIC-CHAT-1.5 draws neither the header nor the composer for one more word (preset %s)',
    async (preset) => {
      const { rerender } = render(chat('The green', preset));
      expect(screen.getByRole('heading', { name: 'Pears' })).toBeVisible();
      expect(screen.getByRole('textbox')).toBeVisible();
      const counts = await countCommits(() => {
        rerender(chat('The green ones', preset));
      });
      expect(await screen.findByText('The green ones')).toBeVisible();
      expect(counts.drawn.ChatMessageView).toBe(1);
      expect(counts.drawn).not.toHaveProperty('ChatHeader');
      expect(counts.drawn).not.toHaveProperty('ChatComposer');
      expect(counts.drawn).not.toHaveProperty('RichComposer');
    },
  );
});
