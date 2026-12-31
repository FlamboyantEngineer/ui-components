'use client';

// The menu of what a voice session uses: provider, model, voice, devices, sharing, settings and
// what it used so far (UIC-CHAT-VOICE-3.7).

import { AdjustmentsGlyph, SettingsGlyph } from '../../core/glyphs.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { ChatVoiceStrings } from '../../core/strings/chat-voice.js';
import { chatVoiceStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import {
  Menu,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuTrigger,
  SubmenuTrigger,
} from '../menu/menu.js';
import { menuHooks } from './chat-voice-hooks.js';
import {
  type ChatVoiceChoices,
  type ChatVoiceRequest,
  type ChatVoiceSupport,
  type ChatVoiceView,
  currentChoice,
  disabledReason,
  isVoiceActive,
} from './chat-voice-model.js';
import { voiceUsageDetails } from './chat-voice-words.js';

/** A list of the menu: its name, what there is, why it cannot be chosen, and what choosing asks. */
interface VoiceChoice {
  key: string;
  label: string;
  choices: ChatVoiceChoices | undefined;
  support: ChatVoiceSupport | undefined;
  restarts: boolean;
  request: (id: string) => ChatVoiceRequest;
}

function listChoices(voice: ChatVoiceView, strings: ChatVoiceStrings): VoiceChoice[] {
  const { setup } = voice;
  const offered = setup.capabilities ?? {};
  const restarts = isVoiceActive(voice.status.state);
  const choices: VoiceChoice[] = [
    {
      key: 'provider',
      label: strings.chatVoiceProvider,
      choices: setup.providers,
      support: 'available',
      restarts,
      request: (id) => ({ type: 'select-provider', id }),
    },
    {
      key: 'model',
      label: strings.chatVoiceModel,
      choices: setup.models,
      support: 'available',
      restarts,
      request: (id) => ({ type: 'select-model', id }),
    },
    {
      key: 'voice',
      label: strings.chatVoiceVoice,
      choices: setup.voices,
      support: 'available',
      restarts,
      request: (id) => ({ type: 'select-voice', id }),
    },
    {
      key: 'input',
      label: strings.chatVoiceMicrophone,
      choices: setup.inputs,
      support: offered.inputDevices,
      restarts: false,
      request: (id) => ({ type: 'select-input', id }),
    },
    {
      key: 'output',
      label: strings.chatVoiceSpeaker,
      choices: setup.outputs,
      support: offered.outputDevices,
      restarts: false,
      request: (id) => ({ type: 'select-output', id }),
    },
  ];
  return choices.filter(
    ({ support, choices: list }) =>
      disabledReason(support) !== undefined ||
      (support === 'available' && (list?.options.length ?? 0) > 0),
  );
}

/** What can be turned on and off, with whether it is on. */
interface VoiceShare {
  key: string;
  label: string;
  support: ChatVoiceSupport | undefined;
  isOn: boolean;
  request: ChatVoiceRequest;
}

function listShares(voice: ChatVoiceView, strings: ChatVoiceStrings): VoiceShare[] {
  const offered = voice.setup.capabilities ?? {};
  const { isCameraShared, isScreenShared } = voice.status;
  const shares: VoiceShare[] = [
    {
      key: 'camera',
      label: strings.chatVoiceCamera,
      support: offered.camera,
      isOn: isCameraShared,
      request: { type: 'camera', isShared: !isCameraShared },
    },
    {
      key: 'screen',
      label: strings.chatVoiceScreen,
      support: offered.screenShare,
      isOn: isScreenShared,
      request: { type: 'screen-share', isShared: !isScreenShared },
    },
  ];
  return shares.filter(({ support }) => support !== undefined);
}

/** A list's submenu, or its disabled row with the reason when the host cannot change it now. */
function ChoiceItem({
  choice,
  strings,
  onRequest,
}: {
  choice: VoiceChoice;
  strings: ChatVoiceStrings;
  onRequest: (request: ChatVoiceRequest) => void;
}) {
  const reason = disabledReason(choice.support);
  if (reason !== undefined)
    return (
      <MenuItem id={choice.key} description={reason} isDisabled focusableWhenDisabled>
        {choice.label}
      </MenuItem>
    );
  const current = currentChoice(choice.choices);
  const choose = (key: Key) => {
    const option = choice.choices?.options.find(({ id }) => id === String(key));
    if (!option || option.disabledReason !== undefined || option.id === current?.id) return;
    onRequest(choice.request(option.id));
  };
  return (
    <SubmenuTrigger>
      <MenuItem id={choice.key} textValue={choice.label} description={current?.label}>
        {choice.label}
      </MenuItem>
      <MenuPopover>
        <Menu className={menuHooks.slotClass('submenu')} onAction={choose} shouldCloseOnSelect>
          <MenuSection
            id="options"
            aria-label={choice.label}
            description={choice.restarts ? strings.chatVoiceRestarts : undefined}
            selectionMode="single"
            selectedKeys={current ? [current.id] : []}
          >
            {(choice.choices?.options ?? []).map((option) => (
              <MenuItem
                key={option.id}
                id={option.id}
                textValue={option.label}
                description={option.disabledReason}
                isDisabled={option.disabledReason !== undefined}
                focusableWhenDisabled
              >
                {option.label}
              </MenuItem>
            ))}
          </MenuSection>
        </Menu>
      </MenuPopover>
    </SubmenuTrigger>
  );
}

export interface ChatVoiceMenuProps extends RefProps<HTMLButtonElement>, BaseProps {
  voice: ChatVoiceView;
  /** Refuses to open, the button staying focusable. */
  isDisabled?: boolean | undefined;
}

/** Whether the menu has anything to show. */
function hasMenu(voice: ChatVoiceView, strings: ChatVoiceStrings): boolean {
  return (
    listChoices(voice, strings).length > 0 ||
    listShares(voice, strings).length > 0 ||
    voice.setup.capabilities?.settings !== undefined ||
    voice.setup.privacyNote !== undefined ||
    voiceUsageDetails(voice.status.metrics, strings).length > 0
  );
}

/** The sharing rows and the settings, each disabled with its reason. */
function ExtraItems({ voice, strings }: { voice: ChatVoiceView; strings: ChatVoiceStrings }) {
  const isOpen = isVoiceActive(voice.status.state);
  const settings = voice.setup.capabilities?.settings;
  const shares = listShares(voice, strings);
  if (shares.length === 0 && settings === undefined) return null;
  return (
    <MenuSection id="extras" aria-label={strings.chatVoiceOptions}>
      {shares.map((share) => {
        const why =
          disabledReason(share.support) ?? (isOpen ? undefined : strings.chatVoiceNotConnected);
        return (
          <MenuItem
            key={share.key}
            id={share.key}
            isSelected={share.isOn}
            description={why}
            isDisabled={why !== undefined}
            focusableWhenDisabled
          >
            {share.label}
          </MenuItem>
        );
      })}
      {settings === undefined ? null : (
        <MenuItem
          id="settings"
          icon={SettingsGlyph}
          description={disabledReason(settings)}
          isDisabled={disabledReason(settings) !== undefined}
          focusableWhenDisabled
        >
          {strings.chatVoiceSettings}
        </MenuItem>
      )}
    </MenuSection>
  );
}

/** What the session used and the privacy note: text that takes no focus. */
function NoteSections({ voice, strings }: { voice: ChatVoiceView; strings: ChatVoiceStrings }) {
  const usage = voiceUsageDetails(voice.status.metrics, strings);
  const note = voice.setup.privacyNote;
  return (
    <>
      {usage.length === 0 ? null : (
        <MenuSection
          id="usage"
          title={strings.chatVoiceUsage}
          description={usage.flatMap((line, index) =>
            index === 0 ? [line] : [<br key={index} />, line],
          )}
        >
          {[]}
        </MenuSection>
      )}
      {note === undefined ? null : (
        <MenuSection id="privacy" aria-label={note} description={note}>
          {[]}
        </MenuSection>
      )}
    </>
  );
}

/**
 * An icon button that opens the menu of what the host offers for voice: a submenu for each list
 * with an option in it (provider, model, voice, microphone, speaker), then the camera, the screen,
 * the settings, what the session used and the privacy note (UIC-CHAT-VOICE-3.7). Without anything
 * to offer it renders nothing. Choosing the current option reports nothing; a choice shows once
 * the view holds it.
 */
export function ChatVoiceMenu(props: ChatVoiceMenuProps) {
  const { voice, isDisabled = false, className, id, ref } = props;
  const strings = useText(chatVoiceStrings);
  if (!hasMenu(voice, strings)) return null;
  const choices = listChoices(voice, strings);
  const act = (key: Key) => {
    if (key === 'settings') {
      if (isSupportedNow(voice.setup.capabilities?.settings))
        voice.onRequest({ type: 'open-settings' });
      return;
    }
    const share = listShares(voice, strings).find((entry) => entry.key === key);
    if (share && isSupportedNow(share.support) && isVoiceActive(voice.status.state))
      voice.onRequest(share.request);
  };
  return (
    <MenuTrigger isDisabled={isDisabled}>
      <Button
        {...menuHooks.root({ className, props })}
        ref={ref}
        id={id}
        variant="ghost"
        size="sm"
        icon={AdjustmentsGlyph}
        label={strings.chatVoiceOptions}
        isDisabled={isDisabled}
        focusableWhenDisabled
      />
      <MenuPopover placement="top end">
        <Menu className={menuHooks.slotClass('menu')} onAction={act}>
          {choices.length === 0 ? null : (
            <MenuSection id="choices" aria-label={strings.chatVoiceOptions}>
              {choices.map((choice) => (
                <ChoiceItem
                  key={choice.key}
                  choice={choice}
                  strings={strings}
                  onRequest={voice.onRequest}
                />
              ))}
            </MenuSection>
          )}
          <ExtraItems voice={voice} strings={strings} />
          <NoteSections voice={voice} strings={strings} />
        </Menu>
      </MenuPopover>
    </MenuTrigger>
  );
}

function isSupportedNow(support: ChatVoiceSupport | undefined): boolean {
  return support === 'available';
}
