// The Chat lab's links and typed line breaks: web addresses as links in every message and as chips
// the reader sends, and people's messages with the lines they typed.

import { useState } from 'react';
import { Chat, type ChatMessageData } from '../../src/components/chat/index.js';
import { pairPeople, readerId } from './chat-samples.js';
import { LabSection } from './chrome/index.js';

const [, partner] = pairPeople;

const linkMessages: ChatMessageData[] = [
  {
    id: 'links-1',
    authorId: partner?.id ?? readerId,
    createdAt: '2026-04-20T10:00:00',
    parts: [
      {
        type: 'text',
        text: 'Packing list\nPassport\nCharger\nThe ferry times are at www.example.com/ferry',
      },
    ],
  },
  {
    id: 'links-2',
    authorId: readerId,
    createdAt: '2026-04-20T10:02:00',
    parts: [{ type: 'text', text: 'Thanks!\nI also found https://example.org/map' }],
  },
];

/** Chat with webLinks and writtenLineBreaks: people's lines kept, addresses linked and sent as chips. */
export function ChatLinkCases() {
  const [messages, setMessages] = useState(linkMessages);
  return (
    <LabSection
      title="Links and typed line breaks"
      description="With webLinks, web addresses in every message are links, an address the reader sends is a chip that opens it, and the composer's button opens the draft's addresses. With writtenLineBreaks, people's messages keep the lines they typed."
    >
      <div data-lab-demo="chat-links" style={{ height: 420, maxWidth: 560 }}>
        <Chat
          currentUserId={readerId}
          participants={pairPeople}
          messages={messages}
          webLinks
          writtenLineBreaks
          composer={{
            onSend: (message) => {
              setMessages((current) => [
                ...current,
                {
                  id: `links-${current.length + 1}`,
                  authorId: readerId,
                  createdAt: '2026-04-20T10:05:00',
                  parts: [{ type: 'text', text: message.text, tokens: message.tokens }],
                },
              ]);
            },
          }}
        />
      </div>
    </LabSection>
  );
}
