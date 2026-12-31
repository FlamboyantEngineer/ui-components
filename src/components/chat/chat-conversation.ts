import type {
  ChatMessageAuthor,
  ChatMessageDelivery,
  ChatMessageStatus,
} from '../chat-transcript/chat-transcript.js';
import type { ChatFeedbackRating } from './chat-message-actions.js';
import type { ChatPart, ChatTextToken } from './chat-part.js';
import type { ChatReaction } from './chat-reactions.js';

/** A person, or an assistant answering for software. */
export type ChatParticipantKind = 'person' | 'assistant';

/**
 * Someone taking part in a conversation: their identity, kind and presence. The avatar's own
 * `kind` gives way to the participant's, since a participant is always one person or assistant.
 */
export interface ChatParticipant extends Omit<ChatMessageAuthor, 'kind'> {
  id: string;
  kind: ChatParticipantKind;
}

/**
 * A message the reader sends, on every path that sends one (send, send now, queue): its Markdown
 * text, the mentions and commands in it, and the message it quotes.
 */
export interface ChatOutgoingMessage {
  text: string;
  /** The mentions and commands in `text`. */
  tokens?: readonly ChatTextToken[] | undefined;
  /** The id of the message it quotes, when it replies to one. */
  replyTo?: string | undefined;
}

/** One message of a conversation, as plain data. */
export interface ChatMessageData {
  id: string;
  /** The participant who wrote it; none for a system notice. */
  authorId?: string | undefined;
  /** When it was written, as an ISO 8601 date and time. */
  createdAt: string;
  /** Its content, in the order it was written. */
  parts: readonly ChatPart[];
  /** Defaults to `complete`. */
  status?: ChatMessageStatus | undefined;
  /** Why the message or its reply failed. */
  error?: string | undefined;
  /** Where a message the reader sent has got to. */
  delivery?: ChatMessageDelivery | undefined;
  isEdited?: boolean | undefined;
  /**
   * The reader sent it into a reply that ran on after it (a steer), as the controller inserts it
   * when the host takes steers: the transcript keeps the view where it is.
   */
  isSteer?: boolean | undefined;
  /** It was said in a voice session rather than written: its footer says so. */
  isSpoken?: boolean | undefined;
  isDeleted?: boolean | undefined;
  /** The id of the message this one replies to. */
  replyTo?: string | undefined;
  /** The reactions, from the reader, other people and assistants. */
  reactions?: readonly ChatReaction[] | undefined;
  /** A controlled rating, null for none, or omitted for local feedback state. */
  feedback?: ChatFeedbackRating | null | undefined;
  /** What the assistant is doing while the message streams, such as `Searching recipes…`. */
  statusText?: string | undefined;
}
