// What a controller keeps of its voice session: the store it shows and the parts it keeps for
// itself, with the writes every part of the session shares (UIC-CHAT-12.14, 12.15).

import { type ChatEngineContext, patchState } from './chat-controller-state.js';
import { createVoiceMailbox, type VoiceMailbox } from './chat-voice-mailbox.js';
import {
  type ChatVoiceCommand,
  type ChatVoiceEvent,
  type ChatVoiceSetup,
  type ChatVoiceState,
  type ChatVoiceStatus,
  type ChatVoiceTurn,
  idleVoiceStatus,
} from './chat-voice-model.js';

/**
 * What the host of a voice session reports through, bound to the one session the command it came
 * with is for.
 */
export interface ChatVoiceContext {
  /**
   * The session's number, the same as the controller's `voice.session` while it is the current one.
   * A command outside any session comes with that of the last one.
   */
  readonly session: number;
  /**
   * Reports `event` to the session. `false` when it was not taken: the session has ended or another
   * one replaced it, or, for a new turn or task, 1024 of them wait for the controller's next write.
   * Only the newest state, level, activity, device list and metrics are kept, and what a turn says
   * is put together, so a host may report as often as it likes.
   */
  emit: (event: ChatVoiceEvent) => boolean;
  /** Whether the session still takes events. */
  isCurrent: () => boolean;
}

/** Does what the reader asks of a voice session; it only passes the command on. */
export type ChatVoiceHandler = (command: ChatVoiceCommand, context: ChatVoiceContext) => void;

/** What the controller shows of voice. */
export interface ChatVoiceStore {
  setup: ChatVoiceSetup;
  status: ChatVoiceStatus;
  turns: readonly ChatVoiceTurn[];
  /** The number of the last session; 0 before any. */
  session: number;
}

/** Where a turn stands in the order the turns began, and whether it is a message already. */
interface TurnPlace {
  place: number;
  isSettled: boolean;
}

/** What the controller keeps for voice besides what it shows. */
export interface VoiceInternals {
  mailbox: VoiceMailbox;
  /** Every turn of the conversation that is a message, and those of the running session. */
  readonly places: Map<string, TurnPlace>;
  nextPlace: number;
  /** The messages `sendSpoken` ran. */
  readonly ran: Set<string>;
  /** Those it runs once nothing holds them any more, in order. */
  waiting: string[];
  cancelFlush: (() => void) | undefined;
}

export function createVoiceInternals(): VoiceInternals {
  const mailbox = createVoiceMailbox(0);
  mailbox.close();
  return {
    mailbox,
    places: new Map(),
    nextPlace: 0,
    ran: new Set(),
    waiting: [],
    cancelFlush: undefined,
  };
}

export function createVoiceStore(setup: ChatVoiceSetup | undefined): ChatVoiceStore {
  return { setup: setup ?? {}, status: idleVoiceStatus, turns: [], session: 0 };
}

export function readVoice(engine: ChatEngineContext): ChatVoiceStore {
  return engine.store.get().voice;
}

export function patchVoice(engine: ChatEngineContext, patch: Partial<ChatVoiceStore>) {
  patchState(engine, { voice: { ...readVoice(engine), ...patch } });
}

export function patchStatus(engine: ChatEngineContext, patch: Partial<ChatVoiceStatus>) {
  patchVoice(engine, { status: { ...readVoice(engine).status, ...patch } });
}

/** The turn's place in the order the turns began, given now when it is new. */
export function placeOf(engine: ChatEngineContext, turn: string): TurnPlace {
  const { places } = engine.voice;
  let place = places.get(turn);
  if (!place) {
    place = { place: engine.voice.nextPlace, isSettled: false };
    engine.voice.nextPlace += 1;
    places.set(turn, place);
  }
  return place;
}

/**
 * The session is over, as `state` says: nothing is captured, heard or half said any more. What it
 * used and what went wrong stay.
 */
export function finish(engine: ChatEngineContext, state: ChatVoiceState) {
  const { voice } = engine;
  voice.mailbox.close();
  voice.cancelFlush?.();
  voice.cancelFlush = undefined;
  // A turn the session left unsaid never ends now: a later session may use its id again.
  for (const [id, place] of voice.places) if (!place.isSettled) voice.places.delete(id);
  const { status } = readVoice(engine);
  patchVoice(engine, {
    turns: [],
    status: { ...idleVoiceStatus, state, metrics: status.metrics, error: status.error },
  });
}

/**
 * Replaces what the host offers for voice, at any time, also during a session (UIC-CHAT-12.14). It
 * sends no command. `byReader` tells the host's `onVoiceSetupChange` of a choice or a device list.
 */
export function setVoiceSetup(engine: ChatEngineContext, setup: ChatVoiceSetup, byReader = false) {
  patchVoice(engine, { setup });
  if (byReader) engine.getConfig().onVoiceSetupChange?.(setup);
}
