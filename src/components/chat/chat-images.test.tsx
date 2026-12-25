import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chat } from './chat.js';
import type { ChatPart } from './chat-part.js';
import { ChatParts } from './chat-parts.js';
import { ChatQuestion } from './chat-question.js';
import type { ChatQuestionItem } from './chat-question-model.js';
import { ChatReasoning } from './chat-reasoning.js';

const picture = '![a pear](https://example.com/pear.png)';

/** A question with a picture in each of its texts: title, body, description and preview. */
const question: ChatQuestionItem = {
  id: 'fruit',
  header: 'Fruit',
  question: `Which one, ${picture}?\n\n${picture}`,
  selectionMode: 'single',
  options: [
    { id: 'pear', label: 'Pear', description: picture, preview: picture },
    { id: 'fig', label: 'Fig', description: `${picture}\n\n- ripe` },
  ],
};

const parts: ChatPart[] = [
  { type: 'reasoning', id: 'why', text: picture, status: 'streaming' },
  { type: 'text', text: `Done. ${picture}` },
  { type: 'question', id: 'ask', questions: [question], status: 'pending' },
];

const pictureCount = 7;

/** Every picture of `parts` is a link to its source, and nothing loads. */
function expectLinks(count: number) {
  expect(document.querySelector('img')).toBeNull();
  const links = [...document.querySelectorAll('a.ui-markdown__image-link')];
  expect(links).toHaveLength(count);
  for (const link of links) expect(link).toHaveAttribute('href', 'https://example.com/pear.png');
}

function expectImages(count: number) {
  expect(document.querySelectorAll('img[src="https://example.com/pear.png"]')).toHaveLength(count);
  expect(document.querySelector('.ui-markdown__image-link')).toBeNull();
}

describe('Chat images', () => {
  it('UIC-CHAT-26.7 loads no image of a message until the host asks for them', () => {
    const { rerender } = render(<ChatParts isStreaming parts={parts} />);
    expectLinks(pictureCount - 1);
    screen.getByRole('radio', { name: 'Pear' }).focus();
    rerender(<ChatParts isStreaming parts={parts} />);
    expectLinks(pictureCount);
    rerender(<ChatParts isStreaming images="show" parts={parts} />);
    expectImages(pictureCount);
  });

  it('UIC-CHAT-26.7 passes messageImages of a chat to its messages', () => {
    const chat = {
      currentUserId: 'ana',
      participants: [{ id: 'helper', name: 'Helper', kind: 'assistant' as const }],
      messages: [
        {
          id: 'm1',
          authorId: 'helper',
          createdAt: '2026-03-02T09:00:00Z',
          parts: [{ type: 'text', text: picture } as const],
        },
      ],
    };
    const { rerender } = render(<Chat {...chat} virtualized={false} />);
    expectLinks(1);
    rerender(<Chat {...chat} virtualized={false} messageImages="show" />);
    expectImages(1);
  });

  it('UIC-CHAT-7.4 draws images in reasoning as links by default', () => {
    const { rerender } = render(<ChatReasoning text={picture} status="streaming" />);
    expectLinks(1);
    rerender(<ChatReasoning text={picture} status="streaming" images="show" />);
    expectImages(1);
  });

  it('UIC-CHAT-31.9 draws images in a settled question as links by default', () => {
    const card = { id: 'ask', questions: [question] };
    const answers = [{ questionId: 'fruit', optionIds: ['fig'] }];
    const { rerender } = render(<ChatQuestion {...card} status="answered" answers={answers} />);
    expectLinks(2);
    rerender(<ChatQuestion {...card} status="answered" answers={answers} images="show" />);
    expectImages(2);
    rerender(<ChatQuestion {...card} status="dismissed" images="show" />);
    expectImages(1);
  });
});
