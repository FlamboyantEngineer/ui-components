'use client';

import type { ReactNode } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { chatActivityStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { ActivityDisclosure, type ActivityExpansionProps } from './activity-disclosure.js';
import { toWholeSeconds } from './chat-activity.js';
import { type ChatToolCallKind, toolCallKindGlyphs } from './chat-tool-call.js';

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
  /** The steps: consecutive reasoning and tool-call parts of one reply. */
  children?: ReactNode;
}

/** How many tool calls of one kind a run made. */
export interface ChatStepsAction {
  kind: ChatToolCallKind;
  count: number;
}

const hooks = createHooks('chat-steps', ['trigger', 'glyph', 'label', 'spinner', 'panel']);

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
 * ran a command"), led by the glyph of its first kind of call. The reader's own choice wins over both.
 */
export function ChatSteps(props: ChatStepsProps) {
  return <StepsDisclosure {...props} />;
}

export function StepsDisclosure({
  isRunning = false,
  title,
  durationMs,
  actions = [],
  children,
  className,
  ...rest
}: ChatStepsProps & { isExpansionManaged?: boolean }) {
  const strings = useText(chatActivityStrings);
  const { locale } = useLocale();
  const label = isRunning
    ? title || strings.chatStepsRunning
    : strings.chatStepsComplete(
        capitalizeFirst(
          actions.map(({ kind, count }) => strings.chatStepsAction(kind, count)),
          locale,
        ),
        toWholeSeconds(durationMs),
      );
  const [first] = actions;
  return (
    <ActivityDisclosure
      {...rest}
      className={className}
      hooks={hooks}
      isActive={isRunning}
      label={label}
      glyph={
        first ? (
          <Glyph icon={toolCallKindGlyphs[first.kind]} className={hooks.slotClass('glyph')} />
        ) : null
      }
      data={{ running: isRunning }}
    >
      {children}
    </ActivityDisclosure>
  );
}
