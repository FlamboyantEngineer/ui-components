// The Chat lab's slow host: sending, queuing, steering and editing take a while to be accepted, so
// the progress line and the busy buttons show; and the reader's sending options in the "+" menu.

import { type ReactNode, useState } from 'react';
import {
  Chat,
  type ChatQueuedMessage,
  type ChatSendFunction,
  useChatController,
} from '../../src/components/chat/index.js';
import { Choice, ChoiceGroup } from '../../src/components/choice-group/choice-group.js';
import { Stack } from '../../src/components/layout/layout.js';
import { agentTiming, sleep, streamText, withSteers } from './chat-agent-stream.js';
import { assistantPeople, plannerId, readerId } from './chat-samples.js';
import { LabSection, namesOf } from './chrome/index.js';

/** Thinks, then answers slowly, so there is time to queue and steer. */
const slowAnswer: ChatSendFunction = async function* (messages, { signal }) {
  const latest = messages.findLast((message) => message.authorId === readerId);
  const text = latest?.parts.map((part) => (part.type === 'text' ? part.text : '')).join('') ?? '';
  yield { type: 'status', text: 'Reading your message…' };
  await sleep(agentTiming.word * 10, signal);
  yield* streamText(
    `About **${text.trim()}**: I answer slowly, so you can queue or steer meanwhile.`,
    signal,
  );
  yield { type: 'finish' };
};

/** The slow answer, taking the reader's steers while it streams. */
const steeringAnswer = withSteers(slowAnswer);

const delays = { instant: 0, quick: 250, slow: 1500, stalled: 6000 } as const;
type DelayName = keyof typeof delays;

const icons = { clock: undefined, spinner: true } as const;
type IconName = keyof typeof icons;

/** Calls `run` once the host has taken `delay` to accept, as a request to a server would. */
function later<T extends unknown[]>(delay: number, run: (...args: T) => void) {
  return async (...args: T) => {
    await new Promise((resolve) => {
      setTimeout(resolve, delay);
    });
    run(...args);
  };
}

/** The controller's callbacks, each accepted only after the chosen delay. */
function useSlowHost(delay: number) {
  const controller = useChatController({
    send: steeringAnswer,
    currentUserId: readerId,
    assistantId: plannerId,
  });
  const { props } = controller;
  return {
    ...props,
    participants: assistantPeople,
    currentUserId: readerId,
    composer: {
      ...props.composer,
      onSend: later(delay, props.composer.onSend),
      onSendNow: later(delay, props.composer.onSendNow),
      onSteer: later(delay, props.composer.onSteer),
      onQueueChange: later(delay, props.composer.onQueueChange),
    },
  };
}

function Options<T extends string>(props: {
  label: string;
  value: T;
  choices: Record<T, ReactNode>;
  onChange: (value: T) => void;
}) {
  return (
    <ChoiceGroup
      label={props.label}
      orientation="horizontal"
      value={props.value}
      onChange={(value) => {
        const choice = namesOf(props.choices).find((name) => name === value);
        if (choice !== undefined) props.onChange(choice);
      }}
    >
      {Object.entries<ReactNode>(props.choices).map(([value, label]) => (
        <Choice key={value} value={value}>
          {label}
        </Choice>
      ))}
    </ChoiceGroup>
  );
}

function SlowHostDemo() {
  const [delayName, setDelayName] = useState<DelayName>('slow');
  const [iconName, setIconName] = useState<IconName>('clock');
  const chat = useSlowHost(delays[delayName]);
  return (
    <Stack space="sm" data-lab-demo="slow-host">
      <Options
        label="The host accepts"
        value={delayName}
        choices={{
          instant: 'At once',
          quick: 'In 250 ms',
          slow: 'In 1.5 s',
          stalled: 'In 6 s',
        }}
        onChange={setDelayName}
      />
      <Options
        label="Progress icon"
        value={iconName}
        choices={{ clock: 'Clock (default)', spinner: 'Spinner' }}
        onChange={setIconName}
      />
      <div style={{ height: 480, maxWidth: 560 }}>
        <Chat
          {...chat}
          conversationId="lab-slow-host"
          title="Slow host"
          composer={{
            ...chat.composer,
            placeholder: 'Send, queue or steer…',
            progressIcon: icons[iconName],
            showSendOptions: true,
          }}
        />
      </div>
    </Stack>
  );
}

