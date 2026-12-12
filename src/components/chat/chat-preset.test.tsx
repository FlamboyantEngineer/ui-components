import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { article, assistantPeople, message, renderChat } from '../../../test/chat-fixtures.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';

installEditorDom();

const reply = message('r1', 'helper', {
  createdAt: '2026-04-20T10:01:00',
  parts: [
    { type: 'reasoning', id: 'think', text: 'Checking the cafes.', status: 'complete' },
    {
      type: 'tool-call',
      id: 'book',
      name: 'book_table',
      label: 'Book a table',
      status: 'approval-requested',
    },
    { type: 'text', text: 'The lakeside cafe has a table at noon.' },
  ],
});

const chat = {
  messages: [message('q1', 'sam', { text: 'Lunch?' }), reply],
  participants: assistantPeople,
  currentUserId: 'sam',
};

describe('Chat presets', () => {
  it('UIC-CHAT-1.11 draws a standard chat without the controls and parts that drive an assistant', () => {
    const onStop = vi.fn();
    const onApprove = vi.fn();
    const onFeedback = vi.fn();
    const { rerenderWith } = renderChat({
      ...chat,
      isPending: true,
      onStop,
      onApprove,
      onFeedback,
    });
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(article('r1').querySelector('.ui-chat-tool-call')).not.toBeNull();
    expect(article('r1').querySelector('.ui-chat-reasoning')).not.toBeNull();

    rerenderWith({ ...chat, preset: 'standard', isPending: true, onStop, onApprove, onFeedback });
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Good response' })).not.toBeInTheDocument();
    expect(article('r1').querySelector('.ui-chat-tool-call')).toBeNull();
    expect(article('r1').querySelector('.ui-chat-reasoning')).toBeNull();
    expect(article('r1')).toHaveTextContent('The lakeside cafe has a table at noon.');
    // A chat between people: avatars stay, and the composer offers emoji.
    expect(article('r1').querySelector('.ui-chat-message__avatar')).not.toBeNull();
    expect(screen.getByRole('button', { name: /emoji/i })).toBeInTheDocument();
  });

  it('UIC-CHAT-1.11 draws an assistant chat without avatars or names unless the host shows them', () => {
    const { rerenderWith } = renderChat({ ...chat, preset: 'assistant' });
    for (const id of ['q1', 'r1']) {
      expect(article(id).querySelector('.ui-chat-message__avatar')).toBeNull();
      expect(article(id)).toHaveAttribute('data-avatar-hidden');
      expect(article(id).querySelector('.ui-chat-message__author')).toBeNull();
    }
    expect(article('r1').querySelector('.ui-chat-tool-call')).not.toBeNull();
    rerenderWith({ ...chat, preset: 'assistant', showAvatars: true, showAuthorNames: true });
    expect(article('r1').querySelector('.ui-chat-message__avatar')).not.toBeNull();
    expect(article('r1').querySelector('.ui-chat-message__author')).not.toBeNull();
  });
});
