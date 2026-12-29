// Seen messages: chats in a dock panel keep working while their pane is hidden, and each pane's tab
// counts what the reader has not seen, new messages and new tool calls apart (UIC-CHAT-46).

import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Chat,
  type ChatMessageData,
  type ChatPart,
  type ChatParticipant,
  type ChatUnseenItem,
  useChatSeen,
} from '../../src/components/chat/index.js';
import { DockPanel, DockPanelPane } from '../../src/components/dock-panel/dock-panel.js';
import type { IconSource } from '../../src/components/icon/icon.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { CheckGlyph, SparklesGlyph, TerminalGlyph, UsersGlyph } from '../../src/core/glyphs.js';
import { ana, getLabNow, planner, reader, readerId, textMessage } from './chat-samples.js';
import { LabSection, mountLab } from './chrome/index.js';
import { useLabLog } from './lab-output.js';

/** Which unseen things a tab counts. */
type CountFilter = 'both' | 'messages' | 'tool-calls';

const filters: { id: CountFilter; label: string }[] = [
  { id: 'both', label: 'Both' },
  { id: 'messages', label: 'Messages' },
  { id: 'tool-calls', label: 'Tool calls' },
];

const isFilter = (value: unknown): value is CountFilter =>
  filters.some((filter) => filter.id === value);

interface LabChat {
  id: string;
  label: string;
  icon: IconSource;
  author: ChatParticipant;
  participants: ChatParticipant[];
  opening: ChatMessageData[];
}

const builder: ChatParticipant = { id: 'builder', name: 'Build agent', kind: 'assistant' };

const plannerChat: LabChat = {
  id: 'planner',
  label: 'Trip planner',
  icon: SparklesGlyph,
  author: planner,
  participants: [reader, planner],
  opening: [
    textMessage({
      id: 'p1',
      authorId: readerId,
      time: '2026-04-20T10:00:00',
      text: 'Plan Saturday in Lisbon.',
    }),
    textMessage({
      id: 'p2',
      authorId: planner.id,
      time: '2026-04-20T10:01:00',
      text: 'Start in Alfama, then the castle.',
    }),
  ],
};

const teamChat: LabChat = {
  id: 'team',
  label: 'Team',
  icon: UsersGlyph,
  author: ana,
  participants: [reader, ana],
  opening: [
    textMessage({
      id: 't1',
      authorId: ana.id,
      time: '2026-04-20T09:40:00',
      text: 'Are we still on for Saturday?',
    }),
    textMessage({
      id: 't2',
      authorId: readerId,
      time: '2026-04-20T09:42:00',
      text: 'Yes, 9 at the gate.',
    }),
  ],
};

const buildChat: LabChat = {
  id: 'build',
  label: 'Build agent',
  icon: TerminalGlyph,
  author: builder,
  participants: [reader, builder],
  opening: [
    textMessage({
      id: 'b1',
      authorId: readerId,
      time: '2026-04-20T09:50:00',
      text: 'Run the checks.',
    }),
    textMessage({
      id: 'b2',
      authorId: builder.id,
      time: '2026-04-20T09:51:00',
      text: 'All checks passed.',
    }),
  ],
};

let sequence = 0;
const nextId = (prefix: string) => `${prefix}-${(sequence += 1)}`;

/** A tool call the agent ran. */
const toolCall = (): ChatPart => ({
  type: 'tool-call',
  id: nextId('call'),
  name: 'search_places',
  label: 'Searched places',
  status: 'succeeded',
});

/** One chat's conversation and what the reader has seen of it. */
function useLabChat(chat: LabChat, onUnseen: (items: readonly ChatUnseenItem[]) => void) {
  const [messages, setMessages] = useState<ChatMessageData[]>(chat.opening);
  const seen = useChatSeen({ messages, currentUserId: readerId, onUnseen });
  const post = (parts: ChatPart[]) =>
    setMessages((list) => [
      ...list,
      { id: nextId(chat.id), authorId: chat.author.id, createdAt: new Date().toISOString(), parts },
    ]);
  /** Adds a tool call to the last message when it is the agent's, else a new message with one. */
  const runTool = () =>
    setMessages((list) => {
      const last = list.at(-1);
      if (last?.authorId !== chat.author.id)
        return [
          ...list,
          {
            id: nextId(chat.id),
            authorId: chat.author.id,
            createdAt: new Date().toISOString(),
            parts: [toolCall()],
          },
        ];
      return [...list.slice(0, -1), { ...last, parts: [...last.parts, toolCall()] }];
    });
  return {
    messages,
    seen,
    postMessage: () =>
      post([{ type: 'text', text: `Update ${sequence + 1} from ${chat.author.name}.` }]),
    runTool,
  };
}

