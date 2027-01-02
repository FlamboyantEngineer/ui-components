import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { Chat } from './chat.js';
import type { ChatPart } from './chat-part.js';
import { ChatParts } from './chat-parts.js';
import { ChatQuestion } from './chat-question.js';
import type { ChatQuestionItem } from './chat-question-model.js';
import { ChatReasoning } from './chat-reasoning.js';

installEditorDom();

/** How many line breaks each Markdown text draws. */
const breaks = () =>
  [...document.querySelectorAll('[data-format="markdown"]')].map(
    (text) => text.querySelectorAll('br').length,
  );

const question: ChatQuestionItem = {
  id: 'where',
  header: 'Where',
  question: 'Which guide, www.example.com or [settings](app:settings)?',
  selectionMode: 'single',
  options: [
    { id: 'web', label: 'Web', description: 'See https://example.org/guide' },
    { id: 'app', label: 'App' },
  ],
};

const parts: ChatPart[] = [
  { type: 'reasoning', id: 'why', text: 'Read www.example.net first.', status: 'streaming' },
  { type: 'text', text: 'Docs at www.example.com. Open [settings](app:settings).' },
  { type: 'text', text: 'Plain https://example.org/plain\nnext line', format: 'plain' },
  { type: 'question', id: 'ask', questions: [question], status: 'pending' },
];

describe('Chat links and line breaks', () => {
  it('UIC-CHAT-26.8 links written addresses and host schemes in text, reasoning and questions', () => {
    const { rerender } = render(<ChatParts isStreaming parts={parts} />);
    expect(screen.queryByRole('link', { name: /example/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'settings' })).not.toBeInTheDocument();
    rerender(<ChatParts isStreaming parts={parts} webLinks linkSchemes={['app']} />);
    expect(screen.getByRole('link', { name: /^www\.example\.net/ })).toHaveAttribute(
      'href',
      'https://www.example.net',
    );
    expect(screen.getAllByRole('link', { name: /^www\.example\.com/ })).toHaveLength(2);
    expect(screen.getByRole('link', { name: /^https:\/\/example\.org\/plain/ })).toHaveAttribute(
      'href',
      'https://example.org/plain',
    );
    expect(
      screen.getByRole('link', { name: /^https:\/\/example\.org\/guide/ }),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'settings' })) {
      expect(link).toHaveAttribute('href', 'app:settings');
    }
  });

  it('UIC-CHAT-26.8 draws the line breaks of Markdown text with lineBreaks', () => {
    const typed: ChatPart[] = [{ type: 'text', text: 'First line\nSecond line' }];
    const { container, rerender } = render(<ChatParts parts={typed} />);
    const text = () => htmlElement(container.querySelector('[data-format="markdown"]'));
    expect(text().querySelectorAll('br')).toHaveLength(0);
    rerender(<ChatParts parts={typed} lineBreaks />);
    expect(text().querySelectorAll('br')).toHaveLength(1);
  });

  it('UIC-CHAT-26.8 takes links in ChatReasoning and ChatQuestion on their own', () => {
    render(<ChatReasoning text="See www.example.net" status="streaming" webLinks />);
    expect(screen.getByRole('link', { name: /^www\.example\.net/ })).toBeInTheDocument();
    render(
      <ChatQuestion
        id="q"
        questions={[question]}
        status="pending"
        linkSchemes={['app']}
        webLinks
      />,
    );
    const [card] = screen.getAllByRole('group', { name: /Which guide/ });
    if (!card) throw new Error('The question card is missing.');
    expect(within(card).getByRole('link', { name: 'settings' })).toHaveAttribute(
      'href',
      'app:settings',
    );
    expect(within(card).getByRole('link', { name: /^www\.example\.com/ })).toBeInTheDocument();
  });

  it('UIC-CHAT-1.14 keeps people’s typed line breaks and passes links to every message', () => {
    const chat = {
      currentUserId: 'ana',
      participants: [
        { id: 'ana', name: 'Ana', kind: 'person' as const },
        { id: 'ben', name: 'Ben', kind: 'person' as const },
        { id: 'helper', name: 'Helper', kind: 'assistant' as const },
      ],
      messages: ['ana', 'ben', 'helper'].map((authorId, index) => ({
        id: `m${index}`,
        authorId,
        createdAt: `2026-03-02T09:0${index}:00Z`,
        parts: [
          { type: 'text', text: `${authorId} one\n${authorId} two www.example.com` } as const,
        ],
      })),
    };
    const { rerender } = render(<Chat {...chat} virtualized={false} />);
    expect(breaks()).toEqual([0, 0, 0]);
    expect(screen.queryByRole('link', { name: /^www\.example\.com/ })).not.toBeInTheDocument();
    rerender(<Chat {...chat} virtualized={false} writtenLineBreaks webLinks />);
    expect(breaks()).toEqual([1, 1, 0]);
    expect(screen.getAllByRole('link', { name: /^www\.example\.com/ })).toHaveLength(3);
  });

  it('UIC-CHAT-1.14 turns a sent web address into a chip and offers the draft link in the composer', async () => {
    const user = userEvent.setup();
    const address = 'https://docs.example.com';
    const sent = {
      id: 'm1',
      authorId: 'ana',
      createdAt: '2026-03-02T09:00:00Z',
      parts: [
        {
          type: 'text',
          text: `Read ${address}`,
          tokens: [{ start: 5, end: 29, kind: 'reference', id: address, label: address }],
        } as const,
      ],
    };
    const onSend = vi.fn();
    render(
      <Chat
        currentUserId="ana"
        participants={[{ id: 'ana', name: 'Ana', kind: 'person' }]}
        messages={[sent]}
        virtualized={false}
        composer={{ onSend }}
        webLinks
      />,
    );
    expect(screen.getByRole('link', { name: /^https:\/\/docs\.example\.com/ })).toHaveAttribute(
      'href',
      address,
    );
    await user.click(screen.getByRole('textbox', { name: /Message/ }));
    await user.keyboard('See www.example.org');
    expect(screen.getByRole('link', { name: /Open link in draft/ })).toHaveAttribute(
      'href',
      'https://www.example.org',
    );
  });
});
