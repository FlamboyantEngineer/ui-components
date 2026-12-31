// Live voice beside a chat: the controls on their own in each state, and a controller's chat whose
// voice runs on one of two invented providers simulated in the page. Nothing here records sound.

import { useEffect, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Chat,
  ChatVoiceBar,
  type ChatVoiceCommand,
  type ChatVoiceContext,
  ChatVoiceMeter,
  type ChatVoiceSetup,
  ChatVoiceStart,
  type ChatVoiceStatus,
  ChatVoiceTurns,
  type ChatVoiceView,
  idleVoiceStatus,
  useChatController,
} from '../../src/components/chat/index.js';
import { Cluster, Stack } from '../../src/components/layout/layout.js';
import { agents } from './chat-controller-agents.js';
import { assistantPeople, plannerId, readerId } from './chat-samples.js';
import { LabSection, StateMatrix } from './chrome/index.js';
import { useLabLog } from './lab-output.js';

const providers = {
  options: [
    { id: 'north', label: 'North Voice' },
    { id: 'south', label: 'South Voice' },
  ],
};

const fullSetup: ChatVoiceSetup = {
  capabilities: {
    microphoneMute: 'available',
    speakerMute: 'available',
    interruption: 'available',
    inputDevices: 'available',
    outputDevices: 'available',
    inputActivity: 'available',
    outputActivity: 'available',
    textSteering: 'available',
    taskProgress: 'available',
    settings: 'available',
    camera: { disabledReason: 'No camera on this device' },
    screenShare: 'available',
  },
  providers: { ...providers, selected: 'north' },
  models: {
    options: [
      { id: 'quick', label: 'Quick' },
      { id: 'careful', label: 'Careful' },
    ],
    selected: 'quick',
  },
  voices: {
    options: [
      { id: 'calm', label: 'Calm' },
      { id: 'bright', label: 'Bright' },
      { id: 'deep', label: 'Deep', disabledReason: 'Needs the Careful model' },
    ],
    selected: 'calm',
  },
  inputs: {
    options: [
      { id: 'desk', label: 'Desk microphone' },
      { id: 'headset', label: 'Headset' },
    ],
    selected: 'desk',
  },
  outputs: {
    options: [
      { id: 'speakers', label: 'Speakers' },
      { id: 'headset', label: 'Headset' },
    ],
    selected: 'speakers',
  },
  privacyNote: 'While voice is on, what you say goes to the voice provider.',
};

/** What the second provider can do: less, and some of it disabled with a reason. */
const southCapabilities: ChatVoiceSetup['capabilities'] = {
  microphoneMute: 'available',
  speakerMute: { disabledReason: 'South Voice cannot mute its speech' },
  inputDevices: { disabledReason: 'South Voice uses the system microphone' },
  inputActivity: 'available',
  textSteering: 'available',
};

/** What a provider offers: the first everything, the second less. */
function setupFor(provider: string): ChatVoiceSetup {
  if (provider !== 'south') return fullSetup;
  return {
    ...fullSetup,
    capabilities: southCapabilities,
    providers: { ...providers, selected: 'south' },
    models: undefined,
    outputs: undefined,
  };
}

const live: ChatVoiceStatus = {
  ...idleVoiceStatus,
  state: 'live',
  microphone: 'capturing',
  inputLevel: 0.5,
  outputLevel: 0.3,
};

const states = {
  connecting: { ...idleVoiceStatus, state: 'connecting', microphone: 'requesting' },
  listening: live,
  speaking: { ...live, isAssistantSpeaking: true, outputLevel: 0.8 },
  'muted microphone': { ...live, microphone: 'muted', isUserSpeaking: false },
  'with work': {
    ...live,
    progress: [
      { task: 'a', text: 'Looking up opening hours' },
      { task: 'b', text: 'Checking the weather' },
    ],
    metrics: { activeSeconds: 95, cost: { amount: 0.042, currency: 'USD' } },
  },
  'refused microphone': { ...live, microphone: 'denied' },
  reconnecting: { ...live, state: 'reconnecting' },
  failed: {
    ...idleVoiceStatus,
    state: 'failed',
    error: 'The voice provider closed the connection.',
  },
} satisfies Record<string, ChatVoiceStatus>;

type StateName = keyof typeof states;

const stateNames = Object.keys(states).filter((name): name is StateName => name in states);

