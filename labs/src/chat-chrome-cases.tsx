// The Chat lab's chrome: the header with participants, search and host controls, and a ChatList
// beside the chat that switches conversations, each with its own draft.

import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Chat,
  type ChatConversation,
  ChatList,
  type ChatMessageData,
  type ChatParticipant,
} from '../../src/components/chat/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { LoadingCard } from '../../src/components/loading-overlay/loading-overlay.js';
import { usePeopleHost } from './chat-people-host.js';
import { ana, ben, getLabNow, mia, reader, readerId, textMessage } from './chat-samples.js';
import { LabSection } from './chrome/index.js';
import { requireDefined } from './require-defined.js';

interface LabConversation {
  id: string;
  title: string;
  participants: ChatParticipant[];
  messages: ChatMessageData[];
}

const conversations: LabConversation[] = [
  {
    id: 'chrome-ana',
    title: 'Ana Lopez',
    participants: [reader, ana],
    messages: [
      textMessage({
        id: 'chrome-ana-1',
        authorId: 'ana',
        time: '2026-04-20T09:40:00',
        text: 'Did you find the tickets?',
      }),
      textMessage({
        id: 'chrome-ana-2',
        authorId: readerId,
        time: '2026-04-20T09:42:00',
        text: 'Yes, two for the 10:15 boat.',
        delivery: 'read',
      }),
    ],
  },
  {
    id: 'chrome-team',
    title: 'Weekend team',
    participants: [reader, ana, { ...ben, statusLabel: undefined }, mia],
    messages: [
      textMessage({
        id: 'chrome-team-1',
        authorId: 'ben',
        time: '2026-04-20T08:00:00',
        text: 'Bikes or the bus to the coast?',
      }),
      textMessage({
        id: 'chrome-team-2',
        authorId: 'mia',
        time: '2026-04-20T08:03:00',
        text: 'Bikes, if the wind is calm.',
      }),
      textMessage({
        id: 'chrome-team-3',
        authorId: 'ana',
        time: '2026-04-20T08:05:00',
        text: 'The wind is calm until noon.',
      }),
    ],
  },
  {
    id: 'chrome-ben',
    title: 'Ben Carter',
    participants: [reader, ben],
    messages: [
      textMessage({
        id: 'chrome-ben-1',
        authorId: 'ben',
        time: '2026-04-19T16:00:00',
        text: 'Thanks for the map!',
      }),
    ],
  },
];

/** A row of the conversation list for a lab conversation. */
function toListRow(conversation: LabConversation): ChatConversation {
  const last = conversation.messages.at(-1);
  const text = last?.parts[0]?.type === 'text' ? last.parts[0].text : undefined;
  return {
    id: conversation.id,
    title: conversation.title,
    lastMessage: text,
    time: last?.createdAt,
    participants: conversation.participants
      .filter((participant) => participant.id !== readerId)
      .map((participant) => ({
        id: participant.id,
        name: participant.name,
        presence: participant.status,
        presenceLabel: participant.statusLabel,
      })),
  };
}

/** One conversation's chat; mounted per conversation, so each keeps its own messages. */
function ConversationChat({ conversation }: { conversation: LabConversation }) {
  const host = usePeopleHost({ initialMessages: conversation.messages });
  const [isMuted, setMuted] = useState(false);
  const [checking, setChecking] = useState(false);
  return (
    <Chat
      {...host}
      participants={conversation.participants}
      currentUserId={readerId}
      conversationId={conversation.id}
      title={conversation.id === 'chrome-ben' ? undefined : conversation.title}
      getNow={getLabNow}
      showSearch
      allowsCopy
      headerActions={
        <>
          <Button size="sm" variant="ghost" isSelected={isMuted} onChange={setMuted}>
            {isMuted ? 'Muted' : 'Mute'}
          </Button>
          <Button size="sm" onPress={() => setChecking(true)}>
            Check route
          </Button>
        </>
      }
      isTranscriptInert={checking}
      transcriptOverlay={
        checking && (
          <Stack space="sm">
            <LoadingCard label="Checking the route…" />
            <Button onPress={() => setChecking(false)}>Stop checking</Button>
          </Stack>
        )
      }
    />
  );
}

function ChromeDemo() {
  const [selectedKey, setSelectedId] = useState('chrome-team');
  const selected =
    conversations.find((entry) => entry.id === selectedKey) ?? requireDefined(conversations[0]);
  return (
    <div
      data-lab-demo="chrome"
      style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1fr) 2fr', gap: 16 }}
    >
      <div style={{ height: 480 }}>
        <ChatList
          conversations={conversations.map(toListRow)}
          selectedKey={selectedKey}
          onSelectionChange={setSelectedId}
          getNow={getLabNow}
        />
      </div>
      <div style={{ height: 480 }}>
        <ConversationChat key={selected.id} conversation={selected} />
      </div>
    </div>
  );
}

export function ChatChromeCases() {
  return (
    <LabSection
      title="Header, search and conversation list"
      description="Search for wind, then switch conversations to clear the search and restore the other draft. Ben’s conversation keeps the search and header controls without a title. Open the team avatars to see each person’s presence. Check route pauses the transcript while you can still mute, type or stop the check."
    >
      <ChromeDemo />
    </LabSection>
  );
}
