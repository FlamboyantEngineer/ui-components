// The controller driving a fake streaming agent, with its event log beside the conversation.

import { Activity, useState } from 'react';
import { AttachmentList } from '../../src/components/attachment/attachment.js';
import { Button } from '../../src/components/button/button.js';
import {
  type ChatMessageData,
  type ChatQueuedMessage,
  type ChatSendFunction,
  ChatStatusLine,
  type ChatStreamEvent,
  type ChatUploadFunction,
  isAwaitingReader,
  useChatController,
} from '../../src/components/chat/index.js';
import { ChatTranscript } from '../../src/components/chat-transcript/index.js';
import { Choice, ChoiceGroup } from '../../src/components/choice-group/choice-group.js';
import { Cluster, Grid, Stack } from '../../src/components/layout/layout.js';
import { MessageComposer } from '../../src/components/message-composer/message-composer.js';
import { ScrollRegion } from '../../src/components/scroll-region/scroll-region.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { withSteers } from './chat-agent-stream.js';
import {
  agents,
  helperId,
  type LabScenario,
  readerId,
  scenarios,
} from './chat-controller-agents.js';
import { LabMessage } from './chat-controller-parts.js';
import { nextLabId } from './chat-samples.js';
import { namesOf, readChoice } from './chrome/index.js';

const initialMessages: ChatMessageData[] = [
  {
    id: 'welcome-question',
    authorId: readerId,
    createdAt: '2026-04-20T10:00:00.000Z',
    parts: [{ type: 'text', text: 'What can you cook with beans?' }],
  },
  {
    id: 'welcome-answer',
    authorId: helperId,
    createdAt: '2026-04-20T10:00:05.000Z',
    parts: [{ type: 'text', text: 'Plenty. Pick how I behave above, then ask me something.' }],
  },
];

/** A message from before the conversation loaded, which Add an older message puts first. */
const olderMessage: ChatMessageData = {
  id: 'older-question',
  authorId: readerId,
  createdAt: '2026-04-19T18:00:00.000Z',
  parts: [{ type: 'text', text: 'Earlier: do you have a slow cooker recipe?' }],
};

const olderApproval: ChatMessageData = {
  id: 'older-approval',
  authorId: helperId,
  createdAt: '2026-04-19T18:01:00.000Z',
  parts: [
    {
      type: 'tool-call',
      id: 'earlier-call',
      name: 'rename_recipe',
      label: 'Rename the earlier recipe',
      status: 'approval-requested',
      approval: {},
    },
  ],
};

/** Another conversation, which Load the soup conversation replaces this one with. */
const soupConversation: ChatMessageData[] = [
  {
    id: 'soup-question',
    authorId: readerId,
    createdAt: '2026-04-18T12:00:00.000Z',
    parts: [{ type: 'text', text: 'Which soup keeps best for lunches?' }],
  },
  {
    id: 'soup-answer',
    authorId: helperId,
    createdAt: '2026-04-18T12:00:04.000Z',
    parts: [{ type: 'text', text: 'Lentil soup: it thickens overnight and reheats well.' }],
  },
];

/** Uploads in a second, a quarter at a time; a file named `broken…` fails its first upload. */
const failedOnce = new Set<string>();
const fakeUpload: ChatUploadFunction = (file, { signal, onProgress }) =>
  new Promise((resolve, reject) => {
    let progress = 0;
    const timer = setInterval(() => {
      progress += 0.25;
      onProgress(progress);
      if (progress < 1) return;
      clearInterval(timer);
      if (file.name.startsWith('broken') && !failedOnce.has(file.name)) {
        failedOnce.add(file.name);
        reject(new Error(`${file.name} is damaged. Try again.`));
        return;
      }
      const url = URL.createObjectURL(file);
      resolve({
        remoteId: nextLabId('stored-file'),
        url,
        thumbnailUrl: file.type.startsWith('image/') ? url : undefined,
      });
      // A transport may already have queued the last progress notification.
      setTimeout(() => onProgress(1), 0);
    }, 250);
    signal.addEventListener('abort', () => clearInterval(timer));
  });

/** One line of the event log. */
function describeEvent(event: ChatStreamEvent): string {
  const { type, ...rest } = event;
  const detail = JSON.stringify(rest);
  return detail === '{}'
    ? type
    : `${type} ${detail.length > 90 ? `${detail.slice(0, 90)}…` : detail}`;
}

