// The voice session a controller keeps beside its text chat: what the reader asks for goes to the
// host as commands, and what the host reports becomes the session's status and turns
// (UIC-CHAT-12.14 to 12.16). It never stops a reply, and no reply stops it.

import {
  type ChatEngineContext,
  type ChatQueuedMessage,
  patchState,
} from './chat-controller-state.js';
import type { ChatMessageData } from './chat-parts.js';
import { scheduleFlush } from './chat-run.js';
import { follow } from './chat-voice-follow.js';
import { createVoiceMailbox } from './chat-voice-mailbox.js';
import {
  type ChatVoiceCapabilities,
  type ChatVoiceCommand,
  type ChatVoiceRequest,
  type ChatVoiceSetup,
  chooseOption,
  idleVoiceStatus,
  isSupported,
  isVoiceActive,
} from './chat-voice-model.js';
import {
  finish,
  patchStatus,
  patchVoice,
  placeOf,
  readVoice,
  setVoiceSetup,
} from './chat-voice-store.js';

/** Hands the host a command with the context of the current session, or of the last one. */
function command(engine: ChatEngineContext, next: ChatVoiceCommand) {
  const handler = engine.getConfig().voice;
  if (!handler) return;
  const { mailbox } = engine.voice;
  handler(next, {
    session: mailbox.session,
    emit: (event) => {
      if (!mailbox.takeIn(event)) return false;
      engine.voice.cancelFlush ??= scheduleFlush(() => flushVoice(engine));
      return true;
    },
    isCurrent: () => !mailbox.isClosed,
  });
}

/** Follows what the host reported since the last write. Says whether anything came. */
export function flushVoice(engine: ChatEngineContext): boolean {
  const { voice } = engine;
  voice.cancelFlush?.();
  voice.cancelFlush = undefined;
  if (!isVoiceActive(readVoice(engine).status.state)) return false;
  const events = voice.mailbox.take();
  for (const event of events) {
    // A session that ended takes nothing it reported after its end.
    if (!isVoiceActive(readVoice(engine).status.state)) break;
    follow(engine, event);
  }
  return events.length > 0;
}

/**
 * Starts a voice session with what is chosen; one that is ending gives way to it. `false` without a
 * handler, while voice is unavailable or already on.
 */
export function startVoice(engine: ChatEngineContext): boolean {
  flushVoice(engine);
  const { setup, status } = readVoice(engine);
  const { state } = status;
  if (
    !engine.getConfig().voice ||
    setup.unavailable !== undefined ||
    (isVoiceActive(state) && state !== 'ending')
  )
    return false;
  finish(engine, 'off');
  const session = readVoice(engine).session + 1;
  engine.voice.mailbox = createVoiceMailbox(session);
  patchVoice(engine, { session, status: { ...idleVoiceStatus, state: 'connecting' } });
  command(engine, {
    type: 'start',
    provider: setup.providers?.selected,
    model: setup.models?.selected,
    voice: setup.voices?.selected,
    inputDevice: setup.inputs?.selected,
    outputDevice: setup.outputs?.selected,
  });
  return true;
}

/**
 * Asks the host to end the voice session. It is `ending`, and still takes its last turns and
 * figures, until the host reports its end. A running reply, its calls and its approvals go on.
 */
export function endVoice(engine: ChatEngineContext): boolean {
  flushVoice(engine);
  const { state } = readVoice(engine).status;
  if (!isVoiceActive(state) || state === 'ending') return false;
  // Only what goes wrong from here on is worth reading once voice is off.
  patchStatus(engine, { state: 'ending', error: undefined });
  command(engine, { type: 'end' });
  return true;
}

/** Ends the session at once, as when its conversation goes: the host is told, and hears no more. */
export function abandonVoice(engine: ChatEngineContext) {
  const { state } = readVoice(engine).status;
  if (!isVoiceActive(state)) return;
  finish(engine, 'off');
  if (state !== 'ending') command(engine, { type: 'end' });
}

/** Ends the session with its conversation, whose turns go too. */
export function resetVoice(engine: ChatEngineContext) {
  abandonVoice(engine);
  const { voice } = engine;
  voice.places.clear();
  voice.nextPlace = 0;
  voice.ran.clear();
  voice.waiting = [];
  patchVoice(engine, { status: idleVoiceStatus, turns: [] });
}

/** Tells the host of another provider, model or voice: a session ends and a new one starts. */
function restartVoice(engine: ChatEngineContext, chosen: ChatVoiceCommand): boolean {
  const { state } = readVoice(engine).status;
  const restarts = isVoiceActive(state) && state !== 'ending';
  if (restarts) abandonVoice(engine);
  command(engine, chosen);
  if (restarts) startVoice(engine);
  return true;
}

type ChoiceKey = 'providers' | 'models' | 'voices' | 'inputs' | 'outputs';

/** A choice of a list, and the lists it leaves without a choice. */
interface Choice {
  key: ChoiceKey;
  id: string;
  clears?: readonly ChoiceKey[] | undefined;
}

/** Chooses an option of a list, telling the host of the new setup. Says whether it changed. */
function choose(engine: ChatEngineContext, { key, id, clears = [] }: Choice) {
  const { setup } = readVoice(engine);
  const chosen = chooseOption(setup[key], id);
  if (!chosen) return false;
  const next: ChatVoiceSetup = { ...setup, [key]: chosen };
  for (const cleared of clears) next[cleared] = undefined;
  setVoiceSetup(engine, next, true);
  return true;
}

