import { type CSSProperties, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Meter } from '../../src/components/progress-bar/progress-bar.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const column = (width: number): CSSProperties => ({ width });

const thresholdCases = {
  'low is best': { label: 'Disk used', low: 60, high: 85, optimum: 0 },
  'high is best': { label: 'Battery', low: 20, high: 50, optimum: 100 },
  'middle is best': { label: 'Humidity', low: 40, high: 60, optimum: 50 },
} as const;

function SteppedDisk() {
  const [used, setUsed] = useState(50);
  return (
    <div style={column(280)} data-lab-demo="disk">
      <Meter
        label="Disk used"
        value={used}
        low={60}
        high={85}
        optimum={0}
        valueLabel={`${used} of 100 GB`}
      />
      <p>
        <Button size="sm" isDisabled={used === 0} onPress={() => setUsed(used - 10)}>
          Free 10 GB
        </Button>{' '}
        <Button size="sm" isDisabled={used === 100} onPress={() => setUsed(used + 10)}>
          Use 10 GB
        </Button>
      </p>
    </div>
  );
}

export function ProgressMeterCases() {
  return (
    <div data-lab-family="progress-meter-cases">
      <>
        <LabSection
          title="Meter: Sizes and values"
          description="Every size at an empty, a partial and a full value, each in a 200px column."
        >
          <StateMatrix
            axes={{ value: ['0', '40', '100'], size: ['sm', 'md', 'lg'] }}
            render={({ value, size }) => (
              <div style={column(200)}>
                <Meter label="Storage" size={size} value={Number(value)} />
              </div>
            )}
          />
        </LabSection>
        <LabSection title="Meter: Tones" description="Each tone the caller sets.">
          <StateMatrix
            axes={{ tone: ['neutral', 'success', 'warning', 'danger'] }}
            render={({ tone }) => (
              <div style={column(200)}>
                <Meter label="Score" tone={tone} value={70} />
              </div>
            )}
          />
        </LabSection>
        <LabSection
          title="Meter: Labels and value text"
          description="A visible label or only an accessible name, a unit format, a worded value and a hidden value."
        >
          <StateMatrix
            axes={{
              option: ['visible label', 'aria-label only', 'unit', 'value label', 'value hidden'],
            }}
            render={({ option }) => (
              <div style={column(160)}>
                <Meter
                  value={40}
                  maxValue={option === 'unit' ? 128 : 100}
                  {...(option === 'aria-label only'
                    ? { 'aria-label': 'Storage' }
                    : { label: 'Storage' })}
                  {...(option === 'unit'
                    ? { formatOptions: { style: 'unit', unit: 'gigabyte' } as const }
                    : {})}
                  {...(option === 'value label' ? { valueLabel: '40 of 100 photos' } : {})}
                  showValueLabel={option !== 'value hidden'}
                />
              </div>
            )}
          />
        </LabSection>
        <LabSection
          title="Meter: Thresholds"
          description="Tones judged by low, high and optimum: a low, a middle and a high value against each kind of optimum."
        >
          <StateMatrix
            axes={{
              optimum: Object.keys(thresholdCases) as Array<keyof typeof thresholdCases>,
              value: ['10', '55', '90'],
            }}
            render={({ optimum, value }) => {
              const { label, ...thresholds } = thresholdCases[optimum];
              return (
                <div style={column(200)}>
                  <Meter label={label} value={Number(value)} {...thresholds} />
                </div>
              );
            }}
          />
        </LabSection>
        <LabSection
          title="Meter: Capacity with a description"
          description="A team's shared storage, judged so low use is best, with a unit format and a description that says what the meter measures. The description is the meter's accessible description."
        >
          <div style={column(320)} data-lab-demo="capacity">
            <Meter
              label="Shared storage"
              value={92}
              maxValue={128}
              formatOptions={{ style: 'unit', unit: 'gigabyte' }}
              low={80}
              high={112}
              optimum={0}
              description="92 of 128 GB used. Archived files do not count."
            />
          </div>
        </LabSection>
        <LabSection
          title="Meter: Large finite range"
          description="The midpoint is in the best region even when adding the two endpoints would overflow."
        >
          <Meter
            label="Signal"
            minValue={1e308}
            maxValue={1.6e308}
            value={1.3e308}
            low={1.2e308}
            high={1.4e308}
          />
        </LabSection>
        <LabSection
          title="Meter: Right to left"
          description="In a right-to-left page the meter's fill starts at the right edge."
        >
          <div dir="rtl" style={column(200)} data-lab-demo="meter-rtl">
            <Meter label="Battery" value={30} low={20} high={50} optimum={100} />
          </div>
        </LabSection>
        <LabSection
          title="Meter: Stepping a value"
          description="Use and free space: the tone turns from success to warning past 60 GB and to danger past 85 GB."
        >
          <SteppedDisk />
        </LabSection>
      </>
    </div>
  );
}