type LabChatState = ReturnType<typeof useLabChat>;

/** The count a tab shows for the filter. */
function tabCount(state: LabChatState, filter: CountFilter): number {
  const { messages, toolCalls } = state.seen.count;
  if (filter === 'messages') return messages;
  if (filter === 'tool-calls') return toolCalls;
  return messages + toolCalls;
}

function SeenDemo() {
  const [filter, setFilter] = useState<CountFilter>('both');
  const notifications = useLabLog('notifications', {
    label: 'Notifications',
    limit: 6,
    separator: ' · ',
  });
  const notify = (chat: LabChat) => (items: readonly ChatUnseenItem[]) =>
    notifications.add(
      ...items.map(
        (item) => `${chat.label}: ${item.kind === 'message' ? 'new message' : 'new tool call'}`,
      ),
    );
  const states = [
    { chat: plannerChat, state: useLabChat(plannerChat, notify(plannerChat)) },
    { chat: teamChat, state: useLabChat(teamChat, notify(teamChat)) },
    { chat: buildChat, state: useLabChat(buildChat, notify(buildChat)) },
  ];
  return (
    <div
      data-lab-demo="seen"
      style={{ display: 'flex', height: 460, maxWidth: 960, border: '1px solid var(--ref-border)' }}
    >
      <div style={{ flex: '1 1 0', minWidth: 0, padding: 16, overflow: 'auto' }}>
        <SegmentedChoice
          aria-label="Tabs count"
          sizing="content"
          options={filters}
          value={filter}
          onChange={(value) => setFilter(isFilter(value) ? value : 'both')}
        />
        {states.map(({ chat, state }) => (
          <div
            key={chat.id}
            role="group"
            aria-label={chat.label}
            style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}
          >
            <strong style={{ minWidth: 100 }}>{chat.label}</strong>
            <Button size="sm" onPress={state.postMessage}>
              New message
            </Button>
            <Button size="sm" onPress={state.runTool}>
              New tool call
            </Button>
            <output data-lab-output={`unseen-${chat.id}`}>
              {state.seen.count.messages} messages, {state.seen.count.toolCalls} tool calls
            </output>
          </div>
        ))}
        {notifications.output}
      </div>
      <DockPanel label="Conversations" defaultSize={380} minSize={280} minMainSize={240}>
        {states.map(({ chat, state }) => (
          <DockPanelPane
            key={chat.id}
            id={chat.id}
            label={chat.label}
            icon={chat.icon}
            count={tabCount(state, filter)}
            actions={[
              {
                id: 'read',
                label: 'Mark all as read',
                icon: CheckGlyph,
                onPress: state.seen.markAllSeen,
              },
            ]}
          >
            <Chat
              aria-label={`Conversation: ${chat.label}`}
              messages={state.messages}
              participants={chat.participants}
              currentUserId={readerId}
              getNow={getLabNow}
              seen={state.seen.seen}
              onSeenChange={state.seen.onSeenChange}
            />
          </DockPanelPane>
        ))}
      </DockPanel>
    </div>
  );
}

mountLab(
  <LabSection
    title="Chats in a dock panel"
    description="Each pane holds a chat that keeps going while its pane is hidden. Post a message or run a tool call in a chat whose pane is not shown: its tab counts it, as the filter says (new messages, new tool calls or both), and the notification log shows what onUnseen reported. Showing the pane marks what comes into view as seen, and the count goes. Collapse the panel and everything counts. Mark all as read, in each pane's actions, clears it without looking."
  >
    <SeenDemo />
  </LabSection>,
);
