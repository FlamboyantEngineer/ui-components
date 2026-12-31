'use client';

// The composer's Start voice button, after the options menu while no session runs
// (UIC-CHAT-VOICE-3.2).

import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatVoiceStrings } from '../../core/strings/index.js';
import { MicrophoneGlyph } from '../../core/view-glyphs.js';
import { Button } from '../button/button.js';
import { startHooks } from './chat-voice-hooks.js';
import { ChatVoiceMenu } from './chat-voice-menu.js';
import { type ChatVoiceView, isVoiceActive } from './chat-voice-model.js';

export interface ChatVoiceStartProps extends RefProps<HTMLButtonElement>, BaseProps {
  voice: ChatVoiceView;
  /** Whether it can be used. */
  isDisabled?: boolean | undefined;
}

/**
 * "Start voice", with the microphone's glyph, after the options menu while no session runs
 * (UIC-CHAT-VOICE-3.2). While a session runs it stays, pressed and disabled, so the focus and the
 * row keep their place; while voice is unavailable it is disabled and its tooltip says why.
 */
export function ChatVoiceStart(props: ChatVoiceStartProps) {
  const { voice, isDisabled = false, className, id, ref } = props;
  const strings = useText(chatVoiceStrings);
  const { state } = voice.status;
  const isActive = isVoiceActive(state);
  const isOn = isActive && state !== 'ending';
  const why = isOn ? strings.chatVoiceIsOn : voice.setup.unavailable;
  return (
    <>
      {isActive ? null : <ChatVoiceMenu voice={voice} isDisabled={isDisabled} />}
      <Button
        {...startHooks.root({ className, props, data: { on: isOn } })}
        ref={ref}
        id={id}
        variant="ghost"
        size="sm"
        icon={MicrophoneGlyph}
        label={strings.chatVoiceStart}
        isSelected={isOn}
        tooltip={why}
        isDisabled={isDisabled || why !== undefined}
        focusableWhenDisabled={!isDisabled}
        onPress={() => voice.onRequest({ type: 'start' })}
      />
    </>
  );
}
