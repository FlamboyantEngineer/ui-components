import { act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderController, settle } from '../../../test/chat-controller-fixtures.js';
import type { ChatControllerOptions } from './chat-controller.js';
import type {
  ChatSpokenTurn,
  ChatVoiceCommand,
  ChatVoiceEvent,
  ChatVoiceSetup,
} from './chat-voice-model.js';
import type { ChatVoiceContext } from './chat-voice-store.js';

const setup: ChatVoiceSetup = {
  capabilities: {
    microphoneMute: 'available',
    interruption: 'available',
    textSteering: 'available',
  },
  providers: {
    options: [
      { id: 'north', label: 'North Voice' },
      { id: 'south', label: 'South Voice' },
    ],
    selected: 'north',
  },
  voices: { options: [{ id: 'calm', label: 'Calm' }], selected: 'calm' },
};

/** A controller with a voice handler that records each command with its context. */
function renderVoice(options: Partial<ChatControllerOptions> = {}) {
  const commands: { command: ChatVoiceCommand; context: ChatVoiceContext }[] = [];
  const spoken: ChatSpokenTurn[] = [];
  const view = renderController({
    voice: (command, context) => commands.push({ command, context }),
    voiceSetup: setup,
    onSpokenTurn: (turn) => spoken.push(turn),
    ...options,
  });
  const voice = () => {
    const current = view.result.current.voice;
    if (!current) throw new Error('No voice');
    return current;
  };
  const context = () => {
    const last = commands.at(-1);
    if (!last) throw new Error('No command yet');
    return last.context;
  };
  /** Reports events through `through`, the latest context by default, and lets them show. */
  const tell = async (events: ChatVoiceEvent[], through = context()) => {
    act(() => {
      for (const event of events) through.emit(event);
    });
    await settle();
  };
  const start = async () => {
    act(() => {
      voice().start();
    });
    await tell([
      { type: 'microphone', microphone: 'capturing' },
      { type: 'state', state: 'live' },
    ]);
  };
  const lines = () =>
    view.result.current.messages.map((message) => {
      const part = message.parts[0];
      const text = part?.type === 'text' ? part.text : '';
      return `${message.authorId === 'ana' ? 'me' : 'bot'}: ${text}`;
    });
  return { ...view, commands, spoken, voice, context, tell, start, lines };
}

