'use client';

import { type ReactNode, useId, useMemo } from 'react';
import type { GlyphComponent } from '../../core/glyphs.js';
import type { MathRenderer } from '../../core/math-renderer.js';
import type { BaseProps, CallbackResult, RefProps } from '../../core/props.js';
import { useMathRenderer } from '../../core/provider.js';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { readOwn } from '../../utils/read-own.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { resolveWebAddresses } from '../message-composer/composer-web-links.js';
import type { MessageReferenceResolver } from '../message-composer/message-composer.js';
import { StepsDisclosure } from './chat-activity.js';
import type {
  ChatCodePart,
  ChatCustomPart,
  ChatPart,
  ChatTextFormat,
  ChatToolCallPart,
} from './chat-part.js';
import { ChatPartView, type PartContext } from './chat-part-view.js';
import {
  type ChatStepPart,
  type ChatStepsItem,
  type ChatToolGroup,
  countUndone,
  describeToolGroup,
  findRunningKind,
  groupChatParts,
  isGroupRunning,
  summarizeSteps,
  toPartKey,
} from './chat-parts-grouping.js';
import { chatPartsHooks as hooks } from './chat-parts-hooks.js';
import type { ChatQuestionAnswer, ChatQuestionAnsweredMark } from './chat-question.js';
import { isAwaitingReader } from './chat-reply.js';
import { usePartsRenderNode } from './chat-text-part.js';
import type { ChatToolCallKind } from './chat-tool-call.js';
import { usePartsExpansion } from './use-parts-expansion.js';

/** No schemes beside the default ones. */
const noSchemes: readonly string[] = [];

export type {
  ChatMessageData,
  ChatOutgoingMessage,
  ChatParticipant,
  ChatParticipantKind,
} from './chat-conversation.js';
export type {
  ChatCodePart,
  ChatCompactionData,
  ChatCompactionPart,
  ChatCompactionStatus,
  ChatCustomPart,
  ChatDiffPart,
  ChatFilesPart,
  ChatPart,
  ChatPartType,
  ChatPlanPart,
  ChatQuestionPart,
  ChatReasoningPart,
  ChatSourcesPart,
  ChatTextFormat,
  ChatTextPart,
  ChatTextToken,
  ChatToolCallPart,
} from './chat-part.js';

/** Identifies a question or approval within its conversation. */
export interface ChatRequestTarget {
  messageId: string;
  partId: string;
}

/** A tool call's approval callbacks, bound to the call; each is absent when the host gave none. */
export interface ChatToolCallHandlers {
  onApprove?: (() => CallbackResult) | undefined;
  onDeny?: ((reason?: string) => CallbackResult) | undefined;
  onAlwaysAllow?: (() => CallbackResult) | undefined;
}

/** Draws the calls of one tool in place of the default card's body, or of the whole card. */
export interface ChatToolRenderer {
  /** Draws the call, with its approval callbacks. */
  render: (call: ChatToolCallPart, handlers: ChatToolCallHandlers) => ReactNode;
  /** What the drawing replaces: the card's `body` (the default), or the whole `card`. */
  replaces?: 'body' | 'card' | undefined;
}

export type { ChatToolGroup } from './chat-parts-grouping.js';

/** How a host labels an automatic group of tool calls; what it leaves out keeps the default. */
export interface ChatToolGroupLabels {
  /** Labels the group while it runs, in place of "Working…" and its reasoning's title ("Inspecting…"). */
  running?: string | undefined;
  /** Labels the group once it ended, in place of the summary of its calls ("Inspected"). */
  complete?: string | undefined;
  /**
   * The kind whose glyph leads the group: animated while it runs, in place of the busy indicator
   * after the label, and still once it ended. Defaults to the group's kind when all its calls are
   * of one kind; a group of several kinds otherwise keeps its default glyphs.
   */
  glyphKind?: ChatToolCallKind | undefined;
}

export interface ChatPartsExpansion {
  /** Reader choices by literal part id. */
  parts: Readonly<Record<string, boolean>>;
  /** Reader choices by the id of each group's first step. */
  groups: Readonly<Record<string, boolean>>;
}

