'use client';

import { type ReactNode, type Ref, useId, useMemo } from 'react';
import {
  ClockGlyph,
  EditGlyph,
  ErrorGlyph,
  FileTextGlyph,
  GlobeGlyph,
  type GlyphComponent,
  HandRaisedGlyph,
  NoSymbolGlyph,
  SearchGlyph,
  SuccessGlyph,
  TerminalGlyph,
  WrenchGlyph,
  XCircleGlyph,
} from '../../core/glyphs.js';
import { Glyph, useGlyph, useText } from '../../core/provider.js';
import { chatToolStrings } from '../../core/strings/index.js';
import { getLeadingLetter } from '../../utils/initials.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { usePrefersReducedMotion } from '../../utils/prefers-reduced-motion.js';
import { Badge } from '../badge/badge.js';
import { CopyButton } from '../copy-button/copy-button.js';
import { DisclosurePanel, DisclosureTitle } from '../disclosure/disclosure.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { ScrollRegion } from '../scroll-region/scroll-region.js';
import {
  TraceDescription,
  TraceIcon,
  TraceLine,
  type TraceLineStatus,
  TraceTitle,
} from '../trace/trace.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { formatToolValue } from './format-tool-call.js';
import { animatedKindGlyphs } from './tool-call-animated-glyphs.js';
import { toolCallHooks as hooks } from './tool-call-hooks.js';
import { ToolCallLetterGlyph } from './tool-call-letter-glyph.js';

/** Where a tool call stands, from queued to finished. */
export type ChatToolCallStatus =
  'pending' | 'running' | 'approval-requested' | 'succeeded' | 'failed' | 'denied' | 'cancelled';

/** What a tool call does, which picks its glyph and how a group of steps sums it up. */
export type ChatToolCallKind = 'read' | 'edit' | 'command' | 'search' | 'fetch' | 'other';

/** A part of a tool call the body shows as JSON. */
type ToolCallPartName = 'arguments' | 'result';

/** Who the call is: what names its letter, and the host's own glyph for the tool. */
interface ToolCallIdentity {
  name: string;
  source: string | undefined;
  kind: ChatToolCallKind;
  glyph: GlyphComponent | undefined;
  /** Unless false, a running call of kind `command`, `search`, `fetch` or `other` shows its kind's animated glyph. */
  animatesGlyph: boolean | undefined;
}

interface ToolCallTitleProps {
  label: string;
  target: string | undefined;
  identity: ToolCallIdentity;
  status: ChatToolCallStatus;
  durationMs: number | undefined;
  isAutoApproved: boolean;
  /** The trigger, where focus goes when the approval leaves while holding it. */
  triggerRef: Ref<HTMLButtonElement>;
}

interface ToolCallBodyProps {
  args: unknown;
  result: unknown;
  /** A custom body, which replaces the arguments and result. */
  children?: ReactNode;
}

/** The glyph of each status but `running`, which shows the library spinner instead. */
const statusGlyphs: Readonly<Record<Exclude<ChatToolCallStatus, 'running'>, GlyphComponent>> = {
  pending: ClockGlyph,
  'approval-requested': HandRaisedGlyph,
  succeeded: SuccessGlyph,
  failed: ErrorGlyph,
  denied: NoSymbolGlyph,
  cancelled: XCircleGlyph,
};

/** The glyph of each kind of call, shown once the call succeeded and by groups of steps. */
export const toolCallKindGlyphs: Readonly<Record<ChatToolCallKind, GlyphComponent>> = {
  read: FileTextGlyph,
  edit: EditGlyph,
  command: TerminalGlyph,
  search: SearchGlyph,
  fetch: GlobeGlyph,
  other: WrenchGlyph,
};

/** The trace line's progress for each status; a call that ended without failing is done. */
const traceStatuses: Readonly<Record<ChatToolCallStatus, TraceLineStatus | undefined>> = {
  pending: 'pending',
  running: 'running',
  'approval-requested': 'pending',
  succeeded: undefined,
  failed: 'error',
  denied: undefined,
  cancelled: undefined,
};

/** The status glyph: the tool's once the call succeeded, a spinner or animated glyph while it runs. */
function ToolCallStatusGlyph({
  identity,
  status,
}: Pick<ToolCallTitleProps, 'identity' | 'status'>) {
  if (status === 'succeeded') return <ToolCallIdentityGlyph identity={identity} />;
  if (status === 'running') return <ToolCallRunningGlyph identity={identity} />;
  return <Glyph icon={statusGlyphs[status]} className={hooks.slotClass('status-glyph')} />;
}

/**
 * A running call's glyph: its kind's animated glyph, for a kind that has one, unless the host gave
 * the tool its own glyph, replaced the kind's glyph through the provider, turned the animation
 * off or the reader asks for reduced motion; else the library spinner.
 */
function ToolCallRunningGlyph({ identity }: Pick<ToolCallTitleProps, 'identity'>) {
  const className = hooks.slotClass('status-glyph');
  const prefersReducedMotion = usePrefersReducedMotion();
  const { kind, animatesGlyph } = identity;
  const animated = kind === 'read' || kind === 'edit' ? undefined : animatedKindGlyphs[kind];
  const kindGlyph = toolCallKindGlyphs[kind];
  const isReplaced = useGlyph(animated?.name ?? 'wrench', kindGlyph) !== kindGlyph;
  if (
    !animated ||
    animatesGlyph === false ||
    prefersReducedMotion ||
    identity.glyph ||
    isReplaced
  ) {
    return <Spinner className={className} />;
  }
  return <animated.Glyph className={className} />;
}

