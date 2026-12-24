'use client';

import { type RefObject, useMemo } from 'react';
import { ChatBubbleLeftPlusGlyph } from '../../core/drawn-glyphs.js';
import { HistoryGlyph, SettingsGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { chatWidgetStrings } from '../../core/strings/index.js';
import { useLatest } from '../../utils/use-latest.js';
import { Button } from '../button/button.js';
import type { MessageComposerCommand } from '../message-composer/rich/rich-message-composer.js';
import type { ChatProps } from './chat.js';
import { ChatHistoryMenu } from './chat-history-menu.js';
import { chatHooks as hooks } from './chat-hooks.js';

/** What the header's own buttons read. */
export type HeaderButtonOptions = Pick<
  ChatProps,
  | 'onOpenSettings'
  | 'onOpenHistory'
  | 'onNewChat'
  | 'historyMenu'
  | 'onHistorySelect'
  | 'conversationId'
  | 'getNow'
>;

type HeaderButtonProps = HeaderButtonOptions & {
  /** The header, which the history menu aligns with. */
  headerRef: RefObject<HTMLDivElement | null>;
};

/**
 * The header's own icon buttons after the search, each shown only with its callback: AI settings,
 * the conversation history and New chat, so New chat ends the row. With `historyMenu` the history
 * button opens the built-in menu of recent conversations instead.
 */
export function ChatHeaderButtons({
  onOpenSettings,
  onOpenHistory,
  onNewChat,
  historyMenu,
  onHistorySelect,
  conversationId,
  getNow,
  headerRef,
}: HeaderButtonProps) {
  const strings = useText(chatWidgetStrings);
  const historyButton = historyMenu ? (
    <ChatHistoryMenu
      key="history"
      conversations={historyMenu}
      currentId={conversationId}
      getNow={getNow}
      anchorRef={headerRef}
      onOpen={onOpenHistory}
      onSelect={onHistorySelect}
    />
  ) : null;
  const buttons = [
    {
      slot: 'settings',
      glyph: SettingsGlyph,
      label: strings.chatSettings,
      onPress: onOpenSettings,
    },
    { slot: 'history', glyph: HistoryGlyph, label: strings.chatHistory, onPress: onOpenHistory },
    {
      slot: 'new-chat',
      glyph: ChatBubbleLeftPlusGlyph,
      label: strings.chatNew,
      onPress: onNewChat,
    },
  ] as const;
  return buttons.map(({ slot, glyph, label, onPress }) =>
    slot === 'history' && historyButton ? (
      historyButton
    ) : onPress ? (
      <Button
        key={slot}
        icon={glyph}
        label={label}
        size="sm"
        className={hooks.slotClass(slot)}
        onPress={() => onPress()}
      />
    ) : null,
  );
}

/** The built-in command's name, typed after `/`. */
const settingsCommandLabel = 'settings';
/** Its id, prefixed so a host's own command never has it. */
const settingsCommandId = 'ui-chat:settings';

/**
 * The composer's commands with `/settings` appended while the chat offers AI settings, which runs
 * the same `onOpenSettings` as the header button; a host command of that name keeps its place.
 */
export function useChatCommands(
  commands: readonly MessageComposerCommand[] | undefined,
  onOpenSettings: (() => void) | undefined,
): readonly MessageComposerCommand[] | undefined {
  const strings = useText(chatWidgetStrings);
  const latest = useLatest(onOpenSettings);
  const hasSettings = onOpenSettings !== undefined;
  return useMemo(() => {
    const isTaken = commands?.some((command) => command.label === settingsCommandLabel);
    if (!hasSettings || isTaken) return commands;
    const settings: MessageComposerCommand = {
      id: settingsCommandId,
      label: settingsCommandLabel,
      description: strings.chatSettingsCommand,
      onRun: () => latest.current?.(),
    };
    return [...(commands ?? []), settings];
  }, [commands, hasSettings, latest, strings]);
}
