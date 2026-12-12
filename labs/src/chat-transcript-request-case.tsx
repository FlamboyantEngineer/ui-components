import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  ChatMessage,
  ChatTranscript,
  ChatUnreadDivider,
} from '../../src/components/chat-transcript/index.js';
import {
  AnnouncementEcho,
  planner,
  reader,
  sampleMessages,
  SampleMessageView,
} from './chat-transcript-behaviour-samples.js';

const history = sampleMessages('approval', 0, 8);
const request = 'Check ferry departures?';
const answer = 'The next ferry leaves at noon.';
type Stage = 'ready' | 'sending' | 'waiting' | 'complete' | 'failed';

/** Roll back an optimistic prompt, or answer the request in place and hear the final reply. */
export function ChatTranscriptRequestCase() {
  const [stage, setStage] = useState<Stage>('ready');
  const waiting = stage === 'waiting';
  const replied = waiting || stage === 'complete' || stage === 'failed';
  return (
    <AnnouncementEcho name="requests">
      <div style={{ height: 240 }}>
        <ChatTranscript
          aria-label="Ferry departures"
          scrollMode="anchor"
          firstUnreadId="approval-m8"
        >
          {history.slice(0, -1).map((message) => (
            <SampleMessageView key={message.id} message={message} />
          ))}
          <ChatUnreadDivider key={replied ? '#unread' : 'unread'} />
          {history.slice(-1).map((message) => (
            <SampleMessageView key={message.id} message={message} />
          ))}
          {stage !== 'ready' ? (
            <ChatMessage id="trip-prompt" origin="sent" author={reader}>
              Can we leave before lunch?
            </ChatMessage>
          ) : null}
          {replied ? (
            <ChatMessage
              id="unread"
              author={planner}
              status={waiting ? 'streaming' : undefined}
              isAwaitingResponse={waiting}
              summary={waiting ? request : answer}
              error={stage === 'failed' ? 'The timetable is unavailable.' : undefined}
            >
              {waiting ? request : stage === 'failed' ? 'Checking departures' : answer}
              {waiting || stage === 'complete' ? (
                <Button
                  size="sm"
                  isDisabled={!waiting}
                  focusableWhenDisabled
                  onPress={() => setStage('complete')}
                >
                  {waiting ? 'Approve' : 'Approved'}
                </Button>
              ) : null}
            </ChatMessage>
          ) : null}
        </ChatTranscript>
      </div>
      <Button size="sm" onPress={() => setStage(stage === 'ready' ? 'sending' : 'ready')}>
        {stage === 'ready' ? 'Send prompt' : 'Withdraw prompt'}
      </Button>
      <Button
        size="sm"
        isDisabled={stage !== 'sending'}
        focusableWhenDisabled
        onPress={() => setStage('waiting')}
      >
        Request approval
      </Button>
      <Button
        size="sm"
        isDisabled={stage !== 'sending' && !waiting}
        focusableWhenDisabled
        onPress={() => setStage('failed')}
      >
        Simulate failed reply
      </Button>
    </AnnouncementEcho>
  );
}
