import { useEffect, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Cluster, Stack } from '../../src/components/layout/layout.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import {
  type AudioLevelSource,
  useAudioLevel,
  VoiceOrb,
  type VoiceOrbPattern,
  type VoiceOrbState,
} from '../../src/components/voice-orb/index.js';
import { LabSection, mountLab, readChoice } from './chrome/index.js';
import { useLabLog } from './lab-output.js';
import {
  ColorsDemo,
  levelFor,
  MatrixDemo,
  patterns,
  SizesDemo,
  states,
  useSpeechLevel,
} from './voice-orb-cases.js';

/** A microphone turned into an analyser, and the way to let it go. */
interface Listening {
  analyser: AudioLevelSource;
  stop: () => void;
}

async function listen(): Promise<Listening> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  return {
    analyser,
    stop: () => {
      for (const track of stream.getTracks()) track.stop();
      void context.close();
    },
  };
}

function LiveDemo() {
  const [pattern, setPattern] = useState<VoiceOrbPattern>('swirl');
  const [state, setState] = useState<VoiceOrbState>('listening');
  const [listening, setListening] = useState<Listening | undefined>();
  const latest = useRef<Listening | undefined>(undefined);
  const { add: report, output } = useLabLog('microphone', { label: 'Microphone', empty: 'off' });
  const heard = useAudioLevel(listening?.analyser);
  const speech = useSpeechLevel(!listening);
  useEffect(() => () => latest.current?.stop(), []);
  const toggle = () => {
    if (listening) {
      listening.stop();
      latest.current = undefined;
      setListening(undefined);
      report('off');
      return;
    }
    listen().then(
      (next) => {
        latest.current = next;
        setListening(next);
        report('listening');
      },
      () => report('not available'),
    );
  };
  return (
    <Stack space="md" data-lab-demo="live">
      <VoiceOrb
        label="Live voice"
        size="lg"
        pattern={pattern}
        state={state}
        level={listening ? heard : levelFor(state, speech)}
      />
      <Cluster space="sm">
        <SegmentedChoice
          aria-label="Pattern"
          sizing="content"
          options={patterns.map((id) => ({ id, label: id }))}
          value={pattern}
          onChange={(value) => setPattern(readChoice(patterns, value, 'swirl'))}
        />
        <SegmentedChoice
          aria-label="State"
          sizing="content"
          options={states.map((id) => ({ id, label: id }))}
          value={state}
          onChange={(value) => setState(readChoice(states, value, 'listening'))}
        />
        <Button onPress={toggle}>{listening ? 'Stop listening' : 'Listen to my microphone'}</Button>
      </Cluster>
      {output}
    </Stack>
  );
}

function VoiceOrbLab() {
  return (
    <>
      <LabSection
        title="Live"
        description="Pick a pattern and a state. Without the microphone a made-up voice drives the level; with it, useAudioLevel reads an analyser connected to it."
      >
        <LiveDemo />
      </LabSection>
      <LabSection
        title="Patterns and states"
        description="Each pattern in each state, with the same made-up voice."
      >
        <MatrixDemo />
      </LabSection>
      <LabSection title="Sizes">
        <SizesDemo />
      </LabSection>
      <LabSection
        title="Colors"
        description="A host sets --ref-voice-orb-color-1 to -3 on the orb or an ancestor. Change the three colors of the large orb."
      >
        <ColorsDemo />
      </LabSection>
    </>
  );
}

mountLab(<VoiceOrbLab />);
