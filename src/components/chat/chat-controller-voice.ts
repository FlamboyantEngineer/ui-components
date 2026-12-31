'use client';

// What a chat controller offers of its voice session, and the hooks that bind it to the host's
// setup and the chat's controls (UIC-CHAT-12.14 to 12.16).

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChatEngine } from './chat-engine.js';
import {
  type ChatSpokenTurn,
  type ChatVoiceRequest,
  type ChatVoiceSetup,
  type ChatVoiceStatus,
  type ChatVoiceTurn,
  type ChatVoiceView,
  isVoiceActive,
} from './chat-voice-model.js';
import type { ChatSpokenSendOptions } from './chat-voice-spoken.js';
import type { ChatVoiceHandler, ChatVoiceStore } from './chat-voice-store.js';

/** The controller's voice options. */
export interface ChatControllerVoiceOptions {
  /**
   * Offers live voice beside the text chat (UIC-CHAT-12.14): the handler gets each command the reader
   * gives a voice session, with the context of that session to report through. It only passes the
   * command on to whatever owns the microphone, the connection and the provider. Without it nothing
   * of voice shows, starts or is sent.
   */
  voice?: ChatVoiceHandler | undefined;
  /**
   * What the host offers for voice: capabilities, providers, models, voices and devices with the
   * chosen ones. A new value replaces the controller's at any time, also during a session, and sends
   * no command.
   */
  voiceSetup?: ChatVoiceSetup | undefined;
  /** Receives the setup with the reader's choices and the host's device lists, to store them. */
  onVoiceSetupChange?: ((setup: ChatVoiceSetup) => void) | undefined;
  /**
   * Receives each spoken turn as it becomes a message of the conversation, with its session and
   * whether it was interrupted, for the host to store (UIC-CHAT-12.16).
   */
  onSpokenTurn?: ((turn: ChatSpokenTurn) => void) | undefined;
}

/** What a controller with a voice handler offers of its session. */
export interface ChatControllerVoice {
  setup: ChatVoiceSetup;
  status: ChatVoiceStatus;
  /** The turns being spoken, in the order they began: not messages yet. */
  turns: readonly ChatVoiceTurn[];
  /** The number of the running session; `undefined` without one. */
  session: number | undefined;
  /** Starts a session with what is chosen; `false` while voice is unavailable or on. */
  start: () => boolean;
  /**
   * Asks the host to end the session, which still takes its last turns and figures until the host
   * reports its end. A running reply, its calls and its approvals go on.
   */
  end: () => boolean;
  /** Does what the reader asked for in a voice control, if offered now; says whether it did. */
  apply: (request: ChatVoiceRequest) => boolean;
  /**
   * Runs the send function for a spoken message, or typed text the session took, without adding it
   * again, once (UIC-CHAT-12.16). While a reply runs it steers it when the host takes steers, else
   * it waits ahead of the queue. Says whether it runs or waits.
   */
  sendSpoken: (id: string, options?: ChatSpokenSendOptions) => boolean;
  /** Lets a spoken request that waits not run after all; says whether it waited. */
  cancelSpoken: (id: string) => boolean;
  /** The spoken requests that wait for the running reply or for the reader, in order. */
  waitingSpoken: () => readonly string[];
}

/** The voice controls' view, bound to the conversation like the chat's other actions. */
export function useVoiceView(
  engine: ChatEngine,
  voice: ChatVoiceStore,
  { conversation, hasVoice }: { conversation: string; hasVoice: boolean },
): ChatVoiceView | undefined {
  const onRequest = useCallback(
    (request: ChatVoiceRequest) => {
      if (engine.store.get().conversation === conversation) engine.applyVoice(request);
    },
    [engine, conversation],
  );
  const { setup, status, turns } = voice;
  return useMemo(
    () => (hasVoice ? { setup, status, turns, onRequest } : undefined),
    [hasVoice, setup, status, turns, onRequest],
  );
}

/** Puts the host's new voice setup in place of the controller's, after the first. */
export function useVoiceSetup(engine: ChatEngine, setup: ChatVoiceSetup | undefined) {
  const [first] = useState(setup);
  useEffect(() => {
    if (setup !== first && setup !== undefined) engine.setVoiceSetup(setup);
  }, [engine, setup, first]);
}

/** The controller's voice session; none without a handler. */
export function toVoice(engine: ChatEngine, voiceStore: ChatVoiceStore, hasVoice: boolean) {
  if (!hasVoice) return undefined;
  const { setup, status, turns, session } = voiceStore;
  const voice: ChatControllerVoice = {
    setup,
    status,
    turns,
    session: isVoiceActive(status.state) ? session : undefined,
    start: engine.startVoice,
    end: engine.endVoice,
    apply: engine.applyVoice,
    sendSpoken: engine.sendSpoken,
    cancelSpoken: engine.cancelSpoken,
    waitingSpoken: engine.waitingSpoken,
  };
  return voice;
}
