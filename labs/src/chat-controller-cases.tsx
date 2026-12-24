import {
  type ChatMessageData,
  type ChatStreamEvent,
  reduceChatStream,
} from '../../src/components/chat/index.js';
import { helperId } from './chat-controller-agents.js';
import { ChatControllerDemo } from './chat-controller-demo.js';
import { LabMessage } from './chat-controller-parts.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const reply: ChatMessageData = {
  id: 'matrix-reply',
  authorId: helperId,
  createdAt: '2026-04-20T10:00:00.000Z',
  parts: [],
  status: 'streaming',
};

const sample: ChatStreamEvent[] = [
  { type: 'status', text: 'Looking up the recipe…' },
  { type: 'reasoning-delta', id: 'r', text: 'A quick weeknight dish.' },
  { type: 'reasoning-end', id: 'r', durationMs: 1200 },
  { type: 'tool-call', id: 'matrix-call', name: 'search_recipes', args: { query: 'beans' } },
  { type: 'tool-result', id: 'matrix-call', result: ['Black bean chili'], durationMs: 800 },
  { type: 'text-delta', text: 'Black bean chili ' },
  { type: 'text-delta', text: 'takes an hour.' },
];

const endings = {
  finish: { type: 'finish' },
  error: { type: 'error', message: 'The recipe service is busy.' },
} as const satisfies Record<string, ChatStreamEvent>;

/** The reply after the first `count` events, then the ending once every sample event is in. */
function foldSample(ending: keyof typeof endings, count: string): ChatMessageData {
  const events = count === 'end' ? [...sample, endings[ending]] : sample.slice(0, Number(count));
  return events.reduce((message, event) => reduceChatStream(message, event), reply);
}

export function ChatControllerCases() {
  return (
    <div data-lab-family="chat-controller">
      <LabSection
        title="Fake agent"
        description="Choose a behaviour and send a message. Approval, next turn measures the call from the initial request through your decision and the result. Add an earlier approval while a reply streams and answer it to continue that reply before queued messages. Stop cancels pending continuations. A changed target, repeated request ID or result before approval fails the turn, even when cleanup waits for abort. Retry is available only for the current failed reply. Loading another conversation resets requests, grants, queued work and uploads. Save a follow-up, load a different conversation and run the saved follow-up to see the old send expire. Send an attachment to see its stored file ID in the log. Paste a screenshot or drop a picture on the composer: its thumbnail shows at once, while it uploads. Files named broken… fail once. Start a batch with a file named reset-… to reset the conversation before the next upload starts. Hide the controller during upload and show it again to retry an interrupted file."
      >
        <ChatControllerDemo />
      </LabSection>
      <LabSection
        title="Reducer"
        description="reduceChatStream folds a sample stream into a reply: after the first events, and once it ends."
      >
        <StateMatrix
          axes={{ ending: ['finish', 'error'], events: ['1', '3', '5', '7', 'end'] } as const}
          render={({ ending, events }) => <LabMessage message={foldSample(ending, events)} />}
        />
      </LabSection>
    </div>
  );
}