describe('Chat controller voice', () => {
  it('UIC-CHAT-12.14 offers no voice without a handler, whatever the setup', () => {
    const { result } = renderController({ voiceSetup: setup });
    expect(result.current.voice).toBeUndefined();
    expect(result.current.props.voice).toBeUndefined();
  });

  it('UIC-CHAT-12.14 UIC-CHAT-VOICE-2.1 runs a session from start to the host’s end', async () => {
    const view = renderVoice();
    expect(view.result.current.props.voice?.status.state).toBe('off');
    await view.start();
    expect(view.commands[0]?.command).toEqual({
      type: 'start',
      provider: 'north',
      model: undefined,
      voice: 'calm',
      inputDevice: undefined,
      outputDevice: undefined,
    });
    expect(view.voice().status).toMatchObject({ state: 'live', microphone: 'capturing' });
    expect(view.voice().session).toBe(1);
    act(() => {
      expect(view.voice().end()).toBe(true);
    });
    expect(view.commands.at(-1)?.command).toEqual({ type: 'end' });
    expect(view.voice().status.state).toBe('ending');
    await view.tell([{ type: 'state', state: 'off' }]);
    expect(view.voice().status.state).toBe('off');
    expect(view.voice().session).toBeUndefined();
  });

  it('UIC-CHAT-12.14 refuses what an ended session reports late', async () => {
    const view = renderVoice();
    await view.start();
    const old = view.context();
    await view.tell([{ type: 'state', state: 'off' }]);
    expect(old.isCurrent()).toBe(false);
    await view.tell([{ type: 'state', state: 'live' }], old);
    expect(view.voice().status.state).toBe('off');
  });

  it('UIC-CHAT-12.14 does not start voice the host cannot offer', () => {
    const view = renderVoice({ voiceSetup: { ...setup, unavailable: 'No microphone here' } });
    act(() => {
      expect(view.voice().start()).toBe(false);
    });
    expect(view.commands).toEqual([]);
  });

  it('UIC-CHAT-12.14 UIC-CHAT-VOICE-1.2 mutes only once the host reports it', async () => {
    const view = renderVoice();
    await view.start();
    act(() => {
      expect(view.voice().apply({ type: 'mute-microphone', isMuted: true })).toBe(true);
    });
    expect(view.commands.at(-1)?.command).toEqual({ type: 'mute-microphone', isMuted: true });
    expect(view.voice().status.microphone).toBe('capturing');
    await view.tell([{ type: 'microphone', microphone: 'muted' }]);
    expect(view.voice().status.microphone).toBe('muted');
  });

  it('UIC-CHAT-12.14 keeps an error while the same state is told again, until the state changes', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([{ type: 'error', message: 'The line is poor' }]);
    await view.tell([{ type: 'state', state: 'live' }]);
    expect(view.voice().status.error).toBe('The line is poor');
    await view.tell([{ type: 'state', state: 'standby' }]);
    expect(view.voice().status.error).toBeUndefined();
  });

  it('UIC-CHAT-12.14 ends the session with a fatal error, which can be tried again', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([{ type: 'error', message: 'The provider closed', isFatal: true }]);
    expect(view.voice().status).toMatchObject({ state: 'failed', error: 'The provider closed' });
    act(() => {
      expect(view.voice().apply({ type: 'retry' })).toBe(true);
    });
    expect(view.commands.at(-1)?.command.type).toBe('start');
    expect(view.voice().session).toBe(2);
  });

  it('UIC-CHAT-12.14 UIC-CHAT-VOICE-3.7 starts again with another provider and ignores the current one', async () => {
    const view = renderVoice();
    await view.start();
    act(() => {
      expect(view.voice().apply({ type: 'select-provider', id: 'north' })).toBe(false);
      expect(view.voice().apply({ type: 'select-provider', id: 'south' })).toBe(true);
    });
    expect(view.commands.map(({ command }) => command.type)).toEqual([
      'start',
      'end',
      'select-provider',
      'start',
    ]);
    expect(view.voice().setup.providers?.selected).toBe('south');
  });

  it('UIC-CHAT-12.15 UIC-CHAT-VOICE-2.2 makes a turn one message when it ends, and tells the host once', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([
      { type: 'turn-delta', turn: 't1', role: 'user', text: 'Book a ' },
      { type: 'turn-delta', turn: 't1', role: 'user', text: 'table' },
    ]);
    expect(view.voice().turns).toEqual([{ id: 't1', role: 'user', text: 'Book a table' }]);
    expect(view.lines()).toEqual([]);
    await view.tell([{ type: 'turn-final', turn: 't1', role: 'user', text: 'Book a table' }]);
    expect(view.voice().turns).toEqual([]);
    expect(view.lines()).toEqual(['me: Book a table']);
    expect(view.result.current.messages[0]).toMatchObject({ id: 't1', isSpoken: true });
    expect(view.spoken).toMatchObject([
      { id: 't1', session: 1, role: 'user', text: 'Book a table' },
    ]);
    // The same final again changes nothing.
    await view.tell([{ type: 'turn-final', turn: 't1', role: 'user', text: 'Book a table' }]);
    expect(view.lines()).toEqual(['me: Book a table']);
    expect(view.spoken).toHaveLength(1);
  });

  it('UIC-CHAT-12.15 sets turns in the order they began, and drops one nothing was said in', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([
      { type: 'turn-delta', turn: 'a', role: 'user', text: 'What time' },
      { type: 'turn-delta', turn: 'b', role: 'assistant', text: 'It is' },
      { type: 'turn-delta', turn: 'c', role: 'user', text: 'um' },
    ]);
    await view.tell([
      { type: 'turn-final', turn: 'b', role: 'assistant', text: 'It is noon' },
      { type: 'turn-dropped', turn: 'c' },
      { type: 'turn-final', turn: 'a', role: 'user', text: 'What time is it' },
    ]);
    expect(view.lines()).toEqual(['me: What time is it', 'bot: It is noon']);
  });

  it('UIC-CHAT-12.15 lets a later session use the id of a turn left unsaid', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([
      { type: 'turn-final', turn: 'first', role: 'user', text: 'First' },
      { type: 'turn-delta', turn: 'second', role: 'user', text: 'Unsaid' },
      { type: 'state', state: 'off' },
    ]);
    await view.start();
    await view.tell([{ type: 'turn-final', turn: 'second', role: 'user', text: 'Second session' }]);
    expect(view.lines()).toEqual(['me: First', 'me: Second session']);
  });

  it('UIC-CHAT-12.16 runs the send function once for a spoken message, without adding it again', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([{ type: 'turn-final', turn: 't1', role: 'user', text: 'Plan my day' }]);
    act(() => {
      expect(view.voice().sendSpoken('t1')).toBe(true);
    });
    await settle();
    expect(view.send).toHaveBeenCalledTimes(1);
    expect(view.at().messages.map(({ id }) => id)).toEqual(['t1']);
    act(() => {
      expect(view.voice().sendSpoken('t1')).toBe(false);
    });
    expect(view.send).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-12.16 UIC-CHAT-VOICE-4.4 sends typed text to a live session that takes it, else to the chat', async () => {
    const view = renderVoice();
    await view.start();
    act(() => {
      view.result.current.send({ text: 'Make it louder' });
    });
    await settle();
    expect(view.send).not.toHaveBeenCalled();
    const sent = view.commands.at(-1)?.command;
    expect(sent).toMatchObject({ type: 'send-text', text: 'Make it louder' });
    expect(view.lines()).toEqual(['me: Make it louder']);
    await view.tell([{ type: 'state', state: 'off' }]);
    act(() => {
      view.result.current.send({ text: 'Now in text' });
    });
    await settle();
    expect(view.send).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-12.14 shows the work in progress until the host says it is over', async () => {
    const view = renderVoice();
    await view.start();
    await view.tell([
      { type: 'progress', task: 'search', text: 'Searching flights' },
      { type: 'progress', task: 'hotel', text: 'Finding a hotel' },
    ]);
    expect(view.voice().status.progress.map(({ text }) => text)).toEqual([
      'Searching flights',
      'Finding a hotel',
    ]);
    await view.tell([{ type: 'progress', task: 'search' }]);
    expect(view.voice().status.progress.map(({ task }) => task)).toEqual(['hotel']);
  });

  it('UIC-CHAT-12.14 ends voice when the conversation is replaced', async () => {
    const handler = vi.fn<(command: ChatVoiceCommand, context: ChatVoiceContext) => void>();
    const view = renderVoice({ voice: handler });
    act(() => {
      view.result.current.voice?.start();
    });
    act(() => {
      view.result.current.resetConversation();
    });
    expect(handler.mock.calls.map(([command]) => command.type)).toEqual(['start', 'end']);
    expect(view.result.current.voice?.status.state).toBe('off');
  });
});
