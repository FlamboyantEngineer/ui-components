'use client';

import { type ReactNode, type RefObject, useMemo, useState } from 'react';
import { InfoGlyph } from '../../core/glyphs.js';
import { useClock, useText } from '../../core/provider.js';
import type { ChatSessionInfoStrings } from '../../core/strings/chat-session-info.js';
import { chatSessionInfoStrings } from '../../core/strings/index.js';
import { DescriptionList, DescriptionRow } from '../description-list/description-list.js';
import type { MessageComposerMenuSection } from '../message-composer/message-composer.js';
import { Popover } from '../popover/popover.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { type ChatSessionInfo, readWorkMs } from './chat-session-info.js';

const noSections: readonly MessageComposerMenuSection[] = [];

/** The session's section of the "+" menu, and the details it opened, drawn where the composer is. */
interface SessionInfoMenu {
  sections: readonly MessageComposerMenuSection[];
  panel: ReactNode;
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
 * The session's item in the composer's "+" menu and the details it opens above the composer: the
 * providers and models that answered, the model's work time and the tokens it consumed
 * (UIC-CHAT-3.17). Without `info` there is neither.
 */
export function useSessionInfoMenu(
  info: ChatSessionInfo | undefined,
  anchorRef: RefObject<HTMLElement | null>,
): SessionInfoMenu {
  const strings = useText(chatSessionInfoStrings);
  const { getNow } = useClock();
  const [openedAt, setOpenedAt] = useState<number | undefined>(undefined);
  const hasInfo = info !== undefined;
  const sections = useMemo(
    (): readonly MessageComposerMenuSection[] =>
      hasInfo
        ? [
            {
              id: 'chat-session',
              title: strings.chatSessionSection,
              items: [
                {
                  id: 'chat-session-info',
                  label: strings.chatSessionInfo,
                  icon: InfoGlyph,
                  onAction: () => setOpenedAt(getNow().getTime()),
                },
              ],
            },
          ]
        : noSections,
    [hasInfo, strings, getNow],
  );
  const panel =
    info && openedAt !== undefined ? (
      <Popover
        isOpen
        onOpenChange={(isOpen) => {
          if (!isOpen) setOpenedAt(undefined);
        }}
        triggerRef={anchorRef}
        title={strings.chatSessionInfo}
        placement="top start"
        className={hooks.slotClass('session-info-panel')}
      >
        <SessionDetails info={info} now={openedAt} />
      </Popover>
    ) : null;
  return { sections, panel };
}
