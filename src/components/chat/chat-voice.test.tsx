import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { article, assistantPeople, message, renderChat } from '../../../test/chat-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { useText } from '../../core/provider.js';
import { chatVoiceStrings } from '../../core/strings/index.js';
import { ChatVoiceBar as RootVoiceBar } from '../../index.js';
import { ChatVoiceBar } from './chat-voice-bar.js';
import { ChatVoiceMenu } from './chat-voice-menu.js';
import { ChatVoiceMeter, ChatVoiceTurns, toMeterLevel } from './chat-voice-meter.js';
import {
  type ChatVoiceRequest,
  type ChatVoiceSetup,
  type ChatVoiceStatus,
  type ChatVoiceView,
  idleVoiceStatus,
} from './chat-voice-model.js';
import { ChatVoiceStart } from './chat-voice-start.js';
import {
  voiceAnnouncement,
  voiceHeadline,
  voiceUsageDetails,
  voiceUsageLine,
} from './chat-voice-words.js';
import { ChatVoiceStart as EntryVoiceStart, isVoiceActive, isVoiceTalking } from './voice.js';

installEditorDom();

const strings = renderHook(() => useText(chatVoiceStrings)).result.current;

const setup: ChatVoiceSetup = {
  capabilities: {
    microphoneMute: 'available',
    speakerMute: 'available',
    interruption: 'available',
    inputActivity: 'available',
    outputActivity: 'available',
    camera: { disabledReason: 'No camera on this device' },
    settings: 'available',
  },
  providers: {
    options: [
      { id: 'north', label: 'North Voice' },
      { id: 'south', label: 'South Voice' },
    ],
    selected: 'north',
  },
  voices: {
    options: [
      { id: 'calm', label: 'Calm' },
      { id: 'bright', label: 'Bright', disabledReason: 'Needs a newer model' },
    ],
    selected: 'calm',
  },
  privacyNote: 'Audio is sent to the provider while voice is on.',
};

const live: ChatVoiceStatus = {
  ...idleVoiceStatus,
  state: 'live',
  microphone: 'capturing',
  inputLevel: 0.4,
  outputLevel: 0.2,
};

function viewOf(status: Partial<ChatVoiceStatus> = {}, more: Partial<ChatVoiceView> = {}) {
  return {
    setup,
    status: { ...live, ...status },
    turns: [],
    ...more,
    onRequest: vi.fn<(request: ChatVoiceRequest) => void>(),
  } satisfies ChatVoiceView;
}

describe('Chat voice words', () => {
  it('UIC-CHAT-VOICE-3.4 says only the usage that is known, calling a cost an estimate', () => {
    expect(voiceUsageLine({}, strings)).toBeUndefined();
    const metrics = {
      activeSeconds: 3725.9,
      standbySeconds: 5,
      inputAudioTokens: 12_000,
      cost: { amount: 0.0123, currency: 'USD', note: 'At the listed rates' },
    };
    expect(voiceUsageLine(metrics, strings)).toBe(
      '1:02:05 active · 0:05 standby · Estimate 0.0123 USD',
    );
    expect(voiceUsageDetails(metrics, strings)).toEqual([
      '1:02:05 active',
      '0:05 standby',
      'Audio tokens: 12,000 in',
      'Estimate 0.0123 USD',
      'At the listed rates',
    ]);
    expect(voiceUsageLine({ cost: { amount: 1.5, currency: 'EUR' } }, strings)).toBe(
      'Estimate 1.50 EUR',
    );
  });

  it('UIC-CHAT-VOICE-3.6 leaves who speaks out of what is read', () => {
    const status: ChatVoiceStatus = { ...live };
    const quiet = voiceAnnouncement(status, strings);
    const speaking = {
      ...status,
      isUserSpeaking: true,
      isAssistantSpeaking: true,
      inputLevel: 0.8,
    };
    expect(voiceAnnouncement(speaking, strings)).toBe(quiet);
    expect(voiceHeadline(speaking, strings, true)).toBe('You and the assistant are speaking');
    const muted = { ...speaking, microphone: 'muted' as const };
    expect(voiceHeadline(muted, strings, true)).toBe(
      'The assistant is speaking · Microphone muted',
    );
    expect(voiceAnnouncement(muted, strings)).toBe('Microphone muted');
    expect(voiceAnnouncement({ ...live, isSpeakerMuted: true, error: 'Poor line' }, strings)).toBe(
      'Listening. Speaker muted. Poor line',
    );
  });
});

