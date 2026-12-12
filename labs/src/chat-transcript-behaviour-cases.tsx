import { Fragment, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  ChatMessage,
  ChatTranscript,
  type ChatTranscriptScrollMode,
  ChatUnreadDivider,
} from '../../src/components/chat-transcript/index.js';
import { CopyButton } from '../../src/components/copy-button/copy-button.js';
import { Stack } from '../../src/components/layout/layout.js';
import { LoadingCard } from '../../src/components/loading-overlay/loading-overlay.js';
import { MessageComposer } from '../../src/components/message-composer/message-composer.js';
import { ChatTranscriptAvailabilityCase } from './chat-transcript-availability-case.js';
import {
  AnnouncementEcho,
  planner,
  reader,
  sampleMessages,
  SampleMessageView,
  useSimulatedChat,
} from './chat-transcript-behaviour-samples.js';
import { ChatTranscriptRequestCase } from './chat-transcript-request-case.js';
import { ChatTranscriptVirtualizedCase } from './chat-transcript-virtualized-case.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const modes = ['follow', 'anchor'] as const satisfies readonly ChatTranscriptScrollMode[];

const keys: ReadonlyArray<[string, string]> = [
  ['Tab', 'enters the conversation at the newest message (one tab stop) and leaves it again.'],
  [
    'Up, Down',
    'move between messages. Modified arrows stay with the browser. Home and End go to the first and last.',
  ],
  [
    'Page Up, Page Down',
    'move focus after scrolling stops. Leaving the message cancels the pending focus change.',
  ],
  ['Enter', 'moves into the message’s controls; Tab and Shift+Tab cycle through them.'],
  ['Escape', 'returns to the message; a second Escape moves to the composer.'],
];

/** The keyboard model on a conversation whose messages hold links and buttons. */
function KeyboardCase() {
  const composer = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <dl>
        {keys.map(([key, effect]) => (
          <Fragment key={key}>
            <dt>{key}</dt>
            <dd>{effect}</dd>
          </Fragment>
        ))}
      </dl>
      <div style={{ height: 240 }}>
        <ChatTranscript
          aria-label="Keyboard conversation"
          data-lab-transcript="keyboard"
          onEscape={() => composer.current?.focus()}
        >
          <ChatMessage id="k1" origin="sent" author={reader}>
            Can you plan a day on the island?
          </ChatMessage>
          <ChatMessage
            id="k2"
            author={planner}
            actions={<CopyButton value="Take the 9:40 ferry." label="Copy message" size="sm" />}
          >
            Take the <a href="#ferry-times">9:40 ferry</a>, then walk to the bakery on the quay.
          </ChatMessage>
          <ChatMessage id="k3" origin="sent" author={reader}>
            And the afternoon?
          </ChatMessage>
          <ChatMessage id="k4" author={planner}>
            {Array.from(
              { length: 6 },
              () =>
                'The north beach is quiet after lunch; the path from the harbour climbs past the lighthouse and takes about forty minutes.',
            ).join(' ')}
          </ChatMessage>
          <ChatMessage id="k5" origin="sent" author={reader}>
            Perfect, thanks.
          </ChatMessage>
        </ChatTranscript>
      </div>
      <MessageComposer ref={composer} aria-label="Message the planner" />
    </>
  );
}

/** A conversation in one scroll mode, with a reply that streams in. */
function ModeCase({ mode }: { mode: ChatTranscriptScrollMode }) {
  const chat = useSimulatedChat(mode, () => sampleMessages(mode, 0, 10));
  return (
    <AnnouncementEcho name={mode}>
      <div style={{ height: 260, width: 340 }}>
        <ChatTranscript
          scrollMode={mode}
          aria-label={`Conversation in ${mode} mode`}
          data-lab-transcript={mode}
        >
          {chat.messages.map((message) => (
            <SampleMessageView key={message.id} message={message} />
          ))}
        </ChatTranscript>
      </div>
      <MessageComposer
        aria-label={`Ask in ${mode} mode`}
        isPending={chat.isStreaming}
        onStop={chat.stop}
        onSubmit={chat.send}
      />
    </AnnouncementEcho>
  );
}

const suggestions = ['Plan a day on the island', 'Find a bakery near the harbour'];

/** An empty conversation offers first questions; picking one starts it. */
function EmptyCase() {
  const [asked, setAsked] = useState<string[]>([]);
  return (
    <div style={{ height: 180 }}>
      <ChatTranscript
        aria-label="New conversation"
        data-lab-transcript="empty"
        emptyState={
          <>
            <p>Ask the planner about your trip.</p>
            {suggestions.map((text) => (
              <Button key={text} size="sm" onPress={() => setAsked((list) => [...list, text])}>
                {text}
              </Button>
            ))}
          </>
        }
      >
        {asked.map((text, index) => (
          <ChatMessage key={index} id={`asked-${index}`} origin="sent" author={reader}>
            {text}
          </ChatMessage>
        ))}
      </ChatTranscript>
    </div>
  );
}

/** Twenty messages, with older pages of twenty that load near the top. */
function HistoryCase() {
  const [first, setFirst] = useState(60);
  const [isLoading, setLoading] = useState(false);
  const loadOlder = () => {
    setLoading(true);
    window.setTimeout(() => {
      setFirst((current) => Math.max(0, current - 20));
      setLoading(false);
    }, 800);
  };
  return (
    <AnnouncementEcho name="history">
      <div style={{ height: 260 }}>
        <ChatTranscript
          aria-label="Trip history"
          data-lab-transcript="history"
          hasOlder={first > 0}
          isLoadingOlder={isLoading}
          onLoadOlder={loadOlder}
        >
          {sampleMessages('history', first, 80).map((message) => (
            <SampleMessageView key={message.id} message={message} />
          ))}
        </ChatTranscript>
      </div>
    </AnnouncementEcho>
  );
}