/**
 * The glyph a succeeded call shows: the host's glyph for the tool, else its kind's, else, for a call
 * of kind `other`, a letter in a box from its source or name, else the kind's wrench.
 */
function ToolCallIdentityGlyph({ identity }: { identity: ToolCallIdentity }) {
  const className = hooks.slotClass('status-glyph');
  const { name, source, kind, glyph } = identity;
  if (glyph) return <Glyph icon={glyph} className={className} />;
  const letter = kind === 'other' ? getLeadingLetter(source ?? name) : undefined;
  if (letter === undefined) return <Glyph icon={toolCallKindGlyphs[kind]} className={className} />;
  return <ToolCallLetterGlyph letter={letter} className={className} />;
}

/** How long the call ran: the short form shown, the long one read by assistive technology. */
function ToolCallDuration({ milliseconds }: { milliseconds: number }) {
  const strings = useText(chatToolStrings);
  return (
    <span {...hooks.slot('duration')}>
      <span aria-hidden="true">{strings.toolCallDuration(milliseconds, 'short')}</span>
      <VisuallyHidden as="span">{strings.toolCallDuration(milliseconds, 'long')}</VisuallyHidden>
    </span>
  );
}

/**
 * The title heading, whose trigger holds one trace line: the status glyph (the tool's once the call
 * succeeded), then the summary that wraps beside it: the label, the target, the status, the
 * duration and the badge, spaced so the trigger's name reads them as words.
 */
export function ToolCallTitle({
  label,
  target,
  identity,
  status,
  durationMs,
  isAutoApproved,
  triggerRef,
}: ToolCallTitleProps) {
  const strings = useText(chatToolStrings);
  return (
    <DisclosureTitle className={hooks.slotClass('heading')} triggerRef={triggerRef}>
      <TraceLine status={traceStatuses[status]}>
        <TraceIcon>
          <ToolCallStatusGlyph identity={identity} status={status} />
        </TraceIcon>
        <span {...hooks.slot('summary')}>
          <TraceTitle className={hooks.slotClass('label')}>{label}</TraceTitle>{' '}
          {target ? (
            <>
              <TraceDescription className={hooks.slotClass('target')}>
                {target}
              </TraceDescription>{' '}
            </>
          ) : null}
          <span {...hooks.slot('status')}>{strings.toolCallStatus(status)}</span>
          {durationMs === undefined ? null : (
            <>
              {' '}
              <ToolCallDuration milliseconds={durationMs} />
            </>
          )}
          {isAutoApproved ? (
            <>
              {' '}
              <Badge size="sm" className={hooks.slotClass('badge')}>
                {strings.toolCallAutoApproved}
              </Badge>
            </>
          ) : null}
        </span>
      </TraceLine>
    </DisclosureTitle>
  );
}

/** A failed call's error, at the top of the body. */
function ToolCallError({ message }: { message: string }) {
  return (
    <div {...hooks.slot('error')}>
      <Glyph icon={ErrorGlyph} />
      {message}
    </div>
  );
}

/** Arguments or a result: a title, a copy button and the formatted JSON in a scrolling view. */
function ToolCallPart({ part, value }: { part: ToolCallPartName; value: unknown }) {
  const strings = useText(chatToolStrings);
  const titleId = useId();
  const text = useMemo(() => formatToolValue(value), [value]);
  const title = part === 'arguments' ? strings.toolCallArguments : strings.toolCallResult;
  return (
    <div {...hooks.slot('part', { part })}>
      <div {...hooks.slot('part-header')}>
        <span {...hooks.slot('part-title')} id={titleId}>
          {title}
        </span>
        <CopyButton
          className={hooks.slotClass('copy')}
          value={text}
          label={strings.copyToolCallPart(part)}
          size="sm"
          variant="ghost"
        />
      </div>
      <ScrollRegion
        className={hooks.slotClass('json')}
        axis="both"
        role="group"
        tabIndex={0}
        aria-labelledby={titleId}
      >
        <pre dir="ltr">
          <code>{text}</code>
        </pre>
      </ScrollRegion>
    </div>
  );
}

/** The panel's content: the custom body, else the arguments and result, else a note. */
function ToolCallBody({ args, result, children }: ToolCallBodyProps) {
  const strings = useText(chatToolStrings);
  if (!isEmptyNode(children)) return children;
  if (args === undefined && result === undefined) {
    return <p {...hooks.slot('empty')}>{strings.toolCallNoDetails}</p>;
  }
  return (
    <>
      {args === undefined ? null : <ToolCallPart part="arguments" value={args} />}
      {result === undefined ? null : <ToolCallPart part="result" value={result} />}
    </>
  );
}

/** The collapsible panel: a failed call's error, then the content. */
export function ToolCallPanel({
  error,
  ...body
}: ToolCallBodyProps & { error: string | undefined }) {
  return (
    <DisclosurePanel className={hooks.slotClass('body')}>
      {error ? <ToolCallError message={error} /> : null}
      <ToolCallBody {...body} />
    </DisclosurePanel>
  );
}