/** A bar showing one state, which logs what it reports. */
function StateBar({ state, report }: { state: StateName; report: (line: string) => void }) {
  const voice: ChatVoiceView = {
    setup: fullSetup,
    status: states[state],
    turns: [],
    onRequest: (request) => report(JSON.stringify(request)),
  };
  return (
    <div style={{ width: 520 }}>
      <ChatVoiceBar voice={voice} />
    </div>
  );
}

function StatesDemo() {
  const { add: report, output } = useLabLog('reported', {
    label: 'Reported',
    limit: 4,
    empty: 'nothing yet',
  });
  return (
    <Stack space="sm" data-lab-demo="states">
      <StateMatrix
        axes={{ state: stateNames }}
        render={({ state }) => <StateBar state={state} report={report} />}
      />
      {output}
    </Stack>
  );
}

function StartDemo() {
  const view = (status: ChatVoiceStatus, setup = fullSetup): ChatVoiceView => ({
    setup,
    status,
    turns: [],
    onRequest: () => undefined,
  });
  return (
    <Stack space="sm" align="start" data-lab-demo="start">
      <span>
        <ChatVoiceStart voice={view(idleVoiceStatus)} /> Off
      </span>
      <span>
        <ChatVoiceStart voice={view(live)} /> During a session
      </span>
      <span>
        <ChatVoiceStart
          voice={view(idleVoiceStatus, { ...fullSetup, unavailable: 'Voice needs a microphone' })}
        />{' '}
        Unavailable
      </span>
      <span>
        <ChatVoiceMeter label="Quiet" level={0.05} />{' '}
        <ChatVoiceMeter label="Loud" level={0.9} isSpeaking /> Meters
      </span>
      <ChatVoiceTurns
        turns={[
          { id: 'u', role: 'user', text: 'What is on my list for' },
          { id: 'a', role: 'assistant', text: 'Let me look' },
        ]}
      />
    </Stack>
  );
}

const replies = new Map([
  [
    'What is on my list today?',
    'You have three things: the dentist at ten, lunch with Ana, and the garden.',
  ],
  ['Move lunch to one o’clock.', 'Done. Lunch with Ana is now at one.'],
]);

/** Runs a step of the simulated provider a little later, as a real one answers. */
function later(step: () => void, wait = 400) {
  return window.setTimeout(step, wait);
}

/**
 * The page's stand-in for a voice provider: it answers each command with the events a real one
 * would send, a little later, and makes up levels while the session is live.
 */
function useSimulatedVoice() {
  const session = useRef<{
    context: ChatVoiceContext;
    provider: string;
    turn: number;
    timer?: number;
  } | null>(null);
  const [, setTick] = useState(0);
  useEffect(
    () => () => {
      if (session.current?.timer) window.clearInterval(session.current.timer);
    },
    [],
  );
  const speak = (role: 'user' | 'assistant', text: string) => {
    const current = session.current;
    if (!current) return;
    current.turn += 1;
    const turn = `s${current.context.session}-${current.turn}`;
    const words = text.split(' ');
    words.forEach((word, index) =>
      later(
        () => {
          current.context.emit({
            type: 'activity',
            isUserSpeaking: role === 'user',
            isAssistantSpeaking: role === 'assistant',
          });
          current.context.emit({
            type: 'turn-delta',
            turn,
            role,
            text: `${index === 0 ? '' : ' '}${word}`,
          });
        },
        120 * (index + 1),
      ),
    );
    later(
      () => {
        current.context.emit({ type: 'turn-final', turn, role, text });
        current.context.emit({
          type: 'activity',
          isUserSpeaking: false,
          isAssistantSpeaking: false,
        });
        if (role === 'user') speak('assistant', replies.get(text) ?? 'I heard you.');
      },
      120 * (words.length + 2),
    );
  };
  const handler = (command: ChatVoiceCommand, context: ChatVoiceContext) => {
    const emit = context.emit;
    switch (command.type) {
      case 'start': {
        const timer = window.setInterval(() => {
          emit({ type: 'level', input: Math.random() * 0.6, output: Math.random() * 0.6 });
          emit({
            type: 'metrics',
            metrics: {
              activeSeconds: (Date.now() - started) / 1000,
              cost: { amount: (Date.now() - started) / 1e6, currency: 'USD' },
            },
          });
        }, 500);
        const started = Date.now();
        session.current = { context, provider: command.provider ?? 'north', turn: 0, timer };
        emit({ type: 'state', state: 'connecting' });
        emit({ type: 'microphone', microphone: 'requesting' });
        later(() => emit({ type: 'microphone', microphone: 'capturing' }));
        later(() => emit({ type: 'state', state: 'live' }), 800);
        break;
      }
      case 'end':
        if (session.current?.timer) window.clearInterval(session.current.timer);
        emit({ type: 'state', state: 'ending' });
        later(() => emit({ type: 'state', state: 'off' }));
        session.current = null;
        break;
      case 'mute-microphone':
        later(
          () => emit({ type: 'microphone', microphone: command.isMuted ? 'muted' : 'capturing' }),
          150,
        );
        break;
      case 'mute-speaker':
        later(() => emit({ type: 'speaker-muted', isMuted: command.isMuted }), 150);
        break;
      case 'interrupt':
        emit({ type: 'interrupted' });
        break;
      case 'send-text':
        speak('assistant', replies.get(command.text) ?? `You typed: ${command.text}`);
        break;
      case 'screen-share':
        emit({ type: 'screen-share', isShared: command.isShared });
        break;
      case 'retry':
        emit({ type: 'state', state: 'live' });
        break;
      default:
        break;
    }
    setTick((tick) => tick + 1);
  };
  const fail = () => {
    const current = session.current;
    if (!current) return;
    window.clearInterval(current.timer);
    current.context.emit({
      type: 'error',
      message: 'The voice provider closed the connection.',
      isFatal: true,
    });
    session.current = null;
  };
  return {
    handler,
    speak: (text: string) => speak('user', text),
    fail,
    isOn: () => session.current !== null,
  };
}