/** Search results that scroll to a message, mark it and focus it. */
function HighlightCase() {
  const [highlighted, setHighlighted] = useState<string>();
  return (
    <>
      <div>
        <Button size="sm" onPress={() => setHighlighted('highlight-m3')}>
          Show message 3
        </Button>
        <Button size="sm" onPress={() => setHighlighted('highlight-m25')}>
          Show message 25
        </Button>
        <Button size="sm" onPress={() => setHighlighted(undefined)}>
          Clear highlight
        </Button>
      </div>
      <div style={{ height: 260 }}>
        <ChatTranscript
          aria-label="Search results"
          data-lab-transcript="highlight"
          highlightedMessageId={highlighted}
        >
          {sampleMessages('highlight', 0, 40).map((message) => (
            <SampleMessageView key={message.id} message={message} />
          ))}
        </ChatTranscript>
      </div>
    </>
  );
}

/** Twelve unread messages below a divider, messages that arrive, and the read position. */
function UnreadCase() {
  const chat = useSimulatedChat('unread', () => sampleMessages('unread', 0, 40));
  const [readUpTo, setReadUpTo] = useState('');
  const [waiting, setWaiting] = useState(false);
  return (
    <AnnouncementEcho name="unread">
      <Button size="sm" onPress={() => setWaiting(true)}>
        Check departures
      </Button>
      <div style={{ height: 260 }}>
        <ChatTranscript
          aria-label="Unread conversation"
          data-lab-transcript="unread"
          firstUnreadId="unread-m29"
          onRead={setReadUpTo}
          isTranscriptInert={waiting}
          transcriptOverlay={
            waiting && (
              <Stack space="sm">
                <LoadingCard label="Checking departures…" />
                <Button onPress={() => setWaiting(false)}>Stop checking</Button>
              </Stack>
            )
          }
        >
          {chat.messages.map((message) => (
            <Fragment key={message.id}>
              {message.id === 'unread-m29' ? <ChatUnreadDivider /> : null}
              <SampleMessageView message={message} />
            </Fragment>
          ))}
        </ChatTranscript>
      </div>
      <Button size="sm" onPress={() => chat.receive('Ferry tickets are cheaper online.')}>
        Receive a message
      </Button>
      <Button
        size="sm"
        focusableWhenDisabled
        isDisabled={chat.messages.length <= 40}
        onPress={() => chat.setMessages((list) => list.slice(0, -1))}
      >
        Withdraw latest arrival
      </Button>
      <p data-lab-read="unread">Read up to: {readUpTo || 'nothing yet'}</p>
    </AnnouncementEcho>
  );
}

/** The transcript's behaviour cases of the Chat Transcript lab. */
export function ChatTranscriptBehaviourCases() {
  return (
    <>
      <LabSection
        title="Keyboard model"
        description="The conversation is one tab stop: a feed of messages moved through with the keys below. Controls inside a message stay out of the tab order until Enter."
      >
        <KeyboardCase />
      </LabSection>
      <LabSection
        title="Follow and anchor"
        description="Send a question: in follow mode the view keeps the bottom as the reply streams in; in anchor mode your message moves to the top and the reply fills in below it. Scrolling away by even one pixel pauses either mode. The jump button returns. Each shows its last announcement. A streamed token renders the reply alone: the transcript keeps its place when the reply grows, not on every render."
      >
        <StateMatrix
          axes={{ scrollMode: modes }}
          render={({ scrollMode }) => <ModeCase mode={scrollMode} />}
        />
      </LabSection>
      <LabSection
        title="Interactive reply"
        description="Send a prompt, then withdraw it to release the empty space. Request approval and approve in the message to hear the answer, or simulate a failure to hear only the error."
      >
        <ChatTranscriptRequestCase />
      </LabSection>
      <LabSection
        title="Empty conversation"
        description="With no messages the transcript shows suggested first questions."
      >
        <EmptyCase />
      </LabSection>
      <LabSection
        title="Older history"
        description="Scroll towards the top: older messages load (after a short delay, with an indicator) and the messages in view stay where they are."
      >
        <HistoryCase />
      </LabSection>
      <LabSection
        title="Highlighted message"
        description="A search result scrolls its message to the middle, marks it and focuses it."
      >
        <HighlightCase />
      </LabSection>
      <LabSection
        title="Unread messages"
        description="Twelve messages are unread: the bar above jumps to the first. Scroll up and receive messages to see them counted on the jump button. Withdraw a read arrival to verify that the read position stays put. Choose Check departures to suspend the log, then receive a message and stop checking to see the updated count."
      >
        <UnreadCase />
      </LabSection>
      <LabSection
        title="Read receipts and conversation changes"
        description="Enable history to load an older message without scrolling. Turn on receipts to report the newest visible message after half a second. Hide or cover the chat, receive a note and reveal it to restart the wait. To test announcements, block the log, receive a note and replace the conversation before unblocking."
      >
        <ChatTranscriptAvailabilityCase />
      </LabSection>
      <LabSection
        title="Virtualized history"
        description="Five thousand messages, with only those near the view mounted. Reload the opening history, then finish loading to display it without announcing arrivals. Prepend older messages to see the current message stay in place, or use half size to test scrolling inside a scaled panel. Scroll away before receiving a batch to count its messages on the jump button."
      >
        <ChatTranscriptVirtualizedCase />
      </LabSection>
    </>
  );
}
