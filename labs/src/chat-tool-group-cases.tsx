// The Chat lab's assistant tool groups: host labels for a group that only inspects, beside the
// default labels a mixed group keeps, in a live assistant chat.

import {
  Chat,
  type ChatMessageData,
  type ChatSendFunction,
  type ChatToolGroup,
  type ChatToolGroupLabels,
  useChatController,
} from '../../src/components/chat/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { agentTiming, sleep, streamText } from './chat-agent-stream.js';
import { assistantPeople, nextLabId, plannerId, readerId } from './chat-samples.js';
import { LabSection } from './chrome/index.js';

/** A group that only reads and searches inspects: "Inspecting…", then "Inspected". */
export function labToolGroupLabels(group: ChatToolGroup): ChatToolGroupLabels | undefined {
  return group.kinds.every((kind) => kind === 'read' || kind === 'search')
    ? { running: 'Inspecting…', complete: 'Inspected', glyphKind: 'search' }
    : undefined;
}

const history: ChatMessageData[] = [
  {
    id: 'groups-q1',
    authorId: readerId,
    createdAt: '2026-04-20T10:00:00',
    parts: [{ type: 'text', text: 'Is the ferry on Sunday in the notes?' }],
  },
  {
    id: 'groups-r1',
    authorId: plannerId,
    createdAt: '2026-04-20T10:00:20',
    parts: [
      { type: 'text', text: 'Let me look through the trip notes.' },
      {
        type: 'tool-call',
        id: 'groups-search',
        name: 'search_notes',
        label: 'Searched the notes',
        target: 'ferry Sunday',
        kind: 'search',
        status: 'succeeded',
      },
      {
        type: 'tool-call',
        id: 'groups-read',
        name: 'read_file',
        label: 'Read',
        target: 'trip-notes.md',
        kind: 'read',
        status: 'succeeded',
      },
      { type: 'text', text: 'Yes: the notes have the 9:40 ferry on Sunday, two seats.' },
    ],
  },
  {
    id: 'groups-q2',
    authorId: readerId,
    createdAt: '2026-04-20T10:02:00',
    parts: [{ type: 'text', text: 'Move it to the 11:10 one, please.' }],
  },
  {
    id: 'groups-r2',
    authorId: plannerId,
    createdAt: '2026-04-20T10:02:30',
    parts: [
      { type: 'text', text: 'I will find the line and change it.' },
      {
        type: 'tool-call',
        id: 'groups-find',
        name: 'search_notes',
        label: 'Searched the notes',
        target: '9:40',
        kind: 'search',
        status: 'succeeded',
      },
      {
        type: 'tool-call',
        id: 'groups-edit',
        name: 'edit_file',
        label: 'Edited',
        target: 'trip-notes.md',
        kind: 'edit',
        status: 'succeeded',
      },
      { type: 'text', text: 'Done: the notes now say the 11:10 ferry.' },
    ],
  },
];

/** Streams one tool call of `kind`, running for a moment before it succeeds. */
async function* runTool(kind: 'read' | 'search' | 'edit', target: string, signal: AbortSignal) {
  const id = nextLabId(`groups-${kind}`);
  const names = { read: 'read_file', search: 'search_notes', edit: 'edit_file' } as const;
  yield { type: 'tool-call', id, name: names[kind], target, kind } as const;
  await sleep(agentTiming.word * 25, signal);
  yield { type: 'tool-result', id, result: { ok: true } } as const;
}

/** Inspects the notes (search, then read); a message that asks to edit also edits them. */
const inspectNotes: ChatSendFunction = async function* (messages, { signal }) {
  const last = messages.findLast((message) => message.authorId === readerId);
  const asked = last?.parts.find((part) => part.type === 'text');
  const edits = asked?.type === 'text' && /edit|change|move/i.test(asked.text);
  yield* streamText('Let me look through the trip notes.', signal);
  yield { type: 'status', text: 'Looking through the notes…' };
  yield* runTool('search', 'museum hours', signal);
  yield* runTool('read', 'trip-notes.md', signal);
  if (edits) yield* runTool('edit', 'trip-notes.md', signal);
  yield { type: 'status', text: '' };
  yield* streamText(
    edits
      ? 'Changed: the notes now open the day at the museum.'
      : 'The museum opens at 10 and is closed on Mondays.',
    signal,
  );
  yield { type: 'finish' };
};

function ToolGroupDemo() {
  const controller = useChatController({
    send: inspectNotes,
    currentUserId: readerId,
    assistantId: plannerId,
    initialMessages: history,
  });
  return (
    <Stack space="sm" data-lab-demo="tool-groups">
      <div style={{ height: 620 }}>
        <Chat
          {...controller.props}
          preset="assistant"
          aria-label="Conversation about the trip notes"
          participants={assistantPeople}
          currentUserId={readerId}
          conversationId="lab-tool-groups"
          toolGroupLabels={labToolGroupLabels}
          composer={{
            ...controller.props.composer,
            placeholder: 'Ask about the notes, or ask to change them',
          }}
        />
      </div>
    </Stack>
  );
}

export function ChatToolGroupCases() {
  return (
    <LabSection
      title="Assistant tool groups"
      description="An assistant chat (preset assistant): the reader's messages in bubbles, the assistant's replies plain. The host labels each automatic group of tool calls from its kinds and statuses with toolGroupLabels: a group that only searches and reads shows Inspecting… led by the animated search glyph while it runs, then Inspected with the still magnifying glass. A group that also edits keeps the default labels, Working… then a summary of its calls. Each group is one expandable parent between the reply's text, and no Thinking… line repeats the running group's label. Send a question to watch an inspection; ask to change or move something to watch a mixed group. With reduced motion the glyph stays still and the spinner shows."
    >
      <ToolGroupDemo />
    </LabSection>
  );
}