/**
 * Wraps `send` so every call, event and awaited response lands in the log, timed from the call.
 */
function withLog(send: ChatSendFunction, append: (line: string) => void): ChatSendFunction {
  return async function* (messages, context) {
    const started = Date.now();
    const log = (line: string) =>
      append(`+${((Date.now() - started) / 1000).toFixed(1)} s ${line}`);
    log(`send(${messages.length} messages)`);
    for (const part of messages.at(-1)?.parts ?? []) {
      if (part.type !== 'files') continue;
      for (const file of part.attachments)
        log(`${file.name} stored as ${file.remoteId ?? file.id}`);
    }
    const waitFor = async (id: string) => {
      const response = await context.waitFor(id);
      log(`waitFor(${id}) → ${JSON.stringify(response)}`);
      return response;
    };
    const run = messages.at(-1)?.id === olderApproval.id ? agents['approval-turn'] : send;
    for await (const event of run(messages, { ...context, waitFor })) {
      log(describeEvent(event));
      yield event;
    }
  };
}

function QueueList({
  queue,
  onQueueChange,
}: {
  queue: readonly ChatQueuedMessage[];
  onQueueChange: (queue: readonly ChatQueuedMessage[]) => void;
}) {
  if (queue.length === 0) return null;
  return (
    <ol aria-label="Queued messages" data-lab-queue="">
      {queue.map((entry, index) => (
        <li key={entry.id}>
          <TextField
            label={`Queued message ${index + 1}`}
            value={entry.text}
            onChange={(text) =>
              onQueueChange(queue.map((item) => (item.id === entry.id ? { ...item, text } : item)))
            }
          />
          <Button
            size="sm"
            onPress={() => onQueueChange(queue.filter((item) => item.id !== entry.id))}
          >
            Remove queued message {index + 1}
          </Button>
        </li>
      ))}
    </ol>
  );
}

export function ChatControllerDemo() {
  const [hidden, setHidden] = useState(false);
  return (
    <Stack space="sm">
      <Button onPress={() => setHidden(!hidden)}>
        {hidden ? 'Show controller' : 'Hide controller'}
      </Button>
      <Activity mode={hidden ? 'hidden' : 'visible'}>
        <Controller />
      </Activity>
    </Stack>
  );
}

