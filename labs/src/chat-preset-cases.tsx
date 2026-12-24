// The Chat lab's presets: a standard chat between people and an assistant chat, side by side.

import { useEffect } from 'react';

import { Chat, type ChatMessageData } from '../../src/components/chat/index.js';
import { DockPanel, DockPanelPane } from '../../src/components/dock-panel/dock-panel.js';
import { Grid, Stack } from '../../src/components/layout/layout.js';
import { HelpGlyph } from '../../src/core/glyphs.js';
import { useCallbackLog, useLabModelChoice } from './chat-assistant-host.js';
import { plannerCommands } from './chat-everything-samples.js';
import { type LabRecentChat, useRecentChats } from './chat-history-samples.js';
import { usePeopleHost } from './chat-people-host.js';
import {
  ana,
  assistantPeople,
  planner,
  plannerId,
  readerId,
  teamPeople,
  textMessage,
} from './chat-samples.js';
import { LabSection } from './chrome/index.js';
import { LabReadout } from './lab-output.js';

const standardPeople = [...teamPeople, planner];

/** A team conversation: bursts from Ana and Ben, and a planner reply with its work trace. */
const standardMessages: ChatMessageData[] = [
  textMessage({
    id: 'std-1',
    authorId: 'ana',
    time: '2026-04-20T09:02:00',
    text: 'Morning! Who is in for the boat trip?',
  }),
  textMessage({
    id: 'std-2',
    authorId: 'ana',
    time: '2026-04-20T09:03:00',
    text: 'It leaves at 11 from the pier.',
  }),
  textMessage({
    id: 'std-3',
    authorId: 'ana',
    time: '2026-04-20T09:06:00',
    text: 'Tickets are 18 each.',
  }),
  textMessage({ id: 'std-4', authorId: 'ben', time: '2026-04-20T09:20:00', text: 'Count me in.' }),
  textMessage({
    id: 'std-5',
    authorId: 'ben',
    time: '2026-04-20T09:31:00',
    text: 'Actually, can we take the later one at 2?',
  }),
  {
    id: 'std-6',
    authorId: plannerId,
    createdAt: '2026-04-20T09:32:00',
    parts: [
      {
        type: 'reasoning',
        id: 'std-thought',
        status: 'complete',
        durationMs: 3000,
        text: 'Check the afternoon sailings.',
      },
      {
        type: 'tool-call',
        id: 'std-search',
        name: 'search_sailings',
        label: 'Searched',
        target: 'boat trips at 14:00',
        status: 'succeeded',
      },
      { type: 'text', text: 'The 2 pm boat has seats for four, and it is back by 5.' },
    ],
  },
  textMessage({
    id: 'std-7',
    authorId: readerId,
    time: '2026-04-20T09:40:00',
    text: 'The 2 pm one works for me.',
    delivery: 'read',
  }),
];

function HeaderLog({ log, demo }: { log: readonly string[]; demo: string }) {
  return (
    <LabReadout
      name={`${demo}-log`}
      label="Header and /settings"
      value={log.join(' · ') || 'none'}
    />
  );
}

const anaReplies = ['Great, 2 pm it is.', 'I will book the tickets.', 'See you at the pier!'];
const plannerReplies = ['Here is what I found.', 'Done. Anything else?', 'Sure, one moment.'];

/** The standard chat: people, with an agent among them, and none of the agent controls. */
function StandardDemo() {
  const host = usePeopleHost({
    initialMessages: standardMessages,
    replier: { id: ana.id, replies: anaReplies },
  });
  return (
    <Stack space="sm" data-lab-demo="preset-standard">
      <h3>Standard chat</h3>
      <div style={{ height: 560 }}>
        <Chat
          {...host}
          preset="standard"
          participants={standardPeople}
          currentUserId={readerId}
          conversationId="lab-preset-standard"
          title="Boat trip"
          composer={{ ...host.composer, placeholder: 'Message the group' }}
        />
      </div>
    </Stack>
  );
}

/**
 * The assistant chat's header row, search, AI settings, history and New chat, each press noted in
 * the log under the chat; `/settings` in the composer runs the same AI settings.
 */
function useAssistantHeader() {
  const [log, record] = useCallbackLog();
  const header = {
    showSearch: true,
    onOpenSettings: () => record('AI settings'),
    onOpenHistory: () => record('history'),
    onNewChat: () => record('New chat'),
  };
  return { header, log, record };
}