export interface ChatPartsProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The message's parts, in the order they were written. */
  parts: readonly ChatPart[];
  /** Identifies the message in response callbacks and DOM ids. Defaults to a generated instance id. */
  messageId?: string | undefined;
  /** The message still streams in: a group of steps at its end runs. Defaults to `false`. */
  isStreaming?: boolean | undefined;
  /** How text parts without their own `format` render. Defaults to `markdown`. */
  textFormat?: ChatTextFormat | undefined;
  /**
   * Reads `$…$` as inline math and `$$…$$` as display math in Markdown text, typeset by
   * `renderMath`. On by default; `false` keeps the dollars as text. `plain` text never reads math.
   */
  math?: boolean | undefined;
  /**
   * Typesets math to MathML. Defaults to the provider's `renderMath`; with neither, math shows as
   * its source.
   */
  renderMath?: MathRenderer | undefined;
  /**
   * How images in text, reasoning and questions show. `link` (the default) loads nothing: each
   * image is a link to its source, since a reply repeats what the model read and an image's address
   * can carry the conversation to its server. `show` loads them, for a host that trusts or proxies
   * its images.
   */
  images?: MarkupImagePolicy | undefined;
  /**
   * Makes each web address written as plain text a link of the same words: in Markdown text,
   * reasoning and questions as UIC-MARKDOWN-1.15 says, and in plain text; a reference token whose
   * id and label are one web address is a chip that opens it. Defaults to `false`.
   */
  webLinks?: boolean | undefined;
  /**
   * Keeps links of the host's own schemes (such as `app` for `app:settings`) in Markdown text,
   * reasoning and questions (UIC-MARKDOWN-1.16); they reach the host through the provider's link
   * renderer.
   */
  linkSchemes?: readonly string[] | undefined;
  /**
   * Draws every line break of Markdown text parts as one (UIC-MARKDOWN-1.17), for text a person
   * typed line by line. Defaults to `false`; plain text always keeps its lines.
   */
  lineBreaks?: boolean | undefined;
  /** Reasoning and groups of steps open on their own while they run; without it they stay closed. Defaults to `true`. */
  expandsActivity?: boolean | undefined;
  /** Renderers by tool name, which replace the body or the whole card of that tool's calls. */
  toolRenderers?: Readonly<Record<string, ChatToolRenderer>> | undefined;
  /** Glyphs by tool name, shown once a call of that tool succeeded in place of its kind's glyph or letter. */
  toolGlyphs?: Readonly<Record<string, GlyphComponent>> | undefined;
  /**
   * Running tool calls of kind `command`, `search`, `fetch` or `other` show their kind's animated
   * glyph in place of the spinner. Defaults to `true`.
   */
  animatedToolGlyphs?: boolean | undefined;
  /**
   * Labels each automatic group of tool calls from its kinds, statuses and progress, such as
   * "Inspecting…" then "Inspected" for a group that only reads and searches; `undefined` keeps
   * the default labels.
   */
  toolGroupLabels?: ((group: ChatToolGroup) => ChatToolGroupLabels | undefined) | undefined;
  /** Approves a tool call; shows Approve while an approval waits. */
  onApprove?: ((target: ChatRequestTarget) => CallbackResult) | undefined;
  /** Denies a tool call, with the reader's reason when they gave one; shows Deny. */
  onDeny?: ((target: ChatRequestTarget, reason?: string) => CallbackResult) | undefined;
  /** Always allows a tool call's tool; shows Always allow. */
  onAlwaysAllow?: ((target: ChatRequestTarget) => CallbackResult) | undefined;
  /** Receives the reader's answers to a question part; a promise is awaited. Without it, read-only. */
  onAnswerQuestion?:
    ((target: ChatRequestTarget, answers: ChatQuestionAnswer[]) => CallbackResult) | undefined;
  /** Dismisses a question part; shows Dismiss. A returned promise is awaited. */
  onDismissQuestion?: ((target: ChatRequestTarget) => CallbackResult) | undefined;
  /** How a question part's tabs mark an answered question: `icon` (the default) or `style`. */
  questionAnsweredMark?: ChatQuestionAnsweredMark | undefined;
  /** Retries a failed attachment upload; shows Retry. */
  onRetryAttachment?: ((id: string) => void) | undefined;
  /** Shows Apply on code: a code part, or a fenced block in text (passed as a code part). */
  onApplyCode?: ((code: string, part: ChatCodePart) => void) | undefined;
  /** Draws a custom part; without it custom parts render nothing. */
  renderPart?: ((part: ChatCustomPart) => ReactNode) | undefined;
  /** Looks up how a record reference token's chip shows its record: name, icon, link, preview or unavailability. */
  getReference?: MessageReferenceResolver | undefined;
  /** Controlled choices. Missing ids follow the defaults until their owner accepts a change. */
  expandedParts?: ChatPartsExpansion | undefined;
  /** Receives the choices each time the reader opens or closes a part or group. */
  onExpandedPartsChange?: ((expandedParts: ChatPartsExpansion) => void) | undefined;
}

/** The heading of the group's latest step when it is reasoning that streams. */
function findStepsTitle(steps: readonly ChatStepPart[]): string | undefined {
  const last = steps.at(-1);
  return last?.type === 'reasoning' && last.status === 'streaming' ? last.title : undefined;
}

