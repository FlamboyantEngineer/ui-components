'use client';
import { type ReactNode, useId } from 'react';
import type { MathRenderer } from '../../core/math-renderer.js';
import type { BaseProps } from '../../core/props.js';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { readOwn } from '../../utils/read-own.js';
import { AttachmentList } from '../attachment/attachment.js';
import { CodeBlock } from '../code-block/code-block.js';
import type { MarkdownRenderNode } from '../markdown/markdown-place.js';
import { TextDiff } from '../text-diff/text-diff.js';
import { ChatCompaction, ChatPlan, ReasoningDisclosure } from './chat-activity.js';
import type {
  ChatCodePart,
  ChatDiffPart,
  ChatPart,
  ChatQuestionPart,
  ChatReasoningPart,
  ChatSourcesPart,
  ChatTextFormat,
  ChatToolCallPart,
} from './chat-part.js';
import { PartStateKeyContext } from './chat-part-state.js';
import type { ChatPartsProps, ChatToolCallHandlers } from './chat-parts.js';
import { chatPartsHooks as hooks } from './chat-parts-hooks.js';
import { ChatQuestion } from './chat-question.js';
import { SourcesList } from './chat-sources.js';
import { ChatTextPartView } from './chat-text-part.js';
import { ChatToolCall } from './chat-tool-call.js';
import type { PartsExpansion } from './use-parts-expansion.js';

/** What every part view draws with: the message's callbacks, overrides and expansion. */
export interface PartContext extends Omit<
  ChatPartsProps,
  | keyof BaseProps
  | 'ref'
  | 'parts'
  | 'messageId'
  | 'isStreaming'
  | 'textFormat'
  | 'math'
  | 'renderMath'
  | 'images'
  | 'webLinks'
  | 'linkSchemes'
  | 'lineBreaks'
  | 'expandedParts'
  | 'onExpandedPartsChange'
> {
  messageId: string;
  textFormat: ChatTextFormat;
  math: boolean;
  renderMath: MathRenderer | undefined;
  renderNode: MarkdownRenderNode;
  images: MarkupImagePolicy;
  webLinks: boolean;
  linkSchemes: readonly string[];
  lineBreaks: boolean;
  /** The DOM id of a part: its id, prefixed by the message's. */
  toDomId: (id: string) => string;
  toStateKey: (id: string) => string;
  expansion: PartsExpansion;
}

interface PartViewProps<P extends ChatPart> {
  part: P;
  sourceStart?: number | undefined;
  context: PartContext;
}

/** A tool call's approval callbacks bound to its id, passing on only what each one takes. */
function bindToolCallHandlers(context: PartContext, callId: string): ChatToolCallHandlers {
  const { onApprove, onDeny, onAlwaysAllow } = context;
  const target = { messageId: context.messageId, partId: callId };
  return {
    onApprove: onApprove && (() => onApprove(target)),
    onDeny: onDeny && ((reason?: string) => onDeny(target, reason)),
    onAlwaysAllow: onAlwaysAllow && (() => onAlwaysAllow(target)),
  };
}

function ReasoningView({ part, context }: PartViewProps<ChatReasoningPart>) {
  const { expansion } = context;
  return (
    <ReasoningDisclosure
      isExpansionManaged
      expandsAutomatically={context.expandsActivity}
      text={part.text}
      title={part.title}
      status={part.status}
      durationMs={part.durationMs}
      images={context.images}
      webLinks={context.webLinks}
      linkSchemes={context.linkSchemes}
      isExpanded={readOwn(expansion.expanded.parts, part.id)}
      onExpandedChange={(isExpanded) => expansion.setExpanded('parts', part.id, isExpanded)}
    />
  );
}

/** Sources start collapsed; the reader's choice is kept by the part's `id` when it has one. */
function SourcesView({ part, context, sourceStart }: PartViewProps<ChatSourcesPart>) {
  const { expansion } = context;
  const key = part.id;
  return (
    <SourcesList
      start={sourceStart}
      sources={part.sources}
      isExpanded={key === undefined ? undefined : (readOwn(expansion.expanded.parts, key) ?? false)}
      onExpandedChange={(isExpanded) => {
        if (key !== undefined) expansion.setExpanded('parts', key, isExpanded);
      }}
    />
  );
}

