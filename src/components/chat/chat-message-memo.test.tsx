import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { article, assistantPeople, renderChat } from '../../../test/chat-fixtures.js';
import { SparklesGlyph } from '../../core/glyphs.js';
import type { ChatProps } from './chat.js';
import type { ChatCustomPart, ChatMessageData } from './chat-parts.js';

/** A complete reply by the helper whose only part is a custom card, unless `fields` say. */
function reply(id: string, fields: Partial<ChatMessageData> = {}): ChatMessageData {
  return {
    id,
    authorId: 'helper',
    createdAt: '2026-04-20T10:01:00',
    status: 'complete',
    parts: [{ type: 'custom', id: `${id}-card`, name: 'card' }],
    ...fields,
  };
}

const saved = reply('saved', {
  parts: [
    { type: 'custom', id: 'saved-card', name: 'card' },
    {
      type: 'tool-call',
      id: 'book',
      name: 'book_table',
      label: 'Book a table',
      status: 'approval-requested',
      approval: { scopeLabel: 'this trip' },
    },
  ],
});
const streaming = (text: string) =>
  reply('live', {
    status: 'streaming',
    parts: [
      { type: 'custom', id: 'live-card', name: 'card' },
      { type: 'text', text, status: 'streaming' },
    ],
  });

/**
 * The options a host writes inline, created afresh on every call as a host's render does: each
 * custom part it draws is recorded in `drawn`, labelled by `version`.
 */
function inlineOptions(drawn: string[], version: string, icon?: ReactNode): Partial<ChatProps> {
  return {
    participants: assistantPeople,
    currentUserId: 'sam',
    getNow: () => new Date('2026-04-20T10:30:00'),
    renderPart: (part: ChatCustomPart) => {
      drawn.push(part.id ?? '');
      return `${part.id ?? ''} ${version}`;
    },
    toolRenderers: { book_table: { render: () => `Booking ${version}`, replaces: 'body' } },
    onApprove: ({ partId: id }) => {
      drawn.push(`approve ${id} ${version}`);
    },
    onDeny: () => undefined,
    onAnswerQuestion: () => undefined,
    getReference: () => undefined,
    feedbackReasons: ['Too long'],
    onReact: () => undefined,
    loadEmoji: async () => [],
    onRecentEmojiChange: () => undefined,
    toolGlyphs: { search_trains: SparklesGlyph },
    thinkingIcon: icon ?? (
      <svg viewBox="0 0 8 8">
        <path d="M0 0h8" />
      </svg>
    ),
  };
}

describe('Chat message memoisation (UIC-CHAT-1.5)', () => {
  it('updates an unchanged message when a rendering function changes', () => {
    const drawn: string[] = [];
    const messages = [saved, streaming('Saturday')];
    const { rerenderWith } = renderChat({ ...inlineOptions(drawn, 'v1'), messages });
    expect(drawn).toContain('saved-card');
    drawn.length = 0;

    rerenderWith({ ...inlineOptions(drawn, 'v2'), messages });
    expect(drawn).toContain('saved-card');
    expect(article('saved')).toHaveTextContent('saved-card v2');
    expect(article('saved')).toHaveTextContent('Booking v2');
  });

  it('keeps a stable renderer while the last reply streams and event callbacks change', () => {
    const drawn: string[] = [];
    const options = inlineOptions(drawn, 'stable');
    const { rerenderWith } = renderChat({ ...options, messages: [saved, streaming('Saturday')] });
    drawn.length = 0;
    rerenderWith({
      ...options,
      onReact: () => undefined,
      messages: [saved, streaming('Saturday at')],
    });
    expect(drawn).toEqual(['live-card']);
    expect(article('live')).toHaveTextContent('Saturday at');
  });

  it('refreshes an existing tool when only its render function changes', () => {
    const messages = [saved];
    const options = { participants: assistantPeople, messages };
    const { rerenderWith } = renderChat({
      ...options,
      toolRenderers: { book_table: { render: () => 'First booking' } },
    });
    expect(article('saved')).toHaveTextContent('First booking');
    rerenderWith({
      ...options,
      toolRenderers: { book_table: { render: () => 'Updated booking' } },
    });
    expect(article('saved')).toHaveTextContent('Updated booking');
    expect(article('saved')).not.toHaveTextContent('First booking');
  });

  it('drops a removed tool renderer when a different tool replaces it', () => {
    const messages = [saved];
    const options = { participants: assistantPeople, messages };
    const renderer = { render: () => 'Booking details' };
    const { rerenderWith } = renderChat({ ...options, toolRenderers: { book_table: renderer } });
    expect(article('saved')).toHaveTextContent('Booking details');
    rerenderWith({ ...options, toolRenderers: { search: renderer } });
    expect(article('saved')).not.toHaveTextContent('Booking details');
  });

  it('calls the latest callback of a message that did not render again', async () => {
    const drawn: string[] = [];
    const messages = [saved];
    const options = inlineOptions(drawn, 'v1');
    const { rerenderWith, user } = renderChat({ ...options, messages });
    drawn.length = 0;
    rerenderWith({ ...options, onApprove: inlineOptions(drawn, 'v2').onApprove, messages });
    expect(drawn).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(drawn).toEqual(['approve book v2']);
  });

  it('draws the latest options in a message that renders again', () => {
    const drawn: string[] = [];
    const { rerenderWith } = renderChat({ ...inlineOptions(drawn, 'v1'), messages: [saved] });
    rerenderWith({
      ...inlineOptions(drawn, 'v2'),
      messages: [{ ...saved, isEdited: true }],
    });
    expect(article('saved')).toHaveTextContent('saved-card v2');
    expect(article('saved')).toHaveTextContent('Booking v2');
  });

  it('shows options as they come and go', () => {
    const drawn: string[] = [];
    const messages = [saved];
    const { rerenderWith } = renderChat({ ...inlineOptions(drawn, 'v1'), messages });
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    const { onApprove: _approve, ...withoutApprove } = inlineOptions(drawn, 'v2');
    rerenderWith({ ...withoutApprove, messages });
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('draws every message again when a render option comes or goes', () => {
    const drawn: string[] = [];
    const messages = [saved];
    const { rerenderWith } = renderChat({ ...inlineOptions(drawn, 'v1'), messages });
    expect(article('saved')).toHaveTextContent('Booking v1');
    const { toolRenderers: _tools, ...withoutTools } = inlineOptions(drawn, 'v2');
    rerenderWith({ ...withoutTools, messages });
    expect(article('saved')).not.toHaveTextContent('Booking');
    expect(article('saved')).toHaveTextContent('saved-card v2');
  });

  it('draws a thinking icon that changes, and keeps one that draws the same', () => {
    const drawn: string[] = [];
    const messages = [saved, reply('wait', { status: 'streaming', parts: [] })];
    const options = inlineOptions(drawn, 'v1');
    const { container, rerenderWith } = renderChat({ ...options, messages });
    drawn.length = 0;
    rerenderWith({ ...options, thinkingIcon: inlineOptions(drawn, 'v2').thinkingIcon, messages });
    expect(drawn).toEqual([]);

    const dot = (
      <svg viewBox="0 0 8 8">
        <circle r="4" />
      </svg>
    );
    rerenderWith({ ...options, thinkingIcon: dot, messages });
    expect(container.querySelector('circle')).toBeInTheDocument();
    expect(container.querySelector('path[d="M0 0h8"]')).not.toBeInTheDocument();
  });
});
