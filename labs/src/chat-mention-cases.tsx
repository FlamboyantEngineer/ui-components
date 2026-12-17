// The Chat lab's mentions from outside the chat: a directory and a map viewer beside the full Chat
// insert people and elements into the shown conversation's draft through the composer handle.
import { useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Chat,
  type ChatComposerHandle,
  type ChatMessageData,
  type ChatTextToken,
} from '../../src/components/chat/index.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { Cluster, Stack } from '../../src/components/layout/layout.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { Switch } from '../../src/components/switch/switch.js';
import { readerId, sentMessage, teamPeople, textMessage } from './chat-samples.js';
import { LabSection } from './chrome/index.js';

/** People in a directory, none of them a participant of the chat. */
const directory = [
  { id: 'dir-ada', label: 'Ada Lee' },
  { id: 'dir-sam', label: 'Sam Rivera' },
  { id: 'dir-ines', label: 'Inés Núñez' },
  { id: 'dir-zoe', label: 'Zoë Ångström' },
];

/** Elements of a map viewer, mentioned by their path without an `@`. */
const mapElements = ['map:B2:marker4', 'map:C4:pin2', 'map:D1:bridge'];

const conversations = [
  { id: 'lab-mentions-route', label: 'Route' },
  { id: 'lab-mentions-markers', label: 'Markers' },
];

const initialMessages = new Map<string, readonly ChatMessageData[]>([
  [
    'lab-mentions-route',
    [
      textMessage({
        id: 'route-question',
        time: '2026-04-20T09:40:00',
        authorId: 'ana',
        text: 'Who should check the route before Saturday?',
      }),
    ],
  ],
  [
    'lab-mentions-markers',
    [
      textMessage({
        id: 'markers-question',
        time: '2026-04-20T09:45:00',
        authorId: 'ben',
        text: 'Which markers still need new batteries?',
      }),
    ],
  ],
]);

/** A sent message's tokens as `id start–end`, for the event line. */
function describeTokens(tokens: readonly ChatTextToken[]) {
  if (tokens.length === 0) return 'no tokens';
  return tokens.map((token) => `${token.id} ${token.start}–${token.end}`).join(', ');
}

/**
 * A directory and a map viewer beside the chat: Mention inserts the ticked people as separate
 * pills at the caret, a viewer button inserts its element without an `@`, and focus returns to
 * the composer. Each result shows in the status line.
 */
function MentionsDemo() {
  const handle = useRef<ChatComposerHandle>(null);
  const [messages, setMessages] = useState(initialMessages);
  const [conversationId, setConversationId] = useState(conversations[0]?.id ?? '');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [isDisabled, setIsDisabled] = useState(false);
  const [status, setStatus] = useState('');
  const other = conversations.find((entry) => entry.id !== conversationId);
  const insert = (
    tokens: readonly Omit<ChatTextToken, 'start' | 'end'>[],
    target = conversationId,
  ) => {
    const result =
      handle.current?.insertTokens(tokens, { conversationId: target }) ?? 'unavailable';
    setStatus(result === 'inserted' ? `Inserted ${tokens.length}.` : `Not inserted: ${result}.`);
    return result;
  };
  const mentionPicked = () => {
    const tokens = directory.flatMap(({ id, label }) =>
      picked.has(id) ? [{ kind: 'mention', id, label } as const] : [],
    );
    if (insert(tokens) === 'inserted') setPicked(new Set());
  };
  const toggle = (id: string, isSelected: boolean) => {
    const next = new Set(picked);
    if (isSelected) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  return (
    <Stack space="sm" data-lab-demo="mentions">
      <Cluster space="md">
        <SegmentedChoice
          aria-label="Conversation"
          options={conversations}
          value={conversationId}
          onChange={(value) => setConversationId(value ?? conversationId)}
        />
        <Switch isSelected={isDisabled} onChange={setIsDisabled}>
          Disable the composer
        </Switch>
      </Cluster>
      <Cluster space="md" align="start">
        <Stack space="sm">
          <Stack space="xs" role="group" aria-label="Directory">
            {directory.map((person) => (
              <div key={person.id}>
                <Checkbox
                  isSelected={picked.has(person.id)}
                  onChange={(isSelected) => toggle(person.id, isSelected)}
                >
                  {person.label}
                </Checkbox>
              </div>
            ))}
            <Button label="Mention" isDisabled={picked.size === 0} onPress={mentionPicked} />
          </Stack>
          <Stack space="xs" role="group" aria-label="Map viewer">
            {mapElements.map((element) => (
              <Button
                key={element}
                size="sm"
                variant="outline"
                label={`Mention ${element}`}
                onPress={() =>
                  insert([{ kind: 'mention', id: element, label: element, bare: true }])
                }
              />
            ))}
          </Stack>
          {other ? (
            <Button
              size="sm"
              variant="ghost"
              label={`Mention Ada Lee in ${other.label}`}
              onPress={() =>
                insert([{ kind: 'mention', id: 'dir-ada', label: 'Ada Lee' }], other.id)
              }
            />
          ) : null}
        </Stack>
        <div style={{ height: 420, width: 460 }}>
          <Chat
            messages={messages.get(conversationId) ?? []}
            participants={teamPeople}
            currentUserId={readerId}
            conversationId={conversationId}
            title={conversationId === 'lab-mentions-route' ? 'Route check' : 'Marker batteries'}
            composer={{
              composerHandleRef: handle,
              isDisabled,
              onSend: ({ text, tokens = [] }) => {
                setStatus(`Sent "${text}" with ${describeTokens(tokens)}.`);
                setMessages((all) =>
                  new Map(all).set(conversationId, [
                    ...(all.get(conversationId) ?? []),
                    sentMessage(text, tokens),
                  ]),
                );
              },
            }}
          />
        </div>
      </Cluster>
      <p role="status" data-lab-output="mentions-status">
        {status}
      </p>
    </Stack>
  );
}

export function ChatMentionCases() {
  return (
    <LabSection
      title="Mentions from outside the chat"
      description="Controls outside the chat insert mentions into the shown conversation's draft through composerHandleRef's insertTokens. Tick people in the directory and press Mention: each becomes its own pill at the caret, in one undo step, and focus returns to the composer. The map viewer mentions an element by its path with bare: true, so it shows without an @. The people need not be participants. Backspace takes a pill whole; Send reports each token's id and range. Each conversation keeps its own draft; a request for the other conversation, or while the composer is disabled, changes nothing and says why."
    >
      <MentionsDemo />
    </LabSection>
  );
}
