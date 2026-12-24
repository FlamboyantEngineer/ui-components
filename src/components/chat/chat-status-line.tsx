'use client';

import type { ReactNode } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatMessageStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { ActivityAnnouncer } from './activity-announcer.js';

/** The assistant is `thinking` (or acting), or `writing` its answer. */
export type ChatStatusLineActivity = 'thinking' | 'writing';

export interface ChatStatusLineProps extends RefProps<HTMLDivElement>, BaseProps {
  /** What the assistant is doing now, such as "Searching trains…". Defaults to "Thinking…". */
  text?: string | undefined;
  /**
   * Omitted draws no indicator while thinking (the text alone, for a stylesheet to animate) and the
   * busy indicator while writing; `true` shows the busy indicator; `null` hides it; a node replaces it.
   */
  icon?: ReactNode;
  /** `writing` shows the indicator alone, without text or announcement. Defaults to `thinking`. */
  activity?: ChatStatusLineActivity | undefined;
  /** The assistant is working; without it the line is gone. Defaults to `true`. */
  isRunning?: boolean | undefined;
}

const hooks = createHooks('chat-status-line', ['spinner', 'icon', 'text']);

/**
 * One line saying what an assistant is doing while it works ("Thinking…" unless told otherwise),
 * with the caller's icon or, on request, a decorative busy indicator; while it writes, the
 * indicator alone. Its
 * text is announced politely as it changes, at most once every two seconds; the visible text stays
 * out of the accessibility tree so the reader hears it once. The line is gone once the work ends.
 */
export function ChatStatusLine({
  text,
  icon,
  activity = 'thinking',
  isRunning = true,
  className,
  ...rest
}: ChatStatusLineProps) {
  const strings = useText(chatMessageStrings);
  if (!isRunning) return null;
  const label = activity === 'writing' ? '' : text || strings.chatThinking;
  return (
    <div {...rest} {...hooks.root({ className, props: rest, data: { activity } })}>
      {icon === true || (icon === undefined && activity === 'writing') ? (
        <Spinner size="sm" className={hooks.slotClass('spinner')} />
      ) : isEmptyNode(icon) ? null : (
        <span {...hooks.slot('icon')} aria-hidden="true">
          {icon}
        </span>
      )}
      {label ? (
        <span {...hooks.slot('text')} aria-hidden="true">
          <span>{label}</span>
        </span>
      ) : null}
      <ActivityAnnouncer message={label} />
    </div>
  );
}