function ToolCallView({ part, context }: PartViewProps<ChatToolCallPart>) {
  const { expansion } = context;
  const handlers = bindToolCallHandlers(context, part.id);
  const renderer = context.toolRenderers && readOwn(context.toolRenderers, part.name);
  if (renderer?.replaces === 'card') return renderer.render(part, handlers);
  return (
    <ChatToolCall
      id={context.toDomId(part.id)}
      name={part.name}
      label={part.label}
      target={part.target}
      source={part.source}
      kind={part.kind}
      glyph={context.toolGlyphs && readOwn(context.toolGlyphs, part.name)}
      animatesGlyph={context.animatedToolGlyphs}
      status={part.status}
      args={part.args}
      result={part.result}
      error={part.error}
      durationMs={part.durationMs}
      approval={part.approval}
      variant="row"
      {...handlers}
      isExpanded={
        readOwn(expansion.expanded.parts, part.id) ??
        part.defaultExpanded ??
        part.status === 'approval-requested'
      }
      onExpandedChange={(isExpanded) => expansion.setExpanded('parts', part.id, isExpanded)}
    >
      {renderer?.render(part, handlers)}
    </ChatToolCall>
  );
}

function QuestionView({ part, context }: PartViewProps<ChatQuestionPart>) {
  const { onAnswerQuestion, onDismissQuestion, questionAnsweredMark } = context;
  const target = { messageId: context.messageId, partId: part.id };
  return (
    <ChatQuestion
      id={context.toDomId(part.id)}
      questions={part.questions}
      status={part.status}
      answers={part.answers}
      onSubmit={onAnswerQuestion && ((answers) => onAnswerQuestion(target, answers))}
      onDismiss={onDismissQuestion && (() => onDismissQuestion(target))}
      answeredMark={questionAnsweredMark}
      images={context.images}
      webLinks={context.webLinks}
      linkSchemes={context.linkSchemes}
    />
  );
}

function CodeView({ part, context: { onApplyCode } }: PartViewProps<ChatCodePart>) {
  return (
    <CodeBlock
      code={part.code}
      language={part.language}
      title={part.title}
      variant={part.variant}
      onApply={onApplyCode && ((code) => onApplyCode(code, part))}
    />
  );
}

function DiffView({ part }: { part: ChatDiffPart }) {
  const titleId = useId();
  return (
    <div {...hooks.slot('diff')}>
      {part.title ? (
        <div {...hooks.slot('diff-title')} id={titleId}>
          {part.title}
        </div>
      ) : null}
      <TextDiff
        oldText={part.oldText}
        newText={part.newText}
        aria-labelledby={part.title ? titleId : undefined}
      />
    </div>
  );
}

/** One part, drawn by the component for its type; a custom part by `renderPart`, else nothing. */
export function ChatPartView({ part, context, sourceStart }: PartViewProps<ChatPart>): ReactNode {
  switch (part.type) {
    case 'text':
      return (
        <ChatTextPartView
          part={part}
          format={part.format ?? context.textFormat}
          math={context.math}
          renderMath={context.renderMath}
          renderNode={context.renderNode}
          images={context.images}
          webLinks={context.webLinks}
          linkSchemes={context.linkSchemes}
          lineBreaks={context.lineBreaks}
          getReference={context.getReference}
        />
      );
    case 'reasoning':
      return <ReasoningView part={part} context={context} />;
    case 'tool-call':
      return (
        <PartStateKeyContext
          value={{ domId: context.toDomId(part.id), stateKey: context.toStateKey(part.id) }}
        >
          <ToolCallView part={part} context={context} />
        </PartStateKeyContext>
      );
    case 'question':
      return (
        <PartStateKeyContext
          value={{ domId: context.toDomId(part.id), stateKey: context.toStateKey(part.id) }}
        >
          <QuestionView part={part} context={context} />
        </PartStateKeyContext>
      );
    case 'plan':
      return <ChatPlan title={part.title} steps={part.steps} />;
    case 'compaction':
      return (
        <ChatCompaction
          status={part.status}
          tokensBefore={part.tokensBefore}
          tokensAfter={part.tokensAfter}
        />
      );
    case 'sources':
      return <SourcesView part={part} context={context} sourceStart={sourceStart} />;
    case 'files':
      return <AttachmentList attachments={part.attachments} onRetry={context.onRetryAttachment} />;
    case 'code':
      return <CodeView part={part} context={context} />;
    case 'diff':
      return <DiffView part={part} />;
    case 'custom':
      return context.renderPart?.(part) ?? null;
  }
}
