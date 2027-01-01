import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Cluster, Stack } from '../../src/components/layout/layout.js';
import { SeekBar } from '../../src/components/seek-bar/index.js';
import { PauseGlyph, PlayGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab } from './chrome/index.js';
import { useLabLog } from './lab-output.js';

const length = 185;

function clock(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function PlayerDemo() {
  const [position, setPosition] = useState(42);
  const [isPlaying, setPlaying] = useState(false);
  const { add, output } = useLabLog('ended', { label: 'Seek ended at', limit: 3 });
  return (
    <Stack space="sm" data-lab-demo="player">
      <Cluster space="sm">
        <Button
          variant="ghost"
          icon={isPlaying ? PauseGlyph : PlayGlyph}
          label={isPlaying ? 'Pause' : 'Play'}
          onPress={() => setPlaying((playing) => !playing)}
        />
        <div style={{ flex: 1, minWidth: 200 }}>
          <SeekBar
            label="Playback position"
            showLabel={false}
            showValue
            value={position}
            maxValue={length}
            formatPosition={(seconds) => `${clock(seconds)} of ${clock(length)}`}
            onChange={setPosition}
            onChangeEnd={(seconds) => add(clock(seconds))}
          />
        </div>
      </Cluster>
      {output}
    </Stack>
  );
}

function StepsDemo() {
  const [frame, setFrame] = useState(3);
  return (
    <div data-lab-demo="steps">
      <SeekBar label="Frame" stepCount={12} showValue value={frame} onChange={setFrame} />
    </div>
  );
}

function SizesDemo() {
  const [value, setValue] = useState(60);
  return (
    <Stack space="md" data-lab-demo="sizes">
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <SeekBar key={size} label={`Size ${size}`} size={size} value={value} onChange={setValue} />
      ))}
      <SeekBar label="Disabled" value={30} isDisabled onChange={() => undefined} />
      <SeekBar label="One place only" stepCount={1} value={0} onChange={() => undefined} />
    </Stack>
  );
}

function SeekBarLab() {
  return (
    <>
      <LabSection
        title="Player"
        description="Drag the thumb or click the track to move the position; with focus, the arrows move a second, Page Up and Page Down ten, Home and End to the ends."
      >
        <PlayerDemo />
      </LabSection>
      <LabSection title="Steps" description="One of twelve steps, read as 4 of 12.">
        <StepsDemo />
      </LabSection>
      <LabSection
        title="Sizes and still bars"
        description="Small, medium and large; a disabled bar and one with one place take no press."
      >
        <SizesDemo />
      </LabSection>
    </>
  );
}

mountLab(<SeekBarLab />);