function Controller() {
  const [followUp, setFollowUp] = useState<() => void>();
  const [scenario, setScenario] = useState<LabScenario>('answer');
  const [log, setLog] = useState<string[]>([]);
  const [allowed, setAllowed] = useState<readonly string[]>([]);
  const append = (line: string) => setLog((lines) => [...lines.slice(-199), line]);
  const chat = useChatController({
    send: withLog(withSteers(agents[scenario]), append),
    currentUserId: readerId,
    assistantId: helperId,
    initialMessages,
    upload(file, context) {
      append(`Uploading ${file.name}`);
      if (file.name.startsWith('reset-')) {
        reset();
        return Promise.reject(new Error('Conversation reset'));
      }
      return fakeUpload(file, context);
    },
    alwaysAllowed: allowed,
    onAlwaysAllowedChange: setAllowed,
  });
  const reset = (messages?: readonly ChatMessageData[]) => {
    setAllowed([]);
    chat.resetConversation(messages);
  };
  const { props } = chat;
  const reply = props.messages.at(-1);
  // The part that waits for the reader, which a wiring mistake could answer with the other kind.
  const waiting = reply?.parts.find(isAwaitingReader);
  const isThinking =
    props.composer.isPending && reply?.authorId === helperId && reply.parts.length === 0;
  const hasUploaded = props.composer.attachments.some((entry) => entry.status === 'complete');
  return (
    <Stack space="md" data-lab-demo="controller">
      <ChoiceGroup
        label="Agent behaviour"
        orientation="horizontal"
        value={scenario}
        onChange={(value) => setScenario(readChoice(namesOf(scenarios), value, 'answer'))}
      >
        {Object.entries(scenarios).map(([value, label]) => (
          <Choice key={value} value={value}>
            {label}
          </Choice>
        ))}
      </ChoiceGroup>
      <Grid columns={2} space="md">
        <Stack space="sm">
          <div style={{ height: 420 }}>
            <ChatTranscript key={props.sessionKey} aria-label="Conversation with the helper">
              {props.messages.map((message) => (
                <LabMessage key={message.id} message={message} responses={props} />
              ))}
            </ChatTranscript>
          </div>
          <ChatStatusLine
            text={chat.statusText}
            isRunning={isThinking || chat.statusText !== undefined}
          />
          {chat.contextUsage ? (
            <span data-lab-output="context">
              Context: {chat.contextUsage.tokens} of {chat.contextUsage.window ?? '?'} tokens ·{' '}
              {chat.isCompacting
                ? 'compacting'
                : chat.needsCompaction()
                  ? 'needs compaction'
                  : 'has room'}
            </span>
          ) : null}
          <QueueList queue={chat.queue} onQueueChange={props.composer.onQueueChange} />
          <MessageComposer
            aria-label="Message the helper"
            placeholder="Ask the helper…"
            allowsEmptySubmit={hasUploaded}
            onSubmit={(text) => props.composer.onSend({ text })}
            onAttach={props.composer.onAttach}
            attachments={
              <AttachmentList
                attachments={props.composer.attachments}
                onRemove={props.composer.onRemoveAttachment}
                onRetry={props.composer.onRetryAttachment}
              />
            }
            startControls={
              <>
                <label>
                  Attach files{' '}
                  <input
                    type="file"
                    multiple
                    onChange={(event) => {
                      props.composer.onAttach?.([...(event.currentTarget.files ?? [])]);
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
                <Button size="sm" isDisabled={!chat.isPending} onPress={chat.stop}>
                  Stop
                </Button>
              </>
            }
          />
          <Stack space="xs">
            <span>Always allowed: {allowed.length ? allowed.join(', ') : 'none'}</span>
            <Cluster>
              <Button size="sm" isDisabled={allowed.length === 0} onPress={() => setAllowed([])}>
                Forget always allowed tools
              </Button>
              <Button size="sm" onPress={() => reset()}>
                Clear the conversation
              </Button>
              <Button
                size="sm"
                isDisabled={!chat.isPending}
                onPress={() => chat.sendNow({ text: 'Make it vegetarian' })}
              >
                Send now: Make it vegetarian
              </Button>
              <Button
                size="sm"
                onPress={() =>
                  chat.updateMessages((messages) =>
                    messages.some((message) => message.id === olderMessage.id)
                      ? messages
                      : [olderMessage, ...messages],
                  )
                }
              >
                Add an older message
              </Button>
              <Button
                size="sm"
                onPress={() =>
                  chat.updateMessages((messages) =>
                    messages.some((message) => message.id === olderApproval.id)
                      ? messages
                      : [olderApproval, ...messages],
                  )
                }
              >
                Add an earlier approval
              </Button>
              <Button
                size="sm"
                onPress={() => {
                  if (followUp) {
                    followUp();
                    setFollowUp(undefined);
                  } else {
                    setFollowUp(() => () => props.composer.onSend({ text: 'Any other ideas?' }));
                  }
                }}
              >
                {followUp ? 'Run saved follow-up' : 'Save a follow-up'}
              </Button>
              <Button size="sm" onPress={() => reset(soupConversation)}>
                Load the soup conversation
              </Button>
              <Button
                size="sm"
                isDisabled={!props.messages.some(props.canRetry)}
                onPress={chat.retry}
              >
                Retry the last turn
              </Button>
              <Button
                size="sm"
                isDisabled={waiting === undefined}
                onPress={() => {
                  if (!reply || waiting?.id === undefined) return;
                  const target = { messageId: reply.id, partId: waiting.id };
                  append(`Sent the wrong kind of response to ${waiting.id}`);
                  if (waiting.type === 'question') props.onApprove(target);
                  else props.onAnswerQuestion(target, []);
                }}
              >
                Send the wrong kind of response
              </Button>
            </Cluster>
          </Stack>
          <ol aria-label="Sent prompts">
            {props.composer.history.map((prompt, index) => (
              <li key={index}>{prompt.text}</li>
            ))}
          </ol>
        </Stack>
        <div style={{ position: 'relative', height: 640 }}>
          <ScrollRegion fill role="region" aria-label="Event log" tabIndex={0} stickToBottom>
            <ol data-lab-log="">
              {log.map((line, index) => (
                <li key={index}>
                  <code>{line}</code>
                </li>
              ))}
            </ol>
          </ScrollRegion>
        </div>
      </Grid>
    </Stack>
  );
}