function retryVoice(engine: ChatEngineContext): boolean {
  const { state } = readVoice(engine).status;
  if (state === 'reconnecting') {
    command(engine, { type: 'retry' });
    return true;
  }
  return state === 'disconnected' || state === 'failed' ? startVoice(engine) : false;
}

/** Puts the error away, and with it a session that ended by one. */
function dismissVoiceError(engine: ChatEngineContext): boolean {
  const { status } = readVoice(engine);
  const ended = !isVoiceActive(status.state) && status.state !== 'off';
  const shown = status.error !== undefined;
  patchStatus(engine, { error: undefined, ...(ended && { state: 'off' }) });
  return shown || ended;
}

type SelectRequest = Extract<ChatVoiceRequest, { type: `select-${string}` }>;

/** The list each selection chooses in, and what it needs of the setup besides. */
const selections: Record<
  SelectRequest['type'],
  { key: ChoiceKey; restarts: boolean; needs?: keyof ChatVoiceCapabilities }
> = {
  'select-provider': { key: 'providers', restarts: true },
  'select-model': { key: 'models', restarts: true },
  'select-voice': { key: 'voices', restarts: true },
  'select-input': { key: 'inputs', restarts: false, needs: 'inputDevices' },
  'select-output': { key: 'outputs', restarts: false, needs: 'outputDevices' },
};

function select(engine: ChatEngineContext, request: SelectRequest): boolean {
  const { key, restarts, needs } = selections[request.type];
  const offered = readVoice(engine).setup.capabilities ?? {};
  if (needs && !isSupported(offered[needs])) return false;
  // Another provider has models and voices of its own.
  const clears: ChoiceKey[] = key === 'providers' ? ['models', 'voices'] : [];
  if (!choose(engine, { key, id: request.id, clears })) return false;
  if (restarts) return restartVoice(engine, request);
  command(engine, request);
  return true;
}

type SessionRequest = Extract<
  ChatVoiceRequest,
  { type: 'mute-microphone' | 'mute-speaker' | 'interrupt' | 'camera' | 'screen-share' }
>;

/** What each request of an open session needs of the setup. */
const sessionNeeds: Record<SessionRequest['type'], keyof ChatVoiceCapabilities> = {
  'mute-microphone': 'microphoneMute',
  'mute-speaker': 'speakerMute',
  interrupt: 'interruption',
  camera: 'camera',
  'screen-share': 'screenShare',
};

/** Passes a request of an open session on, when the setup offers it. */
function askSession(engine: ChatEngineContext, request: SessionRequest): boolean {
  const { setup, status } = readVoice(engine);
  // A session that connects or reconnects can be muted; one that ends is let be.
  const open = isVoiceActive(status.state) && status.state !== 'ending';
  if (!open || !isSupported(setup.capabilities?.[sessionNeeds[request.type]])) return false;
  command(engine, request);
  return true;
}

/**
 * Does what the reader asked for in a voice control, if the setup offers it and the session is there
 * for it. Says whether it did.
 */
export function applyVoice(engine: ChatEngineContext, request: ChatVoiceRequest): boolean {
  flushVoice(engine);
  switch (request.type) {
    case 'start':
      return startVoice(engine);
    case 'end':
      return endVoice(engine);
    case 'retry':
      return retryVoice(engine);
    case 'dismiss-error':
      return dismissVoiceError(engine);
    case 'open-settings': {
      const allowed = isSupported(readVoice(engine).setup.capabilities?.settings);
      if (allowed) command(engine, request);
      return allowed;
    }
    case 'select-provider':
    case 'select-model':
    case 'select-voice':
    case 'select-input':
    case 'select-output':
      return select(engine, request);
    default:
      return askSession(engine, request);
  }
}

/**
 * Whether a typed message goes to the voice session rather than to the send function: plain text,
 * while the session can be talked to and takes text, and nothing of the text chat runs or waits.
 */
export function voiceTakes(
  engine: ChatEngineContext,
  message: ChatQueuedMessage,
  waitsForReader: boolean,
): boolean {
  const { setup, status } = readVoice(engine);
  return (
    (status.state === 'live' || status.state === 'standby') &&
    isSupported(setup.capabilities?.textSteering) &&
    message.text.trim() !== '' &&
    !message.attachments?.length &&
    !message.tokens?.length &&
    message.replyTo === undefined &&
    !engine.run &&
    engine.store.get().queue.length === 0 &&
    engine.voice.waiting.length === 0 &&
    !waitsForReader
  );
}

/** The typed message joins the conversation, and its text goes to the voice session. */
export function sendVoiceText(engine: ChatEngineContext, sent: ChatMessageData, text: string) {
  placeOf(engine, sent.id).isSettled = true;
  patchState(engine, { messages: [...engine.store.get().messages, sent] });
  command(engine, { type: 'send-text', messageId: sent.id, text });
}

/** Whether the message came through voice: spoken, or typed text the session took. */
export function isThroughVoice(engine: ChatEngineContext, message: ChatMessageData): boolean {
  return message.isSpoken === true || engine.voice.places.has(message.id);
}
