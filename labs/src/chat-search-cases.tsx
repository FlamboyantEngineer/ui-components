// The Chat lab's search marks: a conversation whose words to find stand in every kind of text a
// message draws, so the search marks the words themselves wherever they are.

import { Chat, type ChatMessageData, type ChatTextToken } from '../../src/components/chat/index.js';
import { tripSources } from './chat-parts-samples.js';
import { ana, assistantPeople, plannerId, readerId } from './chat-samples.js';
import { LabSection } from './chrome/index.js';
import { getLabReference, labRecords } from './reference-samples.js';
import { requireDefined } from './require-defined.js';

const trip = requireDefined(labRecords[0]);

const question = '@Ana Lopez, is TRIP-4 still right for Lisbon?';

/** A token over `label` where it first occurs in `text`. */
function tokenOver(text: string, label: string, token: Omit<ChatTextToken, 'start' | 'end'>) {
  const start = text.indexOf(label);
  return { ...token, start, end: start + label.length };
}

const reply = [
  '## Lisbon by the water',
  '',
  'The [Lisbon ferry times](https://example.com/lisbon-ferries) change in spring [1]. Show `lisbon-pass` at the gate.',
  '',
  '| Day | Lisbon plan |',
  '| --- | --- |',
  '| Saturday | The castle above **Lisbon** |',
  '| Sunday | The tram from [Lisbon centre](https://example.com/centre) |',
  '',
  '- A Lisbon card covers the tram',
  '',
  '> Lisbon is hilly: bring good shoes.',
  '',
  '```text',
  'lisbon-pass: two days',
  '```',
].join('\n');

const messages: ChatMessageData[] = [
  {
    id: 'search-question',
    authorId: readerId,
    createdAt: '2026-04-20T10:02:00',
    parts: [
      {
        type: 'text',
        text: question,
        tokens: [
          tokenOver(question, '@Ana Lopez', { kind: 'mention', id: ana.id, label: '@Ana Lopez' }),
          tokenOver(question, trip.label, {
            kind: 'reference',
            id: trip.id,
            label: trip.label,
            recordType: trip.recordType,
          }),
        ],
      },
    ],
  },
  {
    id: 'search-reply',
    authorId: plannerId,
    createdAt: '2026-04-20T10:02:20',
    parts: [
      { type: 'text', text: reply },
      { type: 'sources', id: 'search-sources', sources: tripSources },
      { type: 'code', language: 'python', code: 'route = "Lisbon to Sintra"' },
    ],
  },
  {
    id: 'search-other',
    authorId: readerId,
    createdAt: '2026-04-20T10:03:00',
    parts: [{ type: 'text', text: 'Porto can wait for the next trip.' }],
  },
];

/** A searchable chat whose words to find are in prose, links, a table, chips, code and quotes. */
function SearchDemo() {
  return (
    <div data-lab-demo="search" style={{ height: 620, maxWidth: 640 }}>
      <Chat
        messages={messages}
        participants={[...assistantPeople, ana]}
        currentUserId={readerId}
        conversationId="lab-search"
        title="Trip planner"
        getReference={getLabReference}
        showSearch
        composer={{ placeholder: 'Message the planner', onSend: () => {} }}
      />
    </div>
  );
}

export function ChatSearchCases() {
  return (
    <LabSection
      title="Search marks"
      description="Search for Lisbon: the words are marked where they stand, in the heading, the prose, the links, the table, the list, the quote, the inline and fenced code, the code part and the reference chip's name. Search for Ana to mark the mention. The current match's message is tinted; Enter steps to the next."
    >
      <SearchDemo />
    </LabSection>
  );
}
