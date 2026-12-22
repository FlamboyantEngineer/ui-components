'use client';

import type { ReactNode } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { ChatActivityStrings } from '../../core/strings/chat-activity.js';
import { chatActivityStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { ActivityDisclosure, type ActivityExpansionProps } from './activity-disclosure.js';
import { toWholeSeconds } from './chat-activity.js';
import { type ChatToolCallKind, toolCallKindGlyphs } from './chat-tool-call.js';
import {
  AnimatedKindGlyph,
  RunningKindGlyph,
  StillKindGlyph,
  useAnimatedKind,
} from './tool-call-running-glyph.js';

export interface ChatStepsProps
  extends RefProps<HTMLDivElement>, Omit<BaseProps, 'id'>, ActivityExpansionProps {
  /** The run goes on: the group is open and busy. Defaults to `false`. */
  isRunning?: boolean | undefined;
  /** What the run is doing now, such as its reasoning's latest heading; labels it while it runs. */
  title?: string | undefined;
  /** How long the run took, in milliseconds; labels a run that ended without `actions`. */
  durationMs?: number | undefined;
  /** What the run did, by kind of tool call in order; sums it up once it ended. */
  actions?: readonly ChatStepsAction[] | undefined;
  /**
   * How many tool calls did not succeed (failed, refused or cancelled); told after the `actions`
   * once the run ended ("Edited a file, 1 step not done"). Defaults to `0`.
   */
  undoneCount?: number | undefined;
  /**
   * What kind of tool call runs now, while the run goes on: its kind's animated glyph replaces the
   * spinner, as on the call itself (UIC-CHAT-39.10). Without it, the spinner.
   */
  runningKind?: ChatToolCallKind | undefined;
  /** Unless false, `runningKind`'s (or `glyphKind`'s) animated glyph replaces the spinner. Defaults to `true`. */
  animatesGlyph?: boolean | undefined;
  /** Labels the run once it ended, in place of the summary of its `actions` ("Inspected"). */
  completeLabel?: string | undefined;
  /**
   * The kind whose glyph leads the line, in place of the first action's: while the run goes on,
   * its animated glyph, with no busy indicator after the label; once it ended, or where the glyph
   * cannot move (`animatesGlyph` false, reduced motion, a provider glyph, `edit`), its still glyph,
   * with the busy indicator after the label while the run goes on.
   */
  glyphKind?: ChatToolCallKind | undefined;
  /** The steps: consecutive reasoning and tool-call parts of one reply. */
  children?: ReactNode;
}

/** How many tool calls of one kind a run made; a kind with the count 0 is not told. */
export interface ChatStepsAction {
  kind: ChatToolCallKind;
  count: number;
}

const hooks = createHooks('chat-steps', ['trigger', 'glyph', 'label', 'spinner', 'panel']);

/** What the run did, a phrase for each kind of tool call, then how many calls did not succeed. */
function describeRun(
  { actions = [], undoneCount = 0 }: Pick<ChatStepsProps, 'actions' | 'undoneCount'>,
  strings: ChatActivityStrings,
): string[] {
  const phrases = actions
    .filter(({ count }) => count > 0)
    .map(({ kind, count }) => strings.chatStepsAction(kind, count));
  return undoneCount > 0 ? [...phrases, strings.chatStepsUndone(undoneCount)] : phrases;
}

/** The phrases with the first one capitalized in the provider's locale, since they start a sentence. */
function capitalizeFirst(phrases: readonly string[], locale: string): string[] {
  return phrases.map((phrase, index) =>
    index === 0 ? phrase.charAt(0).toLocaleUpperCase(locale) + phrase.slice(1) : phrase,
  );
}

/**
 * The consecutive reasoning and tool calls of one reply folded into one disclosure. While the run
 * goes on it is open (unless it does not expand automatically), labelled by its `title` or
 * "Working…"; once the run ends it collapses to one line summing up what it did ("Edited files,
 * ran a command") or its `completeLabel`, led by the glyph of its `glyphKind` or first kind of
 * call. The reader's own choice wins over both.
 */
export function ChatSteps(props: ChatStepsProps) {
  return <StepsDisclosure {...props} />;
}

export function StepsDisclosure({
  isRunning = false,
  title,
  durationMs,
  actions = [],
  undoneCount,
  runningKind,
  animatesGlyph = true,
  completeLabel,
  glyphKind,
  children,
  className,
  ...rest
}: ChatStepsProps & { isExpansionManaged?: boolean }) {
  const strings = useText(chatActivityStrings);
  const { locale } = useLocale();
  const label = isRunning
    ? title || strings.chatStepsRunning
    : completeLabel ||
      strings.chatStepsComplete(
        capitalizeFirst(describeRun({ actions, undoneCount }, strings), locale),
        toWholeSeconds(durationMs),
      );
  const leadKind = glyphKind ?? actions[0]?.kind;
  // A run without `glyphKind` keeps its still glyph.
  const animatedLead = useAnimatedKind(
    glyphKind,
    toolCallKindGlyphs[glyphKind ?? 'other'],
    animatesGlyph && isRunning,
  );
  return (
    <ActivityDisclosure
      {...rest}
      className={className}
      hooks={hooks}
      isActive={isRunning}
      showSpinner={!animatedLead}
      busyIndicator={
        runningKind ? (
          <RunningKindGlyph
            kind={runningKind}
            kindGlyph={toolCallKindGlyphs[runningKind]}
            animates={animatesGlyph}
            spinnerSize="sm"
            className={hooks.slotClass('spinner')}
          />
        ) : undefined
      }
      label={label}
      glyph={
        animatedLead ? (
          <AnimatedKindGlyph kind={animatedLead} className={hooks.slotClass('glyph')} />
        ) : leadKind ? (
          <StillKindGlyph
            kind={leadKind}
            kindGlyph={toolCallKindGlyphs[leadKind]}
            className={hooks.slotClass('glyph')}
          />
        ) : null
      }
      data={{ running: isRunning }}
    >
      {children}
    </ActivityDisclosure>
  );
}
