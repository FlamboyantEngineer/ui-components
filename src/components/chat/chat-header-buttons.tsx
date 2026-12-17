'use client';

import { useMemo } from 'react';
import { ChatBubbleLeftPlusGlyph } from '../../core/drawn-glyphs.js';
import { HistoryGlyph, SettingsGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { chatWidgetStrings } from '../../core/strings/index.js';
import { useLatest } from '../../utils/use-latest.js';
import { Button } from '../button/button.js';
import type { MessageComposerCommand } from '../message-composer/rich/rich-message-composer.js';
import type { ChatProps } from './chat.js';
import { chatHooks as hooks } from './chat-hooks.js';

type HeaderButtonProps = Pick<ChatProps, 'onOpenSettings' | 'onOpenHistory' | 'onNewChat'>;

/**
 * The header's own icon buttons after the search, each shown only with its callback: AI settings,
 * the conversation history and New chat, so New chat ends the row.
 */
export function ChatHeaderButtons({ onOpenSettings, onOpenHistory, onNewChat }: HeaderButtonProps) {
  const strings = useText(chatWidgetStrings);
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
    onPress ? (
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
const settingsCommandId = 'settings';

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
    const isTaken = commands?.some((command) => command.label === settingsCommandId);
    if (!hasSettings || isTaken) return commands;
    const settings: MessageComposerCommand = {
      id: settingsCommandId,
      label: settingsCommandId,
      description: strings.chatSettingsCommand,
      onRun: () => latest.current?.(),
    };
    return [...(commands ?? []), settings];
  }, [commands, hasSettings, latest, strings]);
}