describe('ChatVoiceMeter', () => {
  it('UIC-CHAT-VOICE-3.5 follows the level unless motion is reduced, and reads only its name', () => {
    expect(toMeterLevel(0.3, true, false)).toBe(0.3);
    expect(toMeterLevel(7, true, false)).toBe(1);
    expect(toMeterLevel(0.3, true, true)).toBe(0.6);
    expect(toMeterLevel(0.01, false, true)).toBe(0);
    expect(toMeterLevel(undefined, true, false)).toBe(0.6);
    expect(toMeterLevel(undefined, false, false)).toBe(0);
    expect(toMeterLevel(Number.NaN, false, false)).toBe(0);
    const { container } = render(
      <ChatVoiceMeter label="Your voice" level={0.25} isSpeaking data-testid="probe" />,
    );
    const meter = screen.getByRole('img', { name: 'Your voice' });
    expect(meter).toHaveAttribute('data-speaking', 'true');
    expect(meter.style.getPropertyValue('--ui-chat-voice-level')).toBe('0.25');
    expect(container.querySelectorAll('.ui-chat-voice-meter__bar')).toHaveLength(5);
    expectHooksMatchSpec(container, 'CHAT-VOICE', { callerAttributes: ['data-testid'] });
  });
});

describe('ChatVoiceStart', () => {
  it('UIC-CHAT-VOICE-1.1 is exported from the voice entry, the chat entry and the root', () => {
    expect(EntryVoiceStart).toBe(ChatVoiceStart);
    expect(RootVoiceBar).toBe(ChatVoiceBar);
    expect(isVoiceActive('ending')).toBe(true);
    expect(isVoiceActive('failed')).toBe(false);
    expect(isVoiceTalking('standby')).toBe(true);
  });

  it('UIC-CHAT-VOICE-3.1 UIC-CHAT-VOICE-3.2 starts voice, and rests pressed while a session runs', async () => {
    const user = userEvent.setup();
    const voice = viewOf({ state: 'off', microphone: 'off' });
    const { rerender } = render(<ChatVoiceStart voice={voice} />);
    expect(screen.getByRole('button', { name: 'Voice options' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start voice' }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'start' });
    rerender(<ChatVoiceStart voice={{ ...voice, status: live }} />);
    const start = screen.getByRole('button', { name: 'Start voice' });
    expect(start).toHaveAttribute('aria-pressed', 'true');
    expect(start).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: 'Voice options' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-VOICE-3.2 UIC-CHAT-VOICE-1.4 says why voice cannot start', async () => {
    const user = userEvent.setup();
    const voice = viewOf(
      { state: 'off' },
      { setup: { ...setup, unavailable: 'Voice needs a microphone' } },
    );
    render(<ChatVoiceStart voice={voice} />);
    const start = screen.getByRole('button', { name: 'Start voice' });
    await user.hover(start);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Voice needs a microphone');
    await user.click(start);
    expect(voice.onRequest).not.toHaveBeenCalled();
  });
});

describe('ChatVoiceMenu', () => {
  it('UIC-CHAT-VOICE-3.7 UIC-CHAT-VOICE-1.3 lists the choices, sharing, settings, usage and note', async () => {
    const user = userEvent.setup();
    const voice = viewOf({ metrics: { activeSeconds: 65 } });
    const { container } = render(<ChatVoiceMenu voice={voice} data-testid="probe" />);
    await user.click(screen.getByRole('button', { name: 'Voice options' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: /Provider/ })).toHaveTextContent(
      'North Voice',
    );
    const camera = within(menu).getByRole('menuitemcheckbox', { name: /Share camera/ });
    expect(camera).toHaveAttribute('aria-disabled', 'true');
    expect(camera).toHaveTextContent('No camera on this device');
    expect(menu).toHaveTextContent('1:05 active');
    expect(menu).toHaveTextContent('Audio is sent to the provider while voice is on.');
    await user.click(within(menu).getByRole('menuitem', { name: /Voice settings/ }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'open-settings' });
    expectHooksMatchSpec(container, 'CHAT-VOICE', { callerAttributes: ['data-testid'] });
  });

  it('UIC-CHAT-VOICE-3.7 reports another option, never the current one, and says a session starts over', async () => {
    const user = userEvent.setup();
    const voice = viewOf();
    render(<ChatVoiceMenu voice={voice} />);
    await user.click(screen.getByRole('button', { name: 'Voice options' }));
    await user.click(await screen.findByRole('menuitem', { name: /Provider/ }));
    const submenu = (await screen.findAllByRole('menu')).at(-1);
    if (!submenu) throw new Error('No submenu');
    expect(submenu).toHaveTextContent('Changing this ends the session and starts a new one.');
    await user.click(within(submenu).getByRole('menuitemradio', { name: 'North Voice' }));
    expect(voice.onRequest).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Voice options' }));
    await user.click(await screen.findByRole('menuitem', { name: /Provider/ }));
    const again = (await screen.findAllByRole('menu')).at(-1);
    if (!again) throw new Error('No submenu');
    await user.click(within(again).getByRole('menuitemradio', { name: 'South Voice' }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'select-provider', id: 'south' });
  });

  it('UIC-CHAT-VOICE-3.7 renders nothing without anything to offer', () => {
    const { container } = render(<ChatVoiceMenu voice={viewOf({}, { setup: {} })} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ChatVoiceBar', () => {
  it('UIC-CHAT-VOICE-3.3 renders nothing while voice is off without an error', () => {
    render(<ChatVoiceBar voice={viewOf({ state: 'off' })} />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('UIC-CHAT-VOICE-3.3 UIC-CHAT-VOICE-3.8 shows the session and controls what the provider can do', async () => {
    const user = userEvent.setup();
    const voice = viewOf({
      progress: [
        { task: 'a', text: 'Searching flights' },
        { task: 'b', text: 'Finding a hotel' },
      ],
      isCameraShared: true,
      metrics: { activeSeconds: 12 },
    });
    const { container } = render(<ChatVoiceBar voice={voice} data-testid="probe" />);
    const bar = screen.getByRole('group', { name: 'Voice options' });
    expect(bar).toHaveAttribute('data-state', 'live');
    expect(screen.getByRole('img', { name: 'Your voice' })).toBeInTheDocument();
    expect(bar).toHaveTextContent('Listening');
    expect(bar).toHaveTextContent('Finding a hotel and 1 more');
    expect(bar).toHaveTextContent('Camera shared · 0:12 active');
    const interrupt = screen.getByRole('button', { name: 'Interrupt speech' });
    expect(interrupt).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Mute microphone' }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'mute-microphone', isMuted: true });
    await user.click(screen.getByRole('button', { name: 'Mute speaker' }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'mute-speaker', isMuted: true });
    await user.click(screen.getByRole('button', { name: 'End voice' }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'end' });
    expect(screen.queryByRole('button', { name: 'Dismiss voice error' })).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'CHAT-VOICE', { callerAttributes: ['data-testid'] });
  });

  it('UIC-CHAT-VOICE-3.8 interrupts only while the assistant speaks, and keeps End in a disabled chat', async () => {
    const user = userEvent.setup();
    const voice = viewOf({ isAssistantSpeaking: true });
    render(<ChatVoiceBar voice={voice} isDisabled />);
    expect(screen.getByRole('button', { name: 'Interrupt speech' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'End voice' }));
    expect(voice.onRequest).toHaveBeenCalledWith({ type: 'end' });
    render(<ChatVoiceBar voice={viewOf({ isAssistantSpeaking: true })} />);
    const [, enabled] = screen.getAllByRole('button', { name: 'Interrupt speech' });
    expect(enabled).not.toHaveAttribute('aria-disabled');
  });

  it('UIC-CHAT-VOICE-3.3 offers to start again after a failure, and to reconnect while reconnecting', async () => {
    const user = userEvent.setup();
    const failed = viewOf({ state: 'failed', error: 'The provider closed' });
    const { rerender } = render(<ChatVoiceBar voice={failed} />);
    expect(screen.getByRole('group')).toHaveTextContent('Voice stopped');
    expect(screen.queryByRole('button', { name: 'End voice' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start voice again' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss voice error' }));
    expect(failed.onRequest.mock.calls.map(([request]) => request.type)).toEqual([
      'retry',
      'dismiss-error',
    ]);
    rerender(<ChatVoiceBar voice={viewOf({ state: 'reconnecting' })} />);
    expect(screen.getByRole('button', { name: 'Reconnect now' })).toBeInTheDocument();
  });

  it('UIC-CHAT-VOICE-3.3 hands the focus of a control that goes to the last control', async () => {
    const user = userEvent.setup();
    const voice = viewOf({ isAssistantSpeaking: true, error: 'Poor line' });
    const { rerender } = render(<ChatVoiceBar voice={voice} />);
    const dismiss = screen.getByRole('button', { name: 'Dismiss voice error' });
    await user.click(dismiss);
    expect(dismiss).toHaveFocus();
    rerender(<ChatVoiceBar voice={{ ...voice, status: { ...voice.status, error: undefined } }} />);
    expect(screen.getByRole('button', { name: 'End voice' })).toHaveFocus();
  });

  it('UIC-CHAT-VOICE-3.6 announces a change of the session, not who speaks', async () => {
    const voice = viewOf();
    const { rerender } = render(<ChatVoiceBar voice={voice} />);
    const status = screen.getByRole('status');
    await waitFor(() => expect(status).toHaveTextContent('Listening'));
    rerender(<ChatVoiceBar voice={viewOf({ isUserSpeaking: true, inputLevel: 0.9 })} />);
    expect(status).toHaveTextContent('Listening');
    expect(screen.getByRole('group')).toHaveTextContent('You are speaking');
  });

  it('UIC-CHAT-VOICE-3.6 says nothing of voice that was never on', () => {
    render(<ChatVoiceBar voice={viewOf({ state: 'off', microphone: 'off' })} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('ChatVoiceTurns', () => {
  it('UIC-CHAT-VOICE-4.2 shows the turns being spoken, hidden from assistive technology', () => {
    const { container } = render(
      <ChatVoiceTurns
        data-testid="probe"
        turns={[
          { id: 'a', role: 'user', text: 'Book a table' },
          { id: 'b', role: 'assistant', text: '' },
        ]}
      />,
    );
    const turns = container.querySelector('.ui-chat-voice-turns');
    expect(turns).toHaveAttribute('aria-hidden', 'true');
    expect(turns).toHaveTextContent('Hearing you…Book a tableSpeaking…');
    expectHooksMatchSpec(container, 'CHAT-VOICE', { callerAttributes: ['data-testid'] });
  });
});

describe('Chat with voice', () => {
  const messages = [message('m1', 'ana', { text: 'Hello' })];

  it('UIC-CHAT-VOICE-4.1 shows the start button, the bar and the turns, and nothing without voice', async () => {
    const voice = viewOf({}, { turns: [{ id: 't', role: 'assistant', text: 'Let me see' }] });
    const view = renderChat({
      messages,
      participants: assistantPeople,
      currentUserId: 'ana',
      voice,
    });
    expect(screen.getByRole('button', { name: 'Start voice' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(view.container.querySelector('.ui-chat__voice-bar')).not.toBeNull();
    expect(view.container.querySelector('.ui-chat__voice-turns')).toHaveTextContent('Let me see');
    view.rerenderWith({ messages, participants: assistantPeople, currentUserId: 'ana' });
    expect(screen.queryByRole('button', { name: 'Start voice' })).not.toBeInTheDocument();
    expect(view.container.querySelector('.ui-chat-voice-bar')).toBeNull();
  });

  it('UIC-CHAT-VOICE-4.3 says Spoken in a spoken message’s footer', () => {
    renderChat({
      messages: [message('s1', 'ana', { text: 'Said aloud', isSpoken: true })],
      participants: assistantPeople,
      currentUserId: 'ana',
      voice: viewOf(),
    });
    expect(article('s1')).toHaveTextContent('Spoken');
  });

  it('UIC-CHAT-VOICE-4.5 gives the focus to the composer when the bar goes', async () => {
    const voice = viewOf({ error: 'Poor line', state: 'off' });
    const view = renderChat({
      messages,
      participants: assistantPeople,
      currentUserId: 'ana',
      voice,
    });
    const dismiss = screen.getByRole('button', { name: 'Dismiss voice error' });
    act(() => dismiss.focus());
    view.rerenderWith({
      messages,
      participants: assistantPeople,
      currentUserId: 'ana',
      voice: { ...voice, status: { ...voice.status, error: undefined } },
    });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus());
  });
});
