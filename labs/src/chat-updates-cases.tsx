// The Chat lab's assistant updates: what the assistant says between its steps, which the host
// shows or leaves out, also while a reply runs.

import { useState } from 'react';
import {
  Chat,
  type ChatMessageData,
  type ChatSendFunction,
  type ChatStreamEvent,
  useChatController,
} from '../../src/components/chat/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { Switch } from '../../src/components/switch/switch.js';
import { agentTiming, sleep, streamText } from './chat-agent-stream.js';
import { assistantPeople, nextLabId, plannerId, readerId } from './chat-samples.js';
import { LabSection } from './chrome/index.js';

/** The steps of a comparison: what the assistant says first, then the call it makes. */
const steps = [
  {
    update: "I'll read the notes on both paths first.",
    name: 'search_notes',
    target: 'coast and ridge',
    found: '5 notes',
  },
  {
    update: "The ridge is shorter but steeper, so I'm checking its climb.",
    name: 'read_profile',
    target: 'ridge path',
    found: '640 m of climb',
  },
  {
    update: 'That leaves the weather on the coast.',
    name: 'check_forecast',
    target: 'Saturday',
    found: 'Dry, light wind',
  },
] as const;

const answer = 'Take the coastal path: it is longer but nearly flat, and Saturday stays dry.';

const history: ChatMessageData[] = [
  {
    id: 'updates-q1',
    authorId: readerId,
    createdAt: '2026-04-20T10:00:00',
    parts: [{ type: 'text', text: 'Which path should we walk on Saturday?' }],
  },
  {
    id: 'updates-r1',
    authorId: plannerId,
    createdAt: '2026-04-20T10:00:30',
    parts: [
      ...steps.flatMap(({ update, name, target, found }, index) => [
        { type: 'text', id: `updates-u${index}`, text: update, isUpdate: true } as const,
        {
          type: 'tool-call',
          id: `updates-c${index}`,
          name,
          target,
          kind: 'search',
          status: 'succeeded',
          result: found,
        } as const,
      ]),
      { type: 'text', text: answer },
    ],
  },
];

/** Streams an update a few characters at a time. */
async function* streamUpdate(id: string, text: string, signal: AbortSignal) {
  for (const chunk of text.match(/.{1,6}/gs) ?? []) {
    await sleep(agentTiming.word, signal);
    yield { type: 'update-delta', id, text: chunk } satisfies ChatStreamEvent;
  }
}

/** Says what it does before each step, then answers. */
const comparePaths: ChatSendFunction = async function* (_messages, { signal }) {
  for (const { update, name, target, found } of steps) {
    yield* streamUpdate(nextLabId('update'), update, signal);
    const id = nextLabId('call');
    yield { type: 'tool-call', id, name, target, kind: 'search' };
    await sleep(agentTiming.word * 25, signal);
    yield { type: 'tool-result', id, result: found };
  }
  yield* streamText(answer, signal);
  yield { type: 'finish' };
};

function UpdatesDemo() {
  const [showUpdates, setShowUpdates] = useState(true);
  const controller = useChatController({
    send: comparePaths,
    currentUserId: readerId,
    assistantId: plannerId,
    initialMessages: history,
    showUpdates,
  });
  return (
    <Stack space="sm" data-lab-demo="updates">
      <Switch isSelected={showUpdates} onChange={setShowUpdates}>
        Show updates
      </Switch>
      <div style={{ height: 620 }}>
        <Chat
          {...controller.props}
          preset="assistant"
          aria-label="Conversation about the paths"
          participants={assistantPeople}
          currentUserId={readerId}
          conversationId="lab-updates"
          composer={{ ...controller.props.composer, placeholder: 'Ask to compare the paths' }}
        />
      </div>
    </Stack>
  );
}

export function ChatUpdatesCases() {
  return (
    <LabSection
      title="Assistant updates"
      description="The assistant says what it does between its steps (update-delta), and the reply's answer follows. Show updates off leaves the updates out of the chat, at any time, also while a reply runs: the calls around them fold into one group, and Copy, quotes and the search skip them. The conversation keeps them, so turning it on again shows them in their place. Send any message to watch a reply with updates."
    >
      <UpdatesDemo />
    </LabSection>
  );
}
