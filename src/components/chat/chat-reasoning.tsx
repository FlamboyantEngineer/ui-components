'use client';

import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatActivityStrings } from '../../core/strings/index.js';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { Markdown } from '../markdown/markdown.js';
import { ActivityDisclosure, type ActivityExpansionProps } from './activity-disclosure.js';
import {
  type ChatReasoningData,
  type ChatReasoningFormat,
  toWholeSeconds,
} from './chat-activity.js';

export interface ChatReasoningProps
  extends
    RefProps<HTMLDivElement>,
    Omit<BaseProps, 'id'>,
    ChatReasoningData,
    ActivityExpansionProps {
  /** How the text renders. Defaults to `markdown`. */
  format?: ChatReasoningFormat | undefined;
  /**
   * How images in the Markdown show: `link` (the default) loads nothing, each image a link to its
   * source; `show` loads them.
   */
  images?: MarkupImagePolicy | undefined;
  /** Makes each web address written as plain text a link of the same words (UIC-MARKDOWN-1.15). */
  webLinks?: boolean | undefined;
  /** Links of the host's own schemes kept in the text (UIC-MARKDOWN-1.16). */
  linkSchemes?: readonly string[] | undefined;
  /**
   * Shows a decorative busy indicator after the label while it streams. Off by default: the
   * label alone says it is busy, for a stylesheet to animate.
   */
  showSpinner?: boolean | undefined;
}

const hooks = createHooks('chat-reasoning', ['trigger', 'label', 'spinner', 'panel', 'text']);

/**
 * An assistant's reasoning as a disclosure. While it streams it is open (unless it does not expand
 * automatically), labelled by its `title` or "Thinking…" and busy, with the text coming in; once
 * complete it collapses, labelled with how long it took. The reader's own choice wins over both.
 */
export function ChatReasoning(props: ChatReasoningProps) {
  return <ReasoningDisclosure {...props} />;
}

export function ReasoningDisclosure({
  text,
  title,
  status,
  durationMs,
  format = 'markdown',
  images = 'link',
  webLinks = false,
  linkSchemes,
  showSpinner = false,
  className,
  ...rest
}: ChatReasoningProps & { isExpansionManaged?: boolean }) {
  const strings = useText(chatActivityStrings);
  const isStreaming = status === 'streaming';
  const label = isStreaming
    ? title || strings.chatReasoningStreaming
    : strings.chatReasoningComplete(toWholeSeconds(durationMs));
  return (
    <ActivityDisclosure
      {...rest}
      className={className}
      hooks={hooks}
      isActive={isStreaming}
      showSpinner={showSpinner}
      isPanelBusy={isStreaming}
      label={label}
      data={{ status, format }}
    >
      {format === 'markdown' ? (
        <Markdown
          source={text}
          images={images}
          webLinks={webLinks}
          linkSchemes={linkSchemes}
          isStreaming={isStreaming}
          className={hooks.slotClass('text')}
        />
      ) : (
        <div {...hooks.slot('text')}>{text}</div>
      )}
    </ActivityDisclosure>
  );
}
