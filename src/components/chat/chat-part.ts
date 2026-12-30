import type { AttachmentData } from '../attachment/attachment.js';
import type { CodeBlockData } from '../code-block/code-block.js';
import type { MessageComposerToken } from '../message-composer/composer-message.js';
import type { ChatPlanData, ChatReasoningData } from './chat-activity.js';
import type { ChatQuestionData } from './chat-question.js';
import type { ChatSourcesData } from './chat-sources.js';
import type { ChatToolCallData } from './chat-tool-call.js';

/** How a text part renders: as Markdown, or as plain text with its line breaks. */
export type ChatTextFormat = 'markdown' | 'plain';

/**
 * A mention, command, record reference or host trigger entry the composer inserted, as a range of
 * the part's text.
 */
export interface ChatTextToken extends MessageComposerToken {
  /** The text the pill shows, including the trigger for mentions and commands. */
  label: string;
}

/** Text: Markdown by default, streamed in while `status` is `streaming`. */
export interface ChatTextPart {
  type: 'text';
  id?: string | undefined;
  text: string;
  /** Overrides the conversation's default format for this part. */
  format?: ChatTextFormat | undefined;
  /** Defaults to `complete`. */
  status?: 'streaming' | 'complete' | undefined;
  /** Mentions, commands and record references in the text. */
  tokens?: readonly ChatTextToken[] | undefined;
  /**
   * The assistant's word on its work between its steps, rather than its answer: a chat can leave
   * it out (`showUpdates`).
   */
  isUpdate?: boolean | undefined;
}

/** The agent's reasoning, shown as a disclosure. */
export interface ChatReasoningPart extends ChatReasoningData {
  type: 'reasoning';
  id: string;
}

/** A tool call, with its approval while it waits for the reader. */
export interface ChatToolCallPart extends ChatToolCallData {
  type: 'tool-call';
  /** `auto` (default) groups consecutive activity; `standalone` keeps this row's label visible. */
  grouping?: 'auto' | 'standalone' | undefined;
  /** Whether details show before the reader chooses. Defaults to following approval status. */
  defaultExpanded?: boolean | undefined;
}

/** Questions the agent asks the reader. */
export interface ChatQuestionPart extends ChatQuestionData {
  type: 'question';
}

/** A plan or task list whose steps advance as the agent works. */
export interface ChatPlanPart extends ChatPlanData {
  type: 'plan';
  id: string;
}

/**
 * Where a compaction stands: `running` while the conversation is condensed, `complete` once the
 * assistant goes on from the condensed conversation, `stopped` when the reader stopped it or the
 * reply failed meanwhile, `failed` when it could not be condensed.
 */
export type ChatCompactionStatus = 'running' | 'complete' | 'stopped' | 'failed';

/** The data of a compaction mark. */
export interface ChatCompactionData {
  status: ChatCompactionStatus;
  /** The tokens the conversation took before, when known. */
  tokensBefore?: number | undefined;
  /** The tokens it takes now, when known. */
  tokensAfter?: number | undefined;
}

/**
 * The place where the assistant's host condensed the conversation so far, because it had outgrown
 * what the model reads at once.
 */
export interface ChatCompactionPart extends ChatCompactionData {
  type: 'compaction';
  id: string;
}

/** The sources an answer cites; `[n]` markers in the message's text parts link to them. */
export interface ChatSourcesPart extends ChatSourcesData {
  type: 'sources';
  id?: string | undefined;
}

/** Files and images attached to or produced by the message. */
export interface ChatFilesPart {
  type: 'files';
  id?: string | undefined;
  attachments: readonly AttachmentData[];
}

/** A block of code or terminal output (`variant: 'terminal'`). */
export interface ChatCodePart extends CodeBlockData {
  type: 'code';
  id?: string | undefined;
}

/** A change to a text, such as a file, shown as a diff. */
export interface ChatDiffPart {
  type: 'diff';
  id?: string | undefined;
  /** Names what changed, such as a file name. */
  title?: string | undefined;
  oldText: string;
  newText: string;
}

/** A part the host draws itself through `renderPart`. */
export interface ChatCustomPart {
  type: 'custom';
  id?: string | undefined;
  /** What kind of custom part it is, for the host's renderer. */
  name: string;
  data?: unknown;
}

/** One part of a message, in the order it was written. */
export type ChatPart =
  | ChatTextPart
  | ChatReasoningPart
  | ChatToolCallPart
  | ChatQuestionPart
  | ChatPlanPart
  | ChatCompactionPart
  | ChatSourcesPart
  | ChatFilesPart
  | ChatCodePart
  | ChatDiffPart
  | ChatCustomPart;

/** The kinds of part a message can hold. */
export type ChatPartType = ChatPart['type'];