function QueueSwitch() {
  const [room, setRoom] = useState<'east' | 'west'>('east');
  const [queues, setQueues] = useState<Record<'east' | 'west', readonly ChatQueuedMessage[]>>({
    east: [
      { id: '1', text: 'East · Check dates' },
      { id: '2', text: 'East · Find seats' },
    ],
    west: [
      { id: '1', text: 'West · Save notes' },
      { id: '2', text: 'West · Print map' },
    ],
  });
  return (
    <Stack space="sm">
      <Options
        label="Conversation"
        value={room}
        choices={{ east: 'East', west: 'West' }}
        onChange={setRoom}
      />
      <div style={{ height: 320, maxWidth: 560 }}>
        <Chat
          participants={assistantPeople}
          currentUserId={readerId}
          messages={[]}
          title={room === 'east' ? 'East' : 'West'}
          conversationId={room}
          composer={{
            queue: queues[room],
            onQueueChange: later(room === 'east' ? 6000 : 0, (next: readonly ChatQueuedMessage[]) =>
              setQueues((current) => ({ ...current, [room]: next })),
            ),
            onSend: ({ text }) =>
              setQueues((current) => ({
                ...current,
                [room]: [...current[room], { id: crypto.randomUUID(), text }],
              })),
          }}
        />
      </div>
    </Stack>
  );
}

const map = { id: 'map', name: 'Map.pdf', mediaType: 'application/pdf' };
const tickets = { id: 'tickets', name: 'Tickets.pdf', mediaType: 'application/pdf' };

/** A ready draft file and a simulated upload failure on entering the queued edit. */
function QueueFiles() {
  const [queue, setQueue] = useState<readonly ChatQueuedMessage[]>([
    { id: 'trip', text: 'Check the return ferry' },
  ]);
  const [hasMap, setHasMap] = useState(true);
  const [upload, setUpload] = useState<'failed' | 'ready' | 'removed'>('removed');
  const [result, setResult] = useState('Ready to send');
  const draft = hasMap ? [map] : [];
  const hasTickets = queue.some((entry) =>
    entry.attachments?.some((item) => item.id === tickets.id),
  );
  const file = upload === 'failed' ? { ...tickets, error: 'Connection lost' } : tickets;
  return (
    <Stack space="sm" data-lab-demo="queue-files">
      <div style={{ height: 380, maxWidth: 560 }}>
        <Chat
          participants={assistantPeople}
          currentUserId={readerId}
          messages={[]}
          title="Trip files"
          composer={{
            queue,
            attachments: upload === 'removed' ? draft : [...draft, file],
            onRemoveAttachment: (id) => {
              if (id === map.id) setHasMap(false);
              else setUpload('removed');
            },
            onRetryAttachment: () => setUpload('ready'),
            onQueuedEditChange: (id) => setUpload(id && !hasTickets ? 'failed' : 'removed'),
            onQueueChange: later(2000, (next: readonly ChatQueuedMessage[]) => {
              if (upload === 'failed') throw new Error('Upload failed');
              setQueue(next);
              setResult('Queue updated');
            }),
            onSendError: () => setResult('Queue unchanged. Retry or remove Tickets.pdf.'),
            onSend: ({ text }) => {
              setResult(`Sent ${[text, hasMap && map.name].filter(Boolean).join(' with ')}`);
              setHasMap(false);
            },
          }}
        />
      </div>
      <p role="status">{result}</p>
    </Stack>
  );
}

export function ChatProgressCases() {
  return (
    <>
      <LabSection
        title="Independent queues"
        description="Remove the first East message. While East takes six seconds to save, switch to West and remove its second message. Both queues reuse the same ids. West keeps Save notes, and East keeps Find seats."
      >
        <QueueSwitch />
      </LabSection>
      <LabSection
        title="Files in queued edits"
        description="Send Map.pdf without typing. Edit the queued message to simulate a failed upload. Change the text and save. Retry and Remove disappear until the host declines the edit after two seconds. Retry the file and save again."
      >
        <QueueFiles />
      </LabSection>
      <LabSection
        title="Slow host"
        description="The host takes a while to accept what the reader does, as a server would. Once it has waited 400 ms, the line above the composer says what the chat waits for (Sending…, Queuing… while a reply runs, Steering…, Saving… an edit of a queued message, Removing…) with the clock a message waiting for delivery shows, or the spinner with Progress icon; the pressed button shows itself busy too, and the line is announced once. A host that answers within 400 ms shows nothing. The + menu always holds the reader's sending options, stored for every conversation, whether or not a reply runs: Steer automatically sends a message written during a reply at once (Enter, Ctrl+Enter and Send all steer) instead of queuing it, and Send with Ctrl+Enter makes Enter break the line."
      >
        <SlowHostDemo />
      </LabSection>
    </>
  );
}
