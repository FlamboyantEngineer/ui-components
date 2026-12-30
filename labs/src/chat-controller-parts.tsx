import { useId } from 'react';
import { AttachmentList } from '../../src/components/attachment/attachment.js';
// A minimal rendering of controller messages: text as plain text, tool calls and questions as their
// cards so the reader can answer them, and a one-line summary of every other part.
import {
  ChatCompaction,
  type ChatControllerProps,
  type ChatMessageData,
  type ChatPart,
  ChatQuestion,
  ChatToolCall,
  isAwaitingReader,
} from '../../src/components/chat/index.js';
import { ChatMessage } from '../../src/components/chat-transcript/chat-transcript.js';
import { readerId } from './chat-controller-agents.js';

/** The answers a reply's cards take, when the reader may answer them. */
type LabResponses = Pick<
  ChatControllerProps,
  | 'onApprove'
  | 'onDeny'
  | 'onAlwaysAllow'
  | 'onAnswerQuestion'
  | 'onDismissQuestion'
  | 'onRetry'
  | 'canRetry'
>;

const reader = { name: 'Ana Lopez', colorKey: 'ana' };
const helper = { name: 'Helper', colorKey: 'helper' };

/** One line that names a part this minimal rendering does not draw. */
function summarize(part: ChatPart): string {
  switch (part.type) {
    case 'reasoning':
      return `Reasoning (${part.status}${part.durationMs === undefined ? '' : `, ${part.durationMs} ms`}): ${part.text}`;
    case 'plan':
      return `Plan ${part.title ?? ''}: ${part.steps.map((step) => `${step.label} (${step.status})`).join(', ')}`;
    case 'sources':
      return `Sources: ${part.sources.map((source) => source.title).join(', ')}`;
    case 'code':
      return `${part.variant === 'terminal' ? 'Terminal' : 'Code'}: ${part.code.split('\n')[0] ?? ''}`;
    case 'diff':
      return `Diff of ${part.title ?? 'a text'}: ${part.oldText} → ${part.newText}`;
    case 'custom':
      return `Custom part ${part.name}: ${JSON.stringify(part.data)}`;
    default:
      return '';
  }
}

function LabPart({
  messageId,
  part,
  responses,
}: {
  messageId: string;
  part: ChatPart;
  responses?: LabResponses | undefined;
}) {
  const scope = useId();
  if (part.type === 'text') return <p data-lab-part="text">{part.text}</p>;
  if (part.type === 'files') return <AttachmentList attachments={part.attachments} />;
  if (part.type === 'compaction') {
    const { type: _type, id: _id, ...mark } = part;
    return <ChatCompaction {...mark} />;
  }
  if (part.type === 'tool-call') {
    const { type: _type, ...call } = part;
    const target = { messageId, partId: part.id };
    return (
      <ChatToolCall
        {...call}
        id={`${scope}-${call.id}`}
        onApprove={responses && (() => responses.onApprove(target))}
        onDeny={responses && ((reason) => responses.onDeny(target, reason))}
        onAlwaysAllow={responses && (() => responses.onAlwaysAllow(target))}
      />
    );
  }
  if (part.type === 'question') {
    const { type: _type, ...card } = part;
    const target = { messageId, partId: part.id };
    return (
      <ChatQuestion
        {...card}
        id={`${scope}-${card.id}`}
        onSubmit={responses && ((answers) => responses.onAnswerQuestion(target, answers))}
        onDismiss={responses && (() => responses.onDismissQuestion(target))}
      />
    );
  }
  return <p data-lab-part={part.type}>{summarize(part)}</p>;
}

/** One controller message as a `ChatMessage`. */
export function LabMessage({
  message,
  responses,
}: {
  message: ChatMessageData;
  responses?: LabResponses | undefined;
}) {
  const isReader = message.authorId === readerId;
  // A reply that waits for the reader's answer is not busy, so its cards stay readable.
  const isWaiting = message.parts.some(isAwaitingReader);
  return (
    <ChatMessage
      origin={isReader ? 'sent' : 'received'}
      author={isReader ? reader : helper}
      time={message.createdAt}
      status={isWaiting && message.status === 'streaming' ? 'complete' : message.status}
      error={message.error}
      onRetry={responses?.canRetry(message) ? () => responses.onRetry(message.id) : undefined}
    >
      {message.parts.map((part, index) => (
        <LabPart messageId={message.id} key={part.id ?? index} part={part} responses={responses} />
      ))}
    </ChatMessage>
  );
}