interface AssistantConversationProps {
  chat: LabRecentChat;
  recent: ReturnType<typeof useRecentChats>;
  header: ReturnType<typeof useAssistantHeader>;
  label: string;
}

/** One conversation of an assistant preset; it hands its messages back as they change. */
function AssistantConversation({ chat, recent, header, label }: AssistantConversationProps) {
  const host = usePeopleHost({
    initialMessages: chat.messages,
    replier: { id: plannerId, replies: plannerReplies },
  });
  const { modelPicker } = useLabModelChoice();
  const { id, title } = chat.conversation;
  const { saveMessages } = recent;
  useEffect(() => saveMessages(id, host.messages), [saveMessages, id, host.messages]);
  return (
    <Chat
      {...host}
      {...header.header}
      preset="assistant"
      aria-label={label}
      title={title}
      participants={assistantPeople}
      currentUserId={readerId}
      conversationId={id}
      historyMenu={recent.historyMenu}
      onHistorySelect={(picked) => {
        header.record(`open ${picked}`);
        recent.onHistorySelect(picked);
      }}
      composer={{
        ...host.composer,
        modelPicker,
        commands: plannerCommands,
        placeholder: 'Ask the planner, or type / for a command',
      }}
    />
  );
}

/** An assistant preset's open chat, mounted afresh as the history menu opens another, and its log. */
function useAssistantWithHistory({ prefix, label }: { prefix: string; label: string }) {
  const recent = useRecentChats(prefix);
  const header = useAssistantHeader();
  return {
    log: header.log,
    chat: recent.open ? (
      <AssistantConversation
        key={recent.open.conversation.id}
        chat={recent.open}
        recent={recent}
        header={header}
        label={label}
      />
    ) : null,
  };
}

/** The assistant chat: one person and an agent, without avatars or names. */
function AssistantDemo() {
  const { chat, log } = useAssistantWithHistory({
    prefix: 'lab-preset-assistant',
    label: 'Conversation with the planner',
  });
  return (
    <Stack space="sm" data-lab-demo="preset-assistant">
      <h3>Assistant chat</h3>
      <div style={{ height: 560 }}>{chat}</div>
      <HeaderLog log={log} demo="preset-assistant" />
    </Stack>
  );
}

/** The assistant chat in a dock panel beside the host's page, as a side assistant. */
function DockedAssistantDemo() {
  const { chat, log } = useAssistantWithHistory({
    prefix: 'lab-preset-docked',
    label: 'Conversation with the docked assistant',
  });
  return (
    <Stack space="sm" data-lab-demo="preset-assistant-docked">
      <h3>Assistant chat, docked</h3>
      <div style={{ display: 'flex', height: 480, border: '1px solid var(--ref-border)' }}>
        <div style={{ flex: '1 1 0', minWidth: 0, padding: 16, overflow: 'auto' }}>
          <h4 style={{ marginTop: 0 }}>Settings page</h4>
          <p>The host&apos;s page. The assistant sits in the dock beside it.</p>
        </div>
        <DockPanel
          label="Assistant"
          defaultSize={380}
          minSize={260}
          minMainSize={200}
          overlayBelow={480}
        >
          <DockPanelPane id="assistant" label="Assistant" icon={HelpGlyph}>
            {chat}
          </DockPanelPane>
        </DockPanel>
      </div>
      <HeaderLog log={log} demo="preset-assistant-docked" />
    </Stack>
  );
}

export function ChatPresetCases() {
  return (
    <LabSection
      title="Presets"
      description="Two ready styles a host picks with preset. standard is a chat between people, with or without agents: the default look without agent controls (no reasoning, tool calls, Stop, queue, feedback or approvals). assistant is a person talking to an agent: the default look without avatars or names, in the transcript or the header, with the model picker and the + menu (commands and sending options). Here its header row reads, from the right, New chat, history, AI settings and search, and typing /settings in the composer runs the same AI settings; each press shows under the chat. History (historyMenu) opens a search over the recent chats: type to filter the titles (try “Sunday” to find a long title by its ending, or “cafe” without the accent), use the arrow keys and Enter or click to switch chats; each keeps its messages and draft. The magnifying glass searches the open conversation. In both, a message’s time keeps its line below the bubble and shows on hover, only on the last message of a burst (one author’s messages within 5 minutes; groupGap changes it). Below them, the assistant chat docked beside a page."
    >
      <Grid columns={2} minColumnWidth="md">
        <StandardDemo />
        <AssistantDemo />
      </Grid>
      <DockedAssistantDemo />
    </LabSection>
  );
}
