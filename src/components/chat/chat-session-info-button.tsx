'use client';

import { InfoGlyph } from '../../core/glyphs.js';
import { useClock, useText } from '../../core/provider.js';
import type { ChatSessionInfoStrings } from '../../core/strings/chat-session-info.js';
import { chatSessionInfoStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { DescriptionList, DescriptionRow } from '../description-list/description-list.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { type ChatSessionInfo, readWorkMs } from './chat-session-info.js';

interface ChatSessionInfoButtonProps {
  info: ChatSessionInfo;
}

/** Milliseconds as whole hours, minutes and seconds. */
function formatWorkTime(milliseconds: number, strings: ChatSessionInfoStrings) {
  const whole = Math.floor(Math.max(0, milliseconds) / 1000);
  return strings.chatSessionDuration(
    Math.floor(whole / 3600),
    Math.floor(whole / 60) % 60,
    whole % 60,
  );
}

/** Each text once, in the order it first stands. */
function distinct(texts: readonly (string | undefined)[]): string[] {
  return [...new Set(texts.filter((text): text is string => text !== undefined && text !== ''))];
}

/** The rows of the details, read at `now` so the work under way counts. */
function SessionDetails({ info, now }: { info: ChatSessionInfo; now: number }) {
  const strings = useText(chatSessionInfoStrings);
  const providers = distinct(info.models.map((entry) => entry.provider));
  const models = distinct(info.models.map((entry) => entry.model));
  const { input, reasoning, output } = info.tokens;
  return (
    <DescriptionList className={hooks.slotClass('session-info-list')}>
      <DescriptionRow
        label={strings.chatSessionProvider}
        value={providers.length > 0 ? providers : strings.chatSessionUnknown}
      />
      <DescriptionRow
        label={strings.chatSessionModel}
        value={models.length > 0 ? models : strings.chatSessionUnknown}
      />
      <DescriptionRow label={strings.chatSessionWorkTime}>
        {formatWorkTime(readWorkMs(info, now), strings)}
      </DescriptionRow>
      <DescriptionRow label={strings.chatSessionInputTokens} value={input} />
      <DescriptionRow label={strings.chatSessionThinkingTokens} value={reasoning} />
      <DescriptionRow label={strings.chatSessionOutputTokens} value={output} />
    </DescriptionList>
  );
}

/**
 * The composer's information button and the session's details it shows: the providers and models
 * that answered, the model's work time and the tokens it consumed (UIC-CHAT-3.17).
 */
export function ChatSessionInfoButton({ info }: ChatSessionInfoButtonProps) {
  const strings = useText(chatSessionInfoStrings);
  const { getNow } = useClock();
  return (
    <PopoverTrigger>
      <Button
        icon={InfoGlyph}
        label={strings.chatSessionInfo}
        size="sm"
        className={hooks.slotClass('session-info')}
      />
      <Popover
        title={strings.chatSessionInfo}
        placement="top end"
        className={hooks.slotClass('session-info-panel')}
      >
        <SessionDetails info={info} now={getNow().getTime()} />
      </Popover>
    </PopoverTrigger>
  );
}
