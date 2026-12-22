'use client';

import { useCallback, useMemo } from 'react';
import { useStorage, useText } from '../../core/provider.js';
import { chatWidgetStrings } from '../../core/strings/index.js';
import { useStoredState } from '../../core/use-stored-state.js';
import { booleanCodec } from '../../utils/json-codec.js';
import { useLatest } from '../../utils/use-latest.js';
import type {
  MessageComposerMenuSection,
  MessageComposerShortcuts,
} from '../message-composer/message-composer.js';
import type { MessageComposerCommand } from '../message-composer/rich/rich-message-composer.js';

/** The reader's sending options: steering during a reply, and sending with Ctrl+Enter. */
export interface ChatSendOptionsProps {
  /**
   * Offers the reader's sending options in the composer's "+" menu: Steer automatically and Send
   * with Ctrl+Enter, both always shown. Off by default; the options apply whether or not they are
   * offered.
   */
  showSendOptions?: boolean | undefined;
  /**
   * Lists the chat's `commands` in a Commands section of the composer's "+" menu; choosing one
   * inserts its pill, as typing `/` and picking it does. Off by default.
   */
  showCommandMenu?: boolean | undefined;
  /** Sends a message written during a reply at once through `onSendNow`, instead of queuing it (controlled). */
  steersWhilePending?: boolean | undefined;
  /** Whether the chat steers during a reply at first, while the reader has not chosen (uncontrolled). Defaults to `false`. */
  defaultSteersWhilePending?: boolean | undefined;
  /** Called when the reader turns steering during a reply on or off. */
  onSteersWhilePendingChange?: ((steers: boolean) => void) | undefined;
  /** Sends with Ctrl+Enter (Command+Enter on macOS) only, Enter breaking the line (controlled). */
  sendsWithModifier?: boolean | undefined;
  /** Whether the chat sends with Ctrl+Enter only at first, while the reader has not chosen (uncontrolled). Defaults to `false`. */
  defaultSendsWithModifier?: boolean | undefined;
  /** Called when the reader turns sending with Ctrl+Enter on or off. */
  onSendsWithModifierChange?: ((sendsWithModifier: boolean) => void) | undefined;
}

interface ChatSendOptionsInput extends ChatSendOptionsProps {
  shortcuts?: MessageComposerShortcuts | undefined;
  commands?: readonly MessageComposerCommand[] | undefined;
  onSendNow?: unknown;
  onQueueChange?: unknown;
}

interface OptionInput {
  /** Where the reader's choice is stored. */
  key: string;
  value: boolean | undefined;
  defaultValue: boolean | undefined;
  onChange: ((value: boolean) => void) | undefined;
}

/**
 * The reader's choice of one option: the host's when controlled, else the one stored, which every
 * chat on the page follows since they share its key.
 */
function useOption({
  key,
  value,
  defaultValue,
  onChange,
}: OptionInput): [boolean, (value: boolean) => void] {
  const [own, setOwn] = useStoredState(key, defaultValue ?? false, {
    adapter: useStorage(),
    codec: booleanCodec,
    isShared: true,
  });
  const latest = useLatest({ value, onChange });
  const set = useCallback(
    (next: boolean) => {
      if (latest.current.value === undefined) setOwn(next);
      latest.current.onChange?.(next);
    },
    [latest, setOwn],
  );
  return [value ?? own, set];
}

/** The chord that sends while the reader sends with a modifier, during a reply too. */
const modifierSend = 'Ctrl+Enter';

/** The Commands section of the "+" menu: each command runs, or inserts its pill. */
function toCommandSection(
  commands: readonly MessageComposerCommand[],
  title: string,
): MessageComposerMenuSection {
  return {
    id: 'chat-commands',
    title,
    items: commands.map((command) => ({
      id: `chat-command-${command.id}`,
      label: `/${command.label}`,
      description: command.description,
      onAction: (composer) => {
        if (command.onRun) command.onRun();
        else composer.insertPill({ kind: 'command', id: command.id, label: command.label });
      },
    })),
  };
}

/**
 * The reader's sending options, each the host's when controlled, else stored through the provider's
 * storage adapter: whether a message written during a reply steers, the composer's chords, and the
 * "+" menu sections: the chat's commands while `showCommandMenu` holds, and the sending options
 * while `showSendOptions` holds.
 */
export function useChatSendOptions(input: ChatSendOptionsInput) {
  const strings = useText(chatWidgetStrings);
  const canSteer = Boolean(input.onSendNow && input.onQueueChange);
  const [steers, setSteers] = useOption({
    key: 'chat-steers-while-pending',
    value: input.steersWhilePending,
    defaultValue: input.defaultSteersWhilePending,
    onChange: input.onSteersWhilePendingChange,
  });
  const [withModifier, setWithModifier] = useOption({
    key: 'chat-sends-with-modifier',
    value: input.sendsWithModifier,
    defaultValue: input.defaultSendsWithModifier,
    onChange: input.onSendsWithModifierChange,
  });
  const { shortcuts, showSendOptions, showCommandMenu, commands } = input;
  const composerShortcuts = useMemo(
    () => (withModifier ? { ...shortcuts, send: modifierSend, queue: modifierSend } : shortcuts),
    [shortcuts, withModifier],
  );
  const commandSections = useMemo(
    (): readonly MessageComposerMenuSection[] =>
      showCommandMenu && commands?.length ? [toCommandSection(commands, strings.chatCommands)] : [],
    [showCommandMenu, commands, strings],
  );
  const sendSections = useMemo((): readonly MessageComposerMenuSection[] => {
    if (!showSendOptions) return [];
    const steerItem = {
      id: 'chat-steer-while-pending',
      label: strings.chatSteerWhilePending,
      description: strings.chatSteerWhilePendingNote,
      isSelected: steers,
      onSelectedChange: setSteers,
    };
    const modifierItem = {
      id: 'chat-send-with-modifier',
      label: strings.chatSendWith,
      shortcut: modifierSend,
      isSelected: withModifier,
      onSelectedChange: setWithModifier,
    };
    return [
      { id: 'chat-send-options', title: strings.chatSendOptions, items: [steerItem, modifierItem] },
    ];
  }, [showSendOptions, steers, withModifier, setSteers, setWithModifier, strings]);
  const menuSections = useMemo(
    () => [...commandSections, ...sendSections],
    [commandSections, sendSections],
  );
  return { steers: canSteer && steers, shortcuts: composerShortcuts, menuSections };
}
