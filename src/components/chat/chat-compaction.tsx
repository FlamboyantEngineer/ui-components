'use client';

import { CompactionGlyph } from '../../core/drawn-glyphs.js';
import { type GlyphComponent, StopGlyph, WarningGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import type { ChatActivityStrings } from '../../core/strings/chat-activity.js';
import { chatActivityStrings } from '../../core/strings/index.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { readCompactionStatus } from './chat-known-values.js';
import type { ChatCompactionData, ChatCompactionStatus } from './chat-part.js';

export interface ChatCompactionProps
  extends RefProps<HTMLDivElement>, BaseProps, ChatCompactionData {}

const hooks = createHooks('chat-compaction', ['glyph', 'spinner', 'text']);

/** The glyph of each settled status; a running compaction shows a spinner instead. */
const statusGlyphs: Readonly<Record<Exclude<ChatCompactionStatus, 'running'>, GlyphComponent>> = {
  complete: CompactionGlyph,
  stopped: StopGlyph,
  failed: WarningGlyph,
};

/** The words of a compaction: what runs, or what came of it, with its tokens once both are known. */
function readWords(
  strings: ChatActivityStrings,
  { status, tokensBefore, tokensAfter }: ChatCompactionData,
): string {
  switch (status) {
    case 'running':
      return strings.chatCompacting;
    case 'complete':
      return tokensBefore === undefined || tokensAfter === undefined
        ? strings.chatCompacted
        : strings.chatCompactedTokens(tokensBefore, tokensAfter);
    case 'stopped':
      return strings.chatCompactionStopped;
    case 'failed':
      return strings.chatCompactionFailed;
  }
}

/**
 * The mark of the place where the conversation so far was condensed, because it had outgrown what
 * the model reads at once: a line across the chat around an icon and words. While it runs, a busy
 * indicator and "Compacting the conversation…"; then what came of it, with the tokens before and
 * after when both are known. It is a polite status, busy while it runs.
 */
export function ChatCompaction({
  status: given,
  tokensBefore,
  tokensAfter,
  className,
  ...rest
}: ChatCompactionProps) {
  const strings = useText(chatActivityStrings);
  const status = readCompactionStatus(given);
  const isRunning = status === 'running';
  return (
    <div
      {...rest}
      {...hooks.root({ className, props: rest, data: { status } })}
      role="status"
      aria-busy={isRunning || undefined}
    >
      {isRunning ? (
        <Spinner size="sm" className={hooks.slotClass('spinner')} />
      ) : (
        <Glyph icon={statusGlyphs[status]} className={hooks.slotClass('glyph')} />
      )}
      <span {...hooks.slot('text')}>
        <span>{readWords(strings, { status, tokensBefore, tokensAfter })}</span>
      </span>
    </div>
  );
}