interface StepsViewProps {
  item: ChatStepsItem;
  isRunning: boolean;
  context: PartContext;
}

/**
 * A group of steps: open while it runs or a tool call in it waits for approval, unless the reader
 * chose otherwise, and collapsed afterwards.
 */
function StepsView({ item, isRunning, context }: StepsViewProps) {
  const { expansion } = context;
  const isCallingReader = item.steps.some(isAwaitingReader);
  const group = describeToolGroup(item.steps, isRunning);
  const labels = context.toolGroupLabels?.(group);
  const [onlyKind, otherKind] = group.kinds;
  return (
    <StepsDisclosure
      isExpansionManaged
      expandsAutomatically={context.expandsActivity}
      isRunning={isRunning}
      title={labels?.running || findStepsTitle(item.steps)}
      completeLabel={labels?.complete}
      glyphKind={labels && (labels.glyphKind ?? (otherKind ? undefined : onlyKind))}
      actions={summarizeSteps(item.steps)}
      undoneCount={countUndone(item.steps)}
      runningKind={findRunningKind(item.steps)}
      animatesGlyph={context.animatedToolGlyphs}
      isExpanded={readOwn(expansion.expanded.groups, item.id) ?? (isCallingReader || undefined)}
      onExpandedChange={(isExpanded) => expansion.setExpanded('groups', item.id, isExpanded)}
    >
      {item.steps.map((step, index) => (
        <ChatPartView key={toPartKey(step, index)} part={step} context={context} />
      ))}
    </StepsDisclosure>
  );
}

/** Escapes the message segment without losing lone UTF-16 surrogates or the id separator. */
function encodeMessageId(id: string): string {
  let encoded: string;
  try {
    encoded = encodeURIComponent(id);
  } catch {
    // JSON escapes unmatched surrogates. Percent-u cannot start a normal URI escape.
    encoded = '%u' + encodeURIComponent(JSON.stringify(id));
  }
  return encoded.replaceAll('-', '%2D');
}

/** Keep instance identity separate from opaque message/part ids; encoded message suffixes cannot collide. */
function toPartDomId(scope: string, messageId: string | undefined, partId: string): string {
  const suffix = messageId === undefined ? partId : `${encodeMessageId(messageId)}-${partId}`;
  return `${scope}-${suffix}`;
}

/**
 * The parts of one message, each drawn by the component for its type: text as Markdown (or plain
 * text) with code blocks, citations and token pills, reasoning, tool calls with their approvals and
 * renderers, questions, plans, sources, attachments, code, diffs and custom parts. Consecutive
 * reasoning and tool calls fold into a group of steps that runs while the message streams, even a
 * lone tool call, so parts streamed after a call never remount it; both
 * open on their own while they run, unless `expandsActivity` is false.
 */
export function ChatParts({
  ref,
  parts,
  messageId,
  isStreaming = false,
  textFormat = 'markdown',
  math = true,
  renderMath,
  images = 'link',
  webLinks = false,
  linkSchemes,
  lineBreaks = false,
  expandedParts,
  onExpandedPartsChange,
  getReference,
  className,
  id,
  ...rest
}: ChatPartsProps) {
  const scope = useId();
  const providedMath = useMathRenderer();
  const renderNode = usePartsRenderNode(parts, rest.onApplyCode);
  const items = groupChatParts(parts);
  const expansion = usePartsExpansion(items, { expandedParts, onExpandedPartsChange });
  // A sent web address is a chip that opens it (UIC-CHAT-26.8).
  const references = useMemo(
    () => (webLinks ? resolveWebAddresses(getReference) : getReference),
    [webLinks, getReference],
  );
  const context: PartContext = {
    ...rest,
    getReference: references,
    messageId: messageId ?? scope,
    textFormat,
    math,
    renderMath: renderMath ?? providedMath,
    renderNode,
    images,
    webLinks,
    linkSchemes: useStableArray(linkSchemes ?? noSchemes),
    lineBreaks,
    toDomId: (partId) => toPartDomId(scope, messageId, partId),
    toStateKey: (partId) => JSON.stringify([messageId ?? null, partId]),
    expansion,
  };
  return (
    <div ref={ref} {...hooks.root({ className, props: rest })} id={id}>
      {items.map((item, index) =>
        item.kind === 'steps' ? (
          <StepsView
            key={`steps:${item.id}`}
            item={item}
            isRunning={isGroupRunning(item.steps, isStreaming, index === items.length - 1)}
            context={context}
          />
        ) : (
          <ChatPartView
            key={item.key}
            part={item.part}
            sourceStart={item.sourceStart}
            context={context}
          />
        ),
      )}
    </div>
  );
}