function ControllerDemo() {
  const voice = useSimulatedVoice();
  const [setup, setSetup] = useState(fullSetup);
  const { add: stored, output } = useLabLog('stored', {
    label: 'Stored turns',
    limit: 4,
    empty: 'none yet',
  });
  const controller = useChatController({
    send: agents.answer,
    currentUserId: readerId,
    assistantId: plannerId,
    voice: voice.handler,
    voiceSetup: setup,
    onVoiceSetupChange: (next) =>
      setSetup(
        next.providers?.selected === setup.providers?.selected
          ? next
          : setupFor(next.providers?.selected ?? 'north'),
      ),
    onSpokenTurn: (turn) => stored(`${turn.role}: ${turn.text}`),
  });
  return (
    <Stack space="sm" data-lab-demo="controller">
      <Cluster space="xs">
        {[...replies.keys()].map((text) => (
          <Button key={text} size="sm" onPress={() => voice.speak(text)}>
            Say “{text}”
          </Button>
        ))}
        <Button size="sm" variant="ghost" onPress={voice.fail}>
          Drop the connection
        </Button>
      </Cluster>
      <div style={{ height: 520 }}>
        <Chat
          {...controller.props}
          preset="assistant"
          aria-label="Conversation with voice"
          participants={assistantPeople}
          currentUserId={readerId}
          conversationId="lab-voice"
          composer={{ ...controller.props.composer, placeholder: 'Type, or start voice' }}
        />
      </div>
      {output}
    </Stack>
  );
}

export function ChatVoiceCases() {
  return (
    <div data-lab-family="chat-voice">
      <LabSection
        title="Start, meters and turns"
        description="Start voice rests pressed during a session and says why when voice is unavailable. Meters rise with a level; under reduced motion they hold steady. Turns being spoken are faded and are no messages."
      >
        <StartDemo />
      </LabSection>
      <LabSection
        title="Bar states"
        description="The bar in each state of a session. Only the changes of state, microphone, speaker, sharing and error are announced, never who speaks. Interrupt speech is enabled only while the assistant speaks. Press a control to see what the bar reports."
      >
        <StatesDemo />
      </LabSection>
      <LabSection
        title="With a chat controller"
        description="useChatController({ voice }) with a provider simulated in the page. Start voice, then use the Say buttons for what a microphone would hear: each turn shows faded while it is spoken and becomes a message marked Spoken. Type while voice is live and the text goes into the session. Open Voice options to pick South Voice, which can do less; Drop the connection shows a failure and Start voice again."
      >
        <ControllerDemo />
      </LabSection>
    </div>
  );
}
